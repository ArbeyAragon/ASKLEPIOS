/*
 * ASKLEPIOS — telemetry + digital-twin server (low priority).
 *
 * One TCP port serves both the Three.js digital twin (static files from
 * --web DIR) and a WebSocket (RFC 6455) that streams the controller state as
 * JSON at 30 Hz. Buttons in the twin come back as text commands and are
 * forwarded to the supervisor with MsgSend(): the UI has no other path to the
 * robot than the same QNX message interface the e-stop tool uses.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
#include <arpa/inet.h>
#include <errno.h>
#include <fcntl.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
#include <sys/select.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/utsname.h>
#include <time.h>
#include <unistd.h>
#include "asklepios.h"

/* ---------------- SHA-1 + base64 (WebSocket handshake only) ---------------- */
typedef struct { uint32_t h[5]; uint64_t len; uint8_t buf[64]; size_t n; } sha1_t;
#define ROL(x, c) (((x) << (c)) | ((x) >> (32 - (c))))
static void sha1_block(sha1_t *s, const uint8_t *p)
{
    uint32_t w[80], a, b, c, d, e;
    for (int i = 0; i < 16; i++) w[i] = (uint32_t)p[4 * i] << 24 | (uint32_t)p[4 * i + 1] << 16 | (uint32_t)p[4 * i + 2] << 8 | p[4 * i + 3];
    for (int i = 16; i < 80; i++) w[i] = ROL(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    a = s->h[0]; b = s->h[1]; c = s->h[2]; d = s->h[3]; e = s->h[4];
    for (int i = 0; i < 80; i++) {
        uint32_t f, k;
        if (i < 20) { f = (b & c) | (~b & d); k = 0x5A827999; }
        else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; }
        else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; }
        else { f = b ^ c ^ d; k = 0xCA62C1D6; }
        uint32_t t = ROL(a, 5) + f + e + k + w[i];
        e = d; d = c; c = ROL(b, 30); b = a; a = t;
    }
    s->h[0] += a; s->h[1] += b; s->h[2] += c; s->h[3] += d; s->h[4] += e;
}
static void sha1(const uint8_t *data, size_t len, uint8_t out[20])
{
    sha1_t s = {{0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0}, 0, {0}, 0};
    for (size_t i = 0; i < len; i++) { s.buf[s.n++] = data[i]; if (s.n == 64) { sha1_block(&s, s.buf); s.n = 0; } }
    uint64_t bits = (uint64_t)len * 8;
    s.buf[s.n++] = 0x80;
    if (s.n > 56) { while (s.n < 64) s.buf[s.n++] = 0; sha1_block(&s, s.buf); s.n = 0; }
    while (s.n < 56) s.buf[s.n++] = 0;
    for (int i = 7; i >= 0; i--) s.buf[s.n++] = (uint8_t)(bits >> (8 * i));
    sha1_block(&s, s.buf);
    for (int i = 0; i < 5; i++) { out[4 * i] = s.h[i] >> 24; out[4 * i + 1] = s.h[i] >> 16; out[4 * i + 2] = s.h[i] >> 8; out[4 * i + 3] = s.h[i]; }
}
static void b64(const uint8_t *in, size_t n, char *out)
{
    static const char t[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    size_t o = 0;
    for (size_t i = 0; i < n; i += 3) {
        uint32_t v = in[i] << 16 | (i + 1 < n ? in[i + 1] << 8 : 0) | (i + 2 < n ? in[i + 2] : 0);
        out[o++] = t[v >> 18 & 63]; out[o++] = t[v >> 12 & 63];
        out[o++] = i + 1 < n ? t[v >> 6 & 63] : '=';
        out[o++] = i + 2 < n ? t[v & 63] : '=';
    }
    out[o] = 0;
}

/* ---------------- clients ---------------- */
#define MAXC 8
typedef struct { int fd; int ws; char in[4096]; size_t n; } client_t;
static client_t cl[MAXC];
static int s_sup_coid = -1;

static void drop(client_t *c) { if (c->fd >= 0) close(c->fd); c->fd = -1; c->ws = 0; c->n = 0; }

static int send_all(int fd, const void *p, size_t n)
{
    const char *b = p;
    while (n) {
        ssize_t w = send(fd, b, n, 0);
        if (w < 0) { if (errno == EINTR) continue; if (errno == EAGAIN) { usleep(200); continue; } return -1; }
        b += w; n -= (size_t)w;
    }
    return 0;
}

static int ws_send(client_t *c, const char *txt, size_t n)
{
    uint8_t h[10]; size_t hl;
    h[0] = 0x81;
    if (n < 126) { h[1] = (uint8_t)n; hl = 2; }
    else if (n < 65536) { h[1] = 126; h[2] = n >> 8; h[3] = n & 255; hl = 4; }
    else { h[1] = 127; for (int i = 0; i < 8; i++) h[2 + i] = (uint8_t)((uint64_t)n >> (56 - 8 * i)); hl = 10; }
    if (send_all(c->fd, h, hl) || send_all(c->fd, txt, n)) { drop(c); return -1; }
    return 0;
}

static const char *mime(const char *p)
{
    const char *e = strrchr(p, '.');
    if (!e) return "application/octet-stream";
    if (!strcmp(e, ".html")) return "text/html; charset=utf-8";
    if (!strcmp(e, ".js") || !strcmp(e, ".mjs")) return "text/javascript";
    if (!strcmp(e, ".css")) return "text/css";
    if (!strcmp(e, ".json")) return "application/json";
    if (!strcmp(e, ".png")) return "image/png";
    if (!strcmp(e, ".jpg")) return "image/jpeg";
    if (!strcmp(e, ".gif")) return "image/gif";
    if (!strcmp(e, ".svg")) return "image/svg+xml";
    return "application/octet-stream";
}

static void serve_file(client_t *c, const char *path)
{
    char full[1024], hdr[256];
    if (strstr(path, "..") || !g_web_root) goto nf;
    snprintf(full, sizeof full, "%s%s%s", g_web_root, path, path[strlen(path) - 1] == '/' ? "index.html" : "");
    FILE *f = fopen(full, "rb");
    if (!f) goto nf;
    fseek(f, 0, SEEK_END); long sz = ftell(f); fseek(f, 0, SEEK_SET);
    char *buf = malloc((size_t)sz);
    if (buf && fread(buf, 1, (size_t)sz, f) == (size_t)sz) {
        int hl = snprintf(hdr, sizeof hdr, "HTTP/1.1 200 OK\r\nContent-Type: %s\r\nContent-Length: %ld\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n", mime(full), sz);
        send_all(c->fd, hdr, (size_t)hl); send_all(c->fd, buf, (size_t)sz);
    }
    free(buf); fclose(f); drop(c); return;
nf:;
    const char *m = "HTTP/1.1 404 Not Found\r\nContent-Length: 9\r\nConnection: close\r\n\r\nnot found";
    send_all(c->fd, m, strlen(m)); drop(c);
}

static void send_config(client_t *c)
{
    struct utsname u; uname(&u);
    char j[2048]; int n = 0;
    n += snprintf(j + n, sizeof j - n, "{\"type\":\"config\",\"name\":\"ASKLEPIOS\",\"version\":\"%s\",\"platform\":\"%s\","
                  "\"os\":\"%s %s\",\"machine\":\"%s\",\"loop_hz\":1000,\"site\":[%.1f,%.1f,%.1f],\"trocars\":[",
                  ASK_VERSION, ASK_PLATFORM, u.sysname, u.release, u.machine, g_site.x, g_site.y, g_site.z);
    for (int a = 0; a < ASK_NARMS; a++) {
        const ask_trocar_t *t = &g_trocar[a];
        n += snprintf(j + n, sizeof j - n, "%s{\"R\":[%.3f,%.3f,%.3f],\"x\":[%.6f,%.6f,%.6f],\"y\":[%.6f,%.6f,%.6f],\"z\":[%.6f,%.6f,%.6f]}",
                      a ? "," : "", t->R.x, t->R.y, t->R.z, t->xl.x, t->xl.y, t->xl.z, t->yl.x, t->yl.y, t->yl.z, t->zl.x, t->zl.y, t->zl.z);
    }
    n += snprintf(j + n, sizeof j - n, "]}");
    ws_send(c, j, (size_t)n);
}

/* Case-insensitive header lookup; copies the value (up to CR) into out. Returns 0 if absent. */
static int header(const char *req, const char *name, char *out, size_t outsz)
{
    size_t nl = strlen(name);
    for (const char *p = strstr(req, "\r\n"); p && p[2]; p = strstr(p + 2, "\r\n")) {
        const char *h = p + 2;
        size_t i = 0;
        while (i < nl && h[i] && tolower((unsigned char)h[i]) == tolower((unsigned char)name[i])) i++;
        if (i != nl || h[nl] != ':') continue;
        h += nl + 1; while (*h == ' ') h++;
        size_t n = 0;
        while (h[n] && h[n] != '\r') n++;
        if (n >= outsz) return -1;                 /* too long: reject */
        memcpy(out, h, n); out[n] = 0;
        return 1;
    }
    return 0;
}

/* Copies the host part of "host[:port]" / "[v6]:port" into out (brackets kept). */
static void host_only(const char *hp, char *out, size_t outsz)
{
    size_t n = 0;
    if (hp[0] == '[') { while (hp[n] && hp[n] != ']') n++; if (hp[n] == ']') n++; }
    else while (hp[n] && hp[n] != ':' && hp[n] != '/') n++;
    if (n >= outsz) n = outsz - 1;
    memcpy(out, hp, n); out[n] = 0;
}

/* A host name is trusted only if it is loopback or the literal IP address this
 * connection arrived on (getsockname). Names that resolve elsewhere are refused,
 * which defeats DNS rebinding (attacker.com -> 192.168.x.y). */
static int host_trusted(const char *h, int fd)
{
    if (!strcmp(h, "localhost") || !strcmp(h, "127.0.0.1") || !strcmp(h, "[::1]")) return 1;
    struct sockaddr_storage ss; socklen_t sl = sizeof ss;
    if (getsockname(fd, (struct sockaddr *)&ss, &sl) != 0) return 0;
    char ip[INET6_ADDRSTRLEN + 2] = {0};
    if (ss.ss_family == AF_INET)
        inet_ntop(AF_INET, &((struct sockaddr_in *)&ss)->sin_addr, ip, sizeof ip);
    else if (ss.ss_family == AF_INET6) {
        char t[INET6_ADDRSTRLEN];
        inet_ntop(AF_INET6, &((struct sockaddr_in6 *)&ss)->sin6_addr, t, sizeof t);
        snprintf(ip, sizeof ip, "[%s]", t);
    }
    return ip[0] && !strcmp(h, ip);
}

/* Cross-site WebSocket hijacking guard. Browsers always send Origin; tools without a
 * browser send none and are accepted. Allowed browser origins, matched exactly:
 *   - the public twin on GitHub Pages (it can connect to a target with ?ws=);
 *   - an http(s) origin whose host:port equals the Host header exactly and whose
 *     host is trusted (loopback or this socket's IP literal). */
static int origin_ok(const char *req, int fd)
{
    char origin[256], host[256], oh[256];
    int ho = header(req, "Origin", origin, sizeof origin);
    if (ho == 0) return 1;
    if (ho < 0) return 0;
    if (!strcmp(origin, "https://arbeyaragon.github.io")) return 1;
    const char *o;
    if (!strncmp(origin, "http://", 7)) o = origin + 7;
    else if (!strncmp(origin, "https://", 8)) o = origin + 8;
    else return 0;
    /* same origin: full authority (host and port) must equal Host, so a page served by
     * another service on this machine (e.g. localhost:3000) cannot drive the robot */
    if (header(req, "Host", host, sizeof host) != 1 || strcmp(o, host) != 0) return 0;
    host_only(o, oh, sizeof oh);
    return host_trusted(oh, fd);
}

static void reply_status(client_t *c, const char *status)
{
    char m[128];
    int n = snprintf(m, sizeof m, "HTTP/1.1 %s\r\nContent-Length: 0\r\nConnection: close\r\n\r\n", status);
    send_all(c->fd, m, (size_t)n); drop(c);
}

static void handle_http(client_t *c)
{
    c->in[c->n] = 0;
    if (!strstr(c->in, "\r\n\r\n")) return;
    char method[8], path[512];
    if (sscanf(c->in, "%7s %511s", method, path) != 2) { drop(c); return; }
    char *q = strchr(path, '?'); if (q) *q = 0;
    char key[64];
    int hk = header(c->in, "Sec-WebSocket-Key", key, sizeof key);
    if (hk == 0) { serve_file(c, path); return; }
    if (hk < 0 || strlen(key) != 24) { reply_status(c, "400 Bad Request"); return; }   /* base64 of 16 bytes */
    if (!origin_ok(c->in, c->fd)) { reply_status(c, "403 Forbidden"); return; }
    char k[64];
    snprintf(k, sizeof k, "%s258EAFA5-E914-47DA-95CA-C5AB0DC85B11", key);
    uint8_t dg[20]; char acc[64];
    sha1((uint8_t *)k, strlen(k), dg); b64(dg, 20, acc);
    char resp[256];
    int n = snprintf(resp, sizeof resp, "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: %s\r\n\r\n", acc);
    send_all(c->fd, resp, (size_t)n);
    c->ws = 1; c->n = 0;
    send_config(c);
}

static void do_command(const char *txt)
{
    ask_command_msg_t m; ask_command_reply_t r;
    memset(&m, 0, sizeof m);
    m.hdr.type = ASK_MSG_COMMAND;
    if (sscanf(txt, "cmd %d %d", &m.cmd, &m.arg) < 1) return;
    if (m.cmd < CMD_POWER || m.cmd > CMD_PROGRAM || m.arg < 0 || m.arg > 64) return;   /* range check */
    if (MsgSend(s_sup_coid, &m, sizeof m, &r, sizeof r) == -1) perror("MsgSend command");
}

static void handle_ws(client_t *c)
{
    while (c->n >= 2) {
        uint8_t *p = (uint8_t *)c->in;
        int op = p[0] & 15; size_t len = p[1] & 127, hl = 2;
        if (len == 126) { if (c->n < 4) return; len = (size_t)p[2] << 8 | p[3]; hl = 4; }
        else if (len == 127) { drop(c); return; }
        int masked = p[1] & 128;
        if (c->n < hl + (masked ? 4 : 0) + len) return;
        uint8_t *mk = p + hl; uint8_t *d = p + hl + (masked ? 4 : 0);
        if (masked) for (size_t i = 0; i < len; i++) d[i] ^= mk[i & 3];
        if (op == 8) { drop(c); return; }
        if (op == 1 && len < 200) { char t[256]; memcpy(t, d, len); t[len] = 0; do_command(t); }
        size_t used = (size_t)(d - p) + len;
        memmove(c->in, c->in + used, c->n - used); c->n -= used;
    }
}

static size_t build_state(char *j, size_t cap)
{
    ask_snapshot_t s;
    pthread_mutex_lock(&g_snap.mtx);
    memcpy(&s, &g_snap, sizeof s);
    pthread_mutex_unlock(&g_snap.mtx);
    size_t n = 0;
#define P(...) n += (size_t)snprintf(j + n, cap - n, __VA_ARGS__)
    P("{\"type\":\"state\",\"t\":%.3f,\"tprog\":%.3f,\"state\":\"%s\",\"reason\":\"%s\",\"faults\":%u,\"presence\":%d,\"clutch\":%d,\"program\":%d,",
      (double)s.ticks * 1e-3, s.t_prog, ask_state_name(s.state), s.reason, s.faults, s.presence, s.clutch, s.program);
    P("\"q\":[");
    for (int a = 0; a < ASK_NARMS; a++) {
        P("%s[", a ? "," : "");
        for (int k = 0; k < ASK_NJ; k++) P("%s%.5f", k ? "," : "", s.q[a][k]);
        P("]");
    }
    P("],\"tip\":[");
    for (int a = 0; a < ASK_NARMS; a++) P("%s[%.2f,%.2f,%.2f]", a ? "," : "", s.tip[a][0], s.tip[a][1], s.tip[a][2]);
    P("],\"master\":[[%.2f,%.2f,%.2f,%.2f],[%.2f,%.2f,%.2f,%.2f]],", s.master[0][0], s.master[0][1], s.master[0][2], s.master[0][3],
      s.master[1][0], s.master[1][1], s.master[1][2], s.master[1][3]);
    P("\"tension\":[[%.2f,%.2f,%.2f,%.2f],[%.2f,%.2f,%.2f,%.2f]],", s.tension[0][0], s.tension[0][1], s.tension[0][2], s.tension[0][3],
      s.tension[1][0], s.tension[1][1], s.tension[1][2], s.tension[1][3]);
    P("\"tip_speed\":%.2f,\"loop\":{\"last\":%.1f,\"min\":%.1f,\"max\":%.1f,\"jitter\":%.2f,\"ticks\":%llu,\"overruns\":%llu,\"work\":%.1f,\"hist\":[",
      s.tip_speed, s.period_last_us, s.period_min_us, s.period_max_us, s.jitter_rms_us, (unsigned long long)s.ticks, (unsigned long long)s.overruns, s.compute_us);
    for (int b = 0; b < ASK_HIST_BINS; b++) P("%s%u", b ? "," : "", s.hist[b]);
    P("]},\"ipc\":{\"joints\":%.2f,\"supervisor\":%.2f,\"hb_seq\":%u},\"reaction\":{\"ms\":%.3f,\"cause\":\"%s\"}}",
      s.ipc_joint_us, s.ipc_sup_us, s.hb_seq, s.reaction_ms, s.reaction_cause);
#undef P
    return n;
}

void *telemetry_thread(void *arg)
{
    (void)arg;
    for (int i = 0; i < MAXC; i++) cl[i].fd = -1;
    s_sup_coid = ConnectAttach(ND_LOCAL_NODE, 0, g_sup_chid, _NTO_SIDE_CHANNEL, 0);
    int ls = socket(AF_INET, SOCK_STREAM, 0);
    int one = 1; setsockopt(ls, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
    struct sockaddr_in sa; memset(&sa, 0, sizeof sa);
    sa.sin_family = AF_INET; sa.sin_port = htons((uint16_t)g_ws_port); sa.sin_addr.s_addr = htonl(INADDR_ANY);
    if (bind(ls, (struct sockaddr *)&sa, sizeof sa) || listen(ls, 8)) { perror("telemetry bind/listen"); return NULL; }
    printf("[telemetry] digital twin on http://<target-ip>:%d/  (WebSocket on the same port)\n", g_ws_port);
    fflush(stdout);

    struct timespec last; clock_gettime(CLOCK_MONOTONIC, &last);
    static char json[16384];
    while (!g_quit) {
        fd_set rf; FD_ZERO(&rf); FD_SET(ls, &rf); int mx = ls;
        for (int i = 0; i < MAXC; i++) if (cl[i].fd >= 0) { FD_SET(cl[i].fd, &rf); if (cl[i].fd > mx) mx = cl[i].fd; }
        struct timeval tv = {0, 5000};
        int r = select(mx + 1, &rf, NULL, NULL, &tv);
        if (r > 0 && FD_ISSET(ls, &rf)) {
            int fd = accept(ls, NULL, NULL);
            if (fd >= 0) {
                setsockopt(fd, IPPROTO_TCP, TCP_NODELAY, &one, sizeof one);
                int slot = -1;
                for (int i = 0; i < MAXC; i++) if (cl[i].fd < 0) { slot = i; break; }
                if (slot < 0) close(fd); else { cl[slot].fd = fd; cl[slot].ws = 0; cl[slot].n = 0; }
            }
        }
        for (int i = 0; r > 0 && i < MAXC; i++) {
            client_t *c = &cl[i];
            if (c->fd < 0 || !FD_ISSET(c->fd, &rf)) continue;
            ssize_t k = recv(c->fd, c->in + c->n, sizeof c->in - 1 - c->n, 0);
            if (k <= 0) { drop(c); continue; }
            c->n += (size_t)k;
            if (c->ws) handle_ws(c); else handle_http(c);
            if (c->fd >= 0 && c->n >= sizeof c->in - 1) drop(c);
        }
        struct timespec now; clock_gettime(CLOCK_MONOTONIC, &now);
        double el = (now.tv_sec - last.tv_sec) + (now.tv_nsec - last.tv_nsec) * 1e-9;
        if (el >= 1.0 / 30) {
            last = now;
            size_t n = build_state(json, sizeof json);
            for (int i = 0; i < MAXC; i++) if (cl[i].fd >= 0 && cl[i].ws) ws_send(&cl[i], json, n);
        }
    }
    close(ls);
    return NULL;
}
