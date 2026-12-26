# The folder that a web server serves, built from a config like planar.json.
{ lib, stdenvNoCC, nodejs-slim, writeText, settings ? lib.importJSON ../planar.json, extraModules ? [ ] }:

stdenvNoCC.mkDerivation {
  name = "planar";
  src = lib.fileset.toSource {
    root = ../.;
    fileset = lib.fileset.unions [ ../build.js ../package.json ../core ../modules ];
  };
  nativeBuildInputs = [ nodejs-slim ];
  # A module of your own is a folder, and its name is the module's id.
  configFile = writeText "planar.json" (builtins.toJSON (settings // {
    modules = settings.modules or [ ] ++ map (m: "${m}") extraModules;
  }));
  buildPhase = ''
    runHook preBuild
    node build.js "$configFile" "$out"
    runHook postBuild
  '';
  dontInstall = true;
  dontFixup = true;
  meta = {
    description = "A web interface for Klipper printers that opens fast";
    homepage = "https://github.com/Altirix/planar";
    platforms = lib.platforms.all;
  };
}
