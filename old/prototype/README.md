# Interface prototype

The start for our own replacement of Mainsail and Fluidd: a fast page, a printer without hardware to try it on, and
the benchmark.

| Path | What |
|---|---|
| `page/` | The page, plain HTML and JavaScript on Moonraker's websocket. No build step. |
| `sim/start.sh` | Klipper, Moonraker, nginx and a camera, with 10 temperatures and 15 macros, like the 2.4 |
| `../../bench/bench.js` | Opens Mainsail and the page in Chromium and prints how long each takes |
| `mainsail-2.18.2.patch` | The patched Mainsail that was tried. It gained about 15 %, so it was not kept. |

```sh
sudo old/prototype/sim/start.sh
cd bench && NODE_PATH=<where playwright is> node bench.js 5 phone
```

The simulator listens on port 80 of 127.0.1.1 (Mainsail), 127.0.1.2 (Fluidd) and 127.0.1.3 (the page). A browser must
ask for the name `printer`, as Moonraker checks the origin: `--host-resolver-rules=MAP printer 127.0.1.3`.

## Why Mainsail is slow

- A phone spends the time in Vue and Vuetify, which build 467 components for one dashboard. The network is a small part.
- Preloading, HTTP/2 and the service worker gained nothing that shows on a repeat visit.
- Many of the components are hidden: a dialog for each temperature and each macro, the closed sidebar.

So: build only what is on the screen, and the rest when it is opened.

## Tested, and not

- Tested on the simulator: macros with parameters, pause, resume, cancel, emergency stop, restart after it. Heater
  targets only against a made-up Moonraker: the right commands are sent.
- Not tested: a real board, a real camera, a real phone, Safari and Firefox, a camera that is rotated or flipped, a lost
  connection, Klipper that is not ready when the page opens.
- The simulator has no heaters and no axes (`kinematics: none`). Its temperatures never change, and Mainsail's chart
  stays empty on it.
- Times are from a cloud machine with a slowed down CPU. Compare them with each other only.
- Video is MJPEG only, and only the first camera.
