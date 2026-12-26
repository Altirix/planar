# What the first benchmark found

## Planar against Mainsail, 2026-12-26

Seconds until temperatures, macros, camera and chart are on the screen, median of 3. The same simulated printer with six
tools for both, real Klipper and Moonraker, Mainsail 2.18.2 with gzip. On the phone Planar has macros and chart behind
tabs, so there it is only temperatures and camera.

| | First visit | Second | Later |
|---|---|---|---|
| Laptop, Mainsail | 2.6 | 2.8 | 2.7 |
| Laptop, Planar | 0.5 | 0.3 | 0.4 |
| Phone, Mainsail | 15.8 | 15.9 | 16.4 |
| Phone, Planar | 1.0 | 0.9 | 0.9 |

The phone is Chromium with a processor slowed down four times, on a cloud machine. A new phone is faster than that. The
figures compare the two with each other, they don't say how long a real phone takes.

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
