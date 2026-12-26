{
  description = "Planar, a web interface for Klipper printers that opens fast";

  inputs.nixpkgs.url = "github:nixos/nixpkgs/nixos-26.11";

  outputs = { self, nixpkgs }:
    let
      inherit (nixpkgs) lib;
      each = f: lib.genAttrs [ "x86_64-linux" "aarch64-linux" ] (system: f nixpkgs.legacyPackages.${system});
    in
    {
      packages = each (pkgs: { default = pkgs.callPackage ./nix/package.nix { }; });
      nixosModules.default = ./nix/module.nix;
      checks = each (pkgs: {
        module = pkgs.callPackage ./nix/check.nix { };
      });
    };
}
