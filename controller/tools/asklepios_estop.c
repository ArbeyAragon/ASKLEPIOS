/*
 * asklepios_estop — independent emergency-stop / command client.
 *
 * Runs as a SEPARATE QNX process. It locates the supervisor through the
 * QNX name service (name_open("asklepios/supervisor")) and delivers a
 * command with MsgSend(). This mirrors channel B of the CET-QUIR safety
 * design: the stop path does not go through the controller or the UI.
 *
 *   asklepios_estop            -> EMERGENCY STOP
 *   asklepios_estop reset      -> manual re-arm (SAFE_STOP -> STANDBY)
 *   asklepios_estop power      -> STANDBY -> READY
 *   asklepios_estop fault N    -> toggle fault bit N (1 hb, 2 enc, 4 tendon, 8 video, 16 stress)
 *   asklepios_estop program N  -> 0 hold, 1 OR suture, 2 lunar tele-surgery
 *
 * SPDX-License-Identifier: Apache-2.0
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "../include/asklepios.h"

int main(int argc, char **argv)
{
    ask_command_msg_t m;
    ask_command_reply_t r;
    memset(&m, 0, sizeof m);
    m.hdr.type = ASK_MSG_COMMAND;
    m.cmd = CMD_ESTOP;
    if (argc > 1) {
        if (!strcmp(argv[1], "reset")) m.cmd = CMD_RESET;
        else if (!strcmp(argv[1], "power")) m.cmd = CMD_POWER;
        else if (!strcmp(argv[1], "fault") && argc > 2) { m.cmd = CMD_FAULT; m.arg = atoi(argv[2]); }
        else if (!strcmp(argv[1], "program") && argc > 2) { m.cmd = CMD_PROGRAM; m.arg = atoi(argv[2]); }
        else if (strcmp(argv[1], "estop")) { fprintf(stderr, "usage: %s [estop|reset|power|fault N|program N]\n", argv[0]); return 2; }
    }
    int coid = name_open(ASK_NAME_SUPERVISOR, 0);
    if (coid == -1) { perror("name_open(" ASK_NAME_SUPERVISOR ")"); return 1; }
    uint64_t t0 = ClockCycles();
    if (MsgSend(coid, &m, sizeof m, &r, sizeof r) == -1) { perror("MsgSend"); return 1; }
    uint64_t t1 = ClockCycles();
    printf("supervisor state: %s (%s)  round trip %.1f us\n",
           r.state == ST_SAFESTOP ? "SAFE_STOP" : r.state == ST_STANDBY ? "STANDBY" : r.state == ST_READY ? "READY" :
           r.state == ST_TELEOP ? "TELEOP" : r.state == ST_PAUSE ? "PAUSE" : "other",
           r.reason, (double)(t1 - t0) * 1e6 / (double)ask_cycles_per_sec());
    return 0;
}
