# Modules

Planar is a small core with modules on top. Everything a person sees on a page is a module, also what comes with Planar.
There is no second way in for our own parts, so the interface is proven by our own use.

## The core

| File | What |
|---|---|
| `core/link.js` | The connection to a printer: one socket, one subscription for what all open modules read, commands, errors, Stop |
| `core/modules.js` | The loader: which modules fit this printer, when their code is fetched, what happens when one breaks |
| `core/grid.js` | The layout: places, allowed sizes, what moves when a panel moves |
| `core/app.js` | The frame: printers, menu, pages, saved layouts, the Stop button |

## A module

A folder with a `module.json` and a script. The folder's name is the module's id.

```json
{
  "name": "Lanes",
  "api": 1,
  "icon": "lanes",
  "style": "style.css",
  "needs": { "any": ["mmu", "AFC"] },
  "panels": { "main": { "sizes": [[3, 4], [6, 4], [9, 4]] } },
  "pages": { "all": { "name": "Lanes" } },
  "fills": { "filament": "spools" },
  "settings": { "humidity": 40 }
}
```

| Field | What |
|---|---|
| `script` | The script, `index.js` if it is left out |
| `style` | CSS that holds only inside this module's own elements |
| `needs` | Klipper objects or Moonraker components, `all` or `any` of them. `"heater_generic *"` is every object of a kind. Not there: the module is off and its code is never fetched |
| `panels` | What can be put on the grid, and its only sizes in columns by rows. Widths are 3, 6, 9 and 12 of 12 |
| `pages` | An entry in the menu, with a page of its own |
| `slots` | Places that other modules may fill, with a line on what they are for |
| `fills` | The slots of others that this one fills, and the function that does it |
| `settings` | The defaults. The build's config sets others, for all printers or for one |

The script exports a function for each panel, page and filled slot. `show` in the manifest names another one.

```js
export function main(el, planar) {
    planar.watch({ mmu: ['gate', 'gate_color'] }, (status) => draw(el, status.mmu))
}
export const spools = (planar) => ({ list: () => planar.status.mmu.gate_color })
```

A module uses only its element and `planar`. It never imports the core or another module.

| `planar.` | What |
|---|---|
| `watch(names, fn)` | Calls `fn(status)` now and after each change, at most once per frame. Name the fields where you can: less to send |
| `status`, `state`, `has(name)` | What is known now, how Klipper is, whether the printer has an object or component |
| `run(gcode)`, `call(method, params)` | A G-code command, a Moonraker method. Both give a promise |
| `on(name, fn)` | `state`, `objects`, `command`, or a notification of Moonraker by its name |
| `slot(name, ...args)` | What others put in a slot of this module: a list of `{ module, value }` |
| `settings` | The settings |
| `signal`, `onClose(fn)` | The end of the panel. What was asked for through `planar` ends by itself, a timer or a listener on `window` does not |

## What the core promises

- **First load.** All manifests are in `index.html`, so knowing what exists costs no request. A module's code is fetched
  when something of it is shown. The page subscribes right after the socket opens, to what it read last time.
- **Failing.** An error while a panel starts or draws takes down that panel, which then offers to start again. A filler
  that breaks is left out. The core catches errors, but not a module that never returns: modules are trusted code.
- **Stop** needs no module, and goes over HTTP when the socket is down.
- **Choosing.** Modules are chosen in the build's config, by name or by a path to a folder. Not on the page.
- **Mistakes** in a manifest or a layout stop the build: another `api`, an unknown field, a size off the grid, panels on
  top of each other, a slot that nobody opens.
- A saved layout that names a panel which is gone keeps the rest.

`api` goes up when a change breaks modules. Adding to `planar` does not change it.
