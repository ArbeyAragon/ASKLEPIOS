/*
 * ASKLEPIOS — RCM kinematics, surgeon gestures and Butterworth filter.
 *
 * Geometry is taken 1:1 from the CET-QUIR simulated operating room
 * (original/cad-source/quir-quirofano.ts): trocar plane z = 1000 mm,
 * y = -150 mm, instrument trocars at x = ±100, camera at x = 0, suture
 * point S = (0, -220, 910), tips kept ±30 mm apart, 3:1 scaling.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
#include <math.h>
#include "asklepios.h"

vec3 v3(double x, double y, double z) { vec3 r = {x, y, z}; return r; }
vec3 vadd(vec3 a, vec3 b) { return v3(a.x + b.x, a.y + b.y, a.z + b.z); }
vec3 vsub(vec3 a, vec3 b) { return v3(a.x - b.x, a.y - b.y, a.z - b.z); }
vec3 vscale(vec3 a, double s) { return v3(a.x * s, a.y * s, a.z * s); }
double vdot(vec3 a, vec3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
double vnorm(vec3 a) { return sqrt(vdot(a, a)); }
vec3 vunit(vec3 a) { double n = vnorm(a); return n > 1e-12 ? vscale(a, 1.0 / n) : v3(0, 0, 1); }
vec3 vcross(vec3 a, vec3 b) { return v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }

ask_trocar_t g_trocar[ASK_NARMS];
vec3 g_site;

/* Trocar frame: zl points from the nominal target out of the patient; the
 * instrument rest direction is -zl. Pitch rotates about xl, yaw about yl. */
void ask_geometry_init(void)
{
    g_site = v3(0, -220, 910);
    const double tx[ASK_NARMS] = {-100, 0, 100};
    const double off[ASK_NARMS] = {-30, 0, 30};
    for (int i = 0; i < ASK_NARMS; i++) {
        ask_trocar_t *t = &g_trocar[i];
        t->R = v3(tx[i], -150, 1000);
        vec3 nominal = vadd(g_site, v3(off[i], 0, 0));
        t->zl = vunit(vsub(t->R, nominal));
        t->yl = vunit(vcross(t->zl, v3(1, 0, 0)));
        t->xl = vcross(t->yl, t->zl);
    }
}

/* direction of the instrument shaft for pitch a, yaw b (trocar frame -> world) */
static vec3 shaft_dir(int arm, double a, double b)
{
    const ask_trocar_t *t = &g_trocar[arm];
    double dx = -cos(a) * sin(b), dy = sin(a), dz = -cos(a) * cos(b);
    return vadd(vadd(vscale(t->xl, dx), vscale(t->yl, dy)), vscale(t->zl, dz));
}

/* Inverse kinematics about the remote centre of motion (DESIGN §E):
 * the target point fixes pitch, yaw (spherical coordinates of the shaft) and
 * insertion (distance). q_out angles are in radians, insertion in mm. Only
 * position joints are written; wrist/grip are left untouched. */
void ask_ik(int arm, vec3 p, double q[ASK_NJ])
{
    const ask_trocar_t *t = &g_trocar[arm];
    vec3 v = vsub(p, t->R);
    double ins = vnorm(v);
    vec3 d = vscale(v, 1.0 / (ins > 1e-9 ? ins : 1e-9));
    double dx = vdot(d, t->xl), dy = vdot(d, t->yl), dz = vdot(d, t->zl);
    double a = asin(fmax(-1.0, fmin(1.0, dy)));
    double b = atan2(-dx, -dz);
    /* mechanical range is pitch ±45, yaw ±60 (DESIGN §E); the software work envelope is
     * ±15 deg, the range verified collision-free by tools/check-collisions.mjs */
    const double lim_p = 15 * M_PI / 180, lim_y = 15 * M_PI / 180;
    q[J_PITCH] = fmax(-lim_p, fmin(lim_p, a));
    q[J_YAW] = fmax(-lim_y, fmin(lim_y, b));
    q[J_INSERT] = fmax(0.0, fmin(250.0, ins));
}

vec3 ask_fk(int arm, const double q[ASK_NJ])
{
    return vadd(g_trocar[arm].R, vscale(shaft_dir(arm, q[J_PITCH], q[J_YAW]), q[J_INSERT]));
}

/* 2nd-order Butterworth low-pass, bilinear transform (DESIGN §G: 6 Hz) */
void ask_butter2_init(ask_biquad_t *f, double fc, double fs)
{
    double K = tan(M_PI * fc / fs), r2 = sqrt(2.0);
    double n = 1.0 / (1.0 + r2 * K + K * K);
    f->b0 = K * K * n; f->b1 = 2 * f->b0; f->b2 = f->b0;
    f->a1 = 2 * (K * K - 1) * n; f->a2 = (1 - r2 * K + K * K) * n;
    f->x1 = f->x2 = f->y1 = f->y2 = 0; f->primed = 0;
}

double ask_biquad(ask_biquad_t *f, double x)
{
    if (!f->primed) { f->x1 = f->x2 = f->y1 = f->y2 = x; f->primed = 1; }
    double y = f->b0 * x + f->b1 * f->x1 + f->b2 * f->x2 - f->a1 * f->y1 - f->a2 * f->y2;
    f->x2 = f->x1; f->x1 = x; f->y2 = f->y1; f->y1 = y;
    return y;
}
