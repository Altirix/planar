#!/usr/bin/env bash
# A printer without hardware: Klipper with its own Linux build as the microcontroller, Moonraker, nginx and a camera.
# Run as root in a container. Address: 127.0.1.1 Mainsail, .2 Fluidd, .3 the page, all on port 80.
# start.sh [page directory]; run it again to restart.
set -eu
here=$(dirname "$(readlink -f "$0")")
page=$(readlink -f "${1:-$here/../page}")
run=/tmp/ui-sim
sim=$(nix --extra-experimental-features 'nix-command flakes' build --impure --no-link --print-out-paths -f "$here/default.nix")
mkdir -p $run/{config,logs,gcodes,klipper,mcu} /var/log/nginx /var/cache/nginx
if [ -f $run/pids ]; then xargs -r kill < $run/pids 2>/dev/null || true; sleep 2; fi
: > $run/pids
start() { local log=$1; shift; setsid "$@" > "$run/logs/$log.out" 2>&1 & echo $! >> $run/pids; }

echo 42000 > $run/temp
{
  printf '[mcu]\nserial: %s/mcu/tty\n[printer]\nkinematics: none\nmax_velocity: 300\nmax_accel: 3000\n' $run
  printf '[virtual_sdcard]\npath: %s/gcodes\n[pause_resume]\n[display_status]\n[respond]\n[exclude_object]\n' $run
  # About as much as the Voron 2.4 has.
  for i in $(seq 0 9); do printf '[temperature_sensor sensor_%s]\nsensor_type: temperature_host\nsensor_path: %s/temp\nmin_temp: 0\nmax_temp: 100\n' "$i" $run; done
  for i in $(seq 0 14); do printf '[gcode_macro MACRO_%s]\ndescription: A macro\ngcode:\n  {%% set A = params.A|default(0)|int %%}\n  RESPOND MSG="{A}"\n' "$i"; done
} > $run/config/printer.cfg
cat > $run/config/moonraker.conf <<EOF
[server]
host: 127.0.0.1
klippy_uds_address: $run/klipper/api
[machine]
validate_service: false
[authorization]
trusted_clients: 127.0.0.1
cors_domains: *://printer
[history]
[octoprint_compat]
[webcam camera]
service: mjpegstreamer-adaptive
stream_url: /webcam/?action=stream
snapshot_url: /webcam/?action=snapshot
EOF
site() { cat <<EOF
  server {
    listen $1:80; root $2;
    location / { index index.html; try_files \$uri \$uri/ /index.html; }
    location /assets/ { add_header Cache-Control "public, max-age=31536000, immutable"; }
    location /index.html { add_header Cache-Control "no-store"; }
    location /webcam/ { proxy_pass http://127.0.0.1:8080/; proxy_buffering off; }
    location ~ ^/(websocket$|(printer|api|access|machine|server)/) {
      proxy_pass http://127.0.0.1:7125; proxy_http_version 1.1; proxy_set_header Host \$http_host;
      proxy_set_header Upgrade \$http_upgrade; proxy_set_header Connection \$connection_upgrade;
      proxy_set_header X-Real-IP \$remote_addr;
    }
  }
EOF
}
{
  printf 'pid %s/nginx.pid;\ndaemon off;\nevents {}\nhttp {\n  include %s/mime/etc/nginx/mime.types;\n  types_hash_max_size 2688;\n  client_max_body_size 1G;\n' $run "$sim"
  # The hosts compress in the build. Here nginx does it, at the same cost to the browser.
  printf '  gzip on; gzip_comp_level 9; gzip_types text/css text/javascript application/javascript application/json image/svg+xml;\n'
  # shellcheck disable=SC2016
  printf '  map $http_upgrade $connection_upgrade { default upgrade; "" close; }\n'
  site 127.0.1.1 "$sim/mainsail/share/mainsail"
  site 127.0.1.2 "$sim/fluidd/share/fluidd/htdocs"
  site 127.0.1.3 "$page"
  echo '}'
} > $run/nginx.conf

start mcu "$sim/firmware/klipper.elf" -I $run/mcu/tty
sleep 1
start klippy "$sim/klipper/bin/klippy" --input-tty=$run/klipper/tty --api-server=$run/klipper/api --logfile=$run/logs/klippy.log $run/config/printer.cfg
start moonraker "$sim/moonraker/bin/moonraker" -d $run -c $run/config/moonraker.conf
start camera "$sim/nodejs/bin/node" "$here/camera.js"
start nginx "$sim/nginx/bin/nginx" -c $run/nginx.conf
for _ in $(seq 40); do
  if curl -s --noproxy '*' http://127.0.1.3/printer/info | grep -q '"state": *"ready"'; then echo ready; exit; fi
  sleep 1
done
echo "Klipper did not get ready, see $run/logs" >&2
exit 1
