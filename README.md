# Planar

A web interface for Klipper printers that opens fast. A small core, and modules for everything else. It talks to
Moonraker and replaces Mainsail and Fluidd. There is no config editor and no updater: both belong in git.

**State:** the print page works: camera and print, tools, heat, macros, move, fans, nozzle height, console, files with the queue, bed mesh and tuning, history, and changing the layout. Tested in
Chromium with a made-up Moonraker that answers like a real one, and in the simulator with real Klipper. Not on a printer
yet, and not in Safari or Firefox. The other screens are drawn, see `design/`.

```sh
node build.js planar.json dist   # Node 22, no packages to install. planar.json here is an example
npm test                         # needs Playwright, PLAYWRIGHT=<path> if Node doesn't find it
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

`settings` and `layouts` can also stand in a printer, and win there. Other printers need `cors_domains` and
`trusted_clients` in their Moonraker.

## Where things are

| Path | What |
|---|---|
| `core/` | The core, [docs/modules.md](docs/modules.md) says how a module plugs in |
| `modules/` | The modules that come with Planar |
| `build.js` | Checks everything and makes the folder to serve |
| `tests/` | Layout, build, the page in Chromium with modules that crash, the print page, 35 window sizes |
| `design/` | The clickable design: `python3 proto.py && node proto/snap.js` draws it into `project/`. Needs the fonts of deploy-page next to this repo |
| `sim/` | Real Klipper and Moonraker with made-up heaters and tools. Its paths are still those of a cloud session |
| `bench/` | How long Mainsail and a page take to open, with the findings in `notes.md` |
| `old/` | Code from before the design, never run. It is taken apart for the modules, then it goes |

Moved here from `ui/`, `ui-sim/` and `ui-prototype/` of klipper-config.
