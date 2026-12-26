# The module's nginx, without a virtual machine: the page, its caching, and what goes on to Moonraker.
{ nixos, writeText, runCommand, nginx, curl, python3 }:
let
  machine = nixos {
    imports = [ ./module.nix ];
    system.stateVersion = "26.11";
    services.planar = {
      enable = true;
      moonraker = "127.0.0.1:7125";
      nginx.locations."/webcam/".return = "204";
    };
    # The build's sandbox has no root, no IPv6 and no log folder.
    boot.isContainer = true;
    networking.enableIPv6 = false;
    services.nginx.recommendedProxySettings = true;
  };
  # Says what it was asked for, as Moonraker's stand-in.
  moonraker = writeText "moonraker.py" ''
    from http.server import BaseHTTPRequestHandler, HTTPServer
    class H(BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200); self.end_headers()
            self.wfile.write(f"moonraker {self.path} {self.headers['Host']} {self.headers['X-Real-IP']}".encode())
        def log_message(self, *a): pass
    HTTPServer(("127.0.0.1", 7125), H).serve_forever()
  '';
in
runCommand "planar-module" { nativeBuildInputs = [ nginx curl python3 ]; } ''
  conf=$(grep -oE '/nix/store/[^ "]*nginx.conf' ${machine.config.systemd.units."nginx.service".unit}/nginx.service | head -1)
  sed -E "s#^( *)(user|pid|daemon|error_log) .*;##; s#^http \{#http { access_log off;#; s#/(var/log|var/cache|run)/nginx#$PWD#g" "$conf" > nginx.conf
  python3 ${moonraker} & 
  nginx -p "$PWD" -e "$PWD/error.log" -c "$PWD/nginx.conf" -g "pid $PWD/pid; error_log $PWD/error.log;"
  at=http://127.0.0.1:4410
  curl -s --retry 20 --retry-connrefused --retry-delay 1 -o /dev/null http://127.0.0.1:7125/
  has() { grep -qiE "$2" <<< "$1" || { echo "expected $2 in: $1"; cat error.log; exit 1; }; }
  page=$(curl -si $at/)
  has "$page" 'cache-control: no-cache'
  has "$page" '<title>'
  asset=$(grep -oE '/assets/[^"]*app\.js' <<< "$page" | head -1)
  has "$(curl -sI -H 'Accept-Encoding: gzip' $at$asset)" 'content-encoding: gzip'
  has "$(curl -sI $at$asset)" 'immutable'
  has "$(curl -s $at/server/info)" '^moonraker /server/info 127.0.0.1:4410 127.0.0.1$'
  has "$(curl -s $at/websocket)" '^moonraker /websocket'
  has "$(curl -sI $at/webcam/)" ' 204 '
  has "$(curl -sI $at/nothing)" ' 404 '
  touch $out
''
