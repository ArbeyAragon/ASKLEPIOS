# ASKLEPIOS controller
#
#   QNX 8.0 target (after `source ~/qnx800/qnxsdp-env.sh`):
#       make qnx                 # aarch64le (Raspberry Pi 4/5, QEMU aarch64)
#       make qnx ARCH=x86_64     # x86_64 (QEMU x86_64 / VMware target)
#   Host build (Linux/macOS, Neutrino IPC emulated in-process, for CI/demo):
#       make host
#
# SPDX-License-Identifier: Apache-2.0

ARCH ?= aarch64le
SRC   = src/main.c src/supervisor.c src/joints.c src/control.c src/telemetry.c src/kinematics.c
INC   = -Iinclude
WARN  = -Wall -Wextra -Wno-unused-parameter -Wno-missing-field-initializers

ifeq ($(ARCH),x86_64)
  QNX_V = gcc_ntox86_64
else
  QNX_V = gcc_nto$(ARCH)
endif

.PHONY: all qnx host clean

all: host

qnx: build/qnx-$(ARCH)/asklepios_rt build/qnx-$(ARCH)/asklepios_estop

build/qnx-$(ARCH)/asklepios_rt: $(SRC) include/*.h
	@mkdir -p $(dir $@)
	qcc -V$(QNX_V) -O2 -std=gnu11 $(WARN) $(INC) -o $@ $(SRC) -lm -lsocket

build/qnx-$(ARCH)/asklepios_estop: tools/asklepios_estop.c include/*.h
	@mkdir -p $(dir $@)
	qcc -V$(QNX_V) -O2 -std=gnu11 $(WARN) $(INC) -o $@ $<

host: build/host/asklepios_rt

build/host/asklepios_rt: $(SRC) src/compat_host.c include/*.h
	@mkdir -p $(dir $@)
	$(CC) -O2 -std=gnu11 $(WARN) $(INC) -o $@ $(SRC) src/compat_host.c -lm -lpthread

clean:
	rm -rf build
