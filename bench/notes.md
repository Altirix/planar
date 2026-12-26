# What the first benchmark found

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
