# Planar behind nginx, with its own port. Moonraker's own module runs Moonraker.
{ config, lib, pkgs, ... }:
let
  cfg = config.services.planar;
  inherit (lib) mkOption types;
  moonraker = "http://${cfg.moonraker}";
  # Moonraker refuses a page whose origin is not this. A browser leaves out port 80.
  host = "$host" + lib.optionalString (cfg.port != 80) ":${toString cfg.port}";
in
{
  options.services.planar = {
    enable = lib.mkEnableOption "Planar, a web interface for Klipper";

    settings = mkOption {
      inherit (pkgs.formats.json { }) type;
      default = lib.importJSON ../planar.json;
      defaultText = lib.literalExpression "lib.importJSON ./planar.json";
      description = "The modules, printers, layouts and settings (README.md, Config). A mistake in it stops the build.";
    };

    extraModules = mkOption {
      type = types.listOf types.path;
      default = [ ];
      description = "Folders of modules that don't come with Planar (docs/modules.md).";
    };

    package = mkOption {
      type = types.package;
      # buildPackages: these files fit every machine, so a board doesn't need a Node.js of its own kind to build them.
      default = pkgs.buildPackages.callPackage ./package.nix { inherit (cfg) settings extraModules; };
      defaultText = lib.literalMD "built from `settings` and `extraModules`";
      description = "The folder to serve.";
    };

    port = mkOption {
      type = types.port;
      default = 4410;
      description = "The port of the page.";
    };

    openFirewall = lib.mkEnableOption "the port in the firewall";

    moonraker = mkOption {
      type = types.str;
      default = "127.0.0.1:${toString config.services.moonraker.port}";
      defaultText = lib.literalExpression ''"127.0.0.1:''${toString config.services.moonraker.port}"'';
      description = "The address of Moonraker.";
    };

    nginx = mkOption {
      type = types.attrsOf types.anything;
      default = { };
      example = lib.literalExpression ''{ locations."/webcam/".proxyPass = "http://127.0.0.1:8080/"; }'';
      description = "More of its nginx virtual host, such as the path of a webcam.";
    };
  };

  config = lib.mkIf cfg.enable {
    services.nginx = {
      enable = true;
      # A G-code file goes through nginx.
      clientMaxBodySize = lib.mkDefault "1G";
      virtualHosts.planar = lib.mkMerge [
        cfg.nginx
        {
          listen = lib.mkDefault (map (addr: { inherit addr; inherit (cfg) port; }) ([ "0.0.0.0" ] ++ lib.optional config.networking.enableIPv6 "[::]"));
          root = cfg.package;
          extraConfig = "gzip_static on;";
          locations = {
            "= /index.html".extraConfig = ''
              add_header Cache-Control "no-cache";
            '';
            # The folder is named after its content.
            "/assets/".extraConfig = ''
              add_header Cache-Control "public, max-age=31536000, immutable";
            '';
            "~ ^/(websocket|printer|api|access|machine|server)(/|$)" = {
              proxyPass = moonraker;
              proxyWebsockets = true;
              # They are below. Both would send each header twice.
              recommendedProxySettings = false;
              # Without the visitor's address, Moonraker takes every request for one of the board's own.
              extraConfig = ''
                proxy_set_header Host ${host};
                proxy_set_header X-Real-IP $remote_addr;
                proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
                proxy_set_header X-Forwarded-Proto $scheme;
                proxy_read_timeout 1h;
                # An upload is passed on as it comes, and not written twice.
                proxy_request_buffering off;
              '';
            };
          };
        }
      ];
    };
    networking.firewall.allowedTCPPorts = lib.mkIf cfg.openFirewall [ cfg.port ];
  };
}
