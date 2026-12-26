let pkgs = (builtins.getFlake "github:nixos/nixpkgs/a70507a5bf7d2cf17e49402ec3da4471a4d2867d").legacyPackages.x86_64-linux; in {
 moonraker = pkgs.moonraker; mainsail = pkgs.mainsail; klipper = pkgs.klipper;
 fw = pkgs.klipper-firmware.override { mcu="linux"; firmwareConfig = /home/user/nix-config/tests/klipper-linux.config; };
 py = pkgs.python3;
}
