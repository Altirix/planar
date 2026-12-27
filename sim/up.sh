#!/bin/sh
# Starts what is not running. "up.sh reset" writes the config and files again first.
cd /home/user/sim; mkdir -p pkg
[ "$1" = reset ] && python3 make.py
r() { n=$1; shift; [ -f $n.pid2 ] && kill -0 $(cat $n.pid2) 2>/dev/null && return; setsid "$@" >$n.out 2>&1 </dev/null & echo $! >$n.pid2; }
# -r: at real-time priority, else a busy machine makes the steps late and Klipper shuts down.
r mcu fw/klipper.elf -r -I /home/user/sim/tty; sleep 1
r klippy kl/klippy/klippy.py data/config/printer.cfg -a klippy.sock -l data/logs/klippy.log
r svc python3 services.py
r moon result/bin/moonraker -d /home/user/sim/data
r nginx nginx/bin/nginx -c /home/user/sim/nginx.conf
