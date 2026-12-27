# Planar

A web interface for Klipper printers that opens fast. A small core, and modules for everything else. It talks to
Moonraker and replaces Mainsail and Fluidd. There is no config editor and no updater: both belong in git.

**State:** these work: the print page with camera, tools, heat, macros, move, fans, height, limits and console, files with
the queue, macros with their variables, the G-code view, bed mesh and tuning, history, the machine page with the way of saved values to git, the questions Klipper
asks, all printers on one page, changing the layout, filament units with Happy Hare or AFC, and going on with a print
after a crash. Tested in Chromium, Firefox and WebKit (Safari's engine) with a made-up Moonraker that answers like a real
one. In the simulator with real Klipper a print ran from the upload to the end, with a pause and a second tool. Not on a
printer yet, and not with a real filament unit.

```sh
node build.js planar.json dist   # Node 22, no packages to install. planar.json here is an example
npm ci && npm test               # the tests do need packages, CONTRIBUTING.md has all checks
```

`dist/` goes behind the web server that also passes `/websocket`, `/printer`, `/server` and `/machine` to Moonraker.
Serve `index.html` with `no-cache`, and `assets/` as immutable: its folder is named after the content.

## Config

```json
{
  "modules": ["heat", "../my-modules/enclosure"],
  "printers": [{ "name": "Voron 2.4", "url": "/" }, { "name": "Voron V0.2", "url": "http://silt" }],
  "settings": { "heat": { "digits": 1 } },
  "layouts": { "wide": [{ "id": "heat.main", "x": 1, "y": 1, "w": 9, "h": 4 }], "narrow": [], "phone": ["heat.main"] }
}
```

`wide-free` and `narrow-free` are the layouts while nothing prints, also in a pause. Without them it is `wide` and `narrow`,
and a printer's own `wide` goes before the shared `wide-free`.
`settings` and `layouts` can also stand in a printer, and win there. Other printers need `cors_domains` and
`trusted_clients` in their Moonraker.

## On NixOS

```nix
inputs.planar.url = "github:Altirix/planar";

# in a host
imports = [ inputs.planar.nixosModules.default ];
services.planar = {
  enable = true;
  openFirewall = true;
  settings = lib.importJSON ./planar.json;
  nginx.locations."/webcam/".proxyPass = "http://127.0.0.1:8080/";
};
```

It has its own port, 4410, so it runs next to Mainsail. The origin of the page has that port too: Moonraker on another
printer needs `*://<host>:4410` in `cors_domains`. `nix flake check` builds it and tests its nginx.

## Filament units

`modules/lanes` is off unless the printer has Happy Hare (`mmu`) or AFC. Its panel is in no start layout, so put
`lanes.main` into all layouts of that printer, or add it on the page. `modules/lanes/model.js` turns both into one
picture, and is the place for a third kind. `modules/spools` picks a spool from Spoolman.

## After a crash

`modules/continue` offers to go on with a print that did not end. It needs the commands `CONTINUE_AT`, `CONTINUE_PLACE`
and `CONTINUE_PRINT` of klipper-config, and shows nothing without them. It heats, homes only X and Y, and asks for the
height with a sheet of paper, as the bed can't be probed with a print on it.

## Saved values and git

Heights, meshes and the like are saved on the printer and committed by klipper-config's `calibrationSync`. Planar only
shows how far that is. *Machine, connect to git* shows the public key that the host made, how to add it on GitHub, and
tests it. Planar never asks for a login, a token or a private key. It reads the key only from the host's
`/calibration/connection.json`, never from Moonraker's files: anyone on the network can write those, and could put their
own key in front of you.

## Where things are

| Path | What |
|---|---|
| `core/` | The core, [docs/modules.md](docs/modules.md) says how a module plugs in |
| `modules/` | The modules that come with Planar |
| `nix/` | The package, the NixOS module and its test |
| `build.js` | Checks everything and makes the folder to serve |
| `tests/` | `unit/` for the logic. Else: layout, build, the page in a browser with modules that crash, each page, eight printers, filament units, 35 window sizes |
| `design/` | The clickable design: `python3 proto.py && node proto/snap.js` draws it into `project/`. Needs the fonts of deploy-page next to this repo |
| `sim/` | Real Klipper and Moonraker with made-up heaters and tools. Its paths are still those of a cloud session |
| `bench/` | How long Mainsail and a page take to open, with the findings in `notes.md` |

Moved here from `ui/`, `ui-sim/` and `ui-prototype/` of klipper-config.
