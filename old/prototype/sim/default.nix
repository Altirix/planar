# Everything start.sh needs, from the nixpkgs that flake.lock pins.
let
  pkgs = import (builtins.getFlake (toString ../..)).inputs.nixpkgs { system = "x86_64-linux"; };
in
pkgs.linkFarm "ui-sim" {
  inherit (pkgs) klipper moonraker nginx mainsail fluidd nodejs;
  mime = pkgs.mailcap;
  firmware = pkgs.klipper-firmware.override {
    mcu = "linux";
    firmwareConfig = ./linux-mcu.config;
  };
}
