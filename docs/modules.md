# Modules

Planar is a small core with modules on top. Everything a person sees on a page is a module, also what comes with Planar.
There is no second way in for our own parts, so the interface is proven by our own use.

## The core

| File | What |
|---|---|
| `core/link.js` | The connection to a printer: one socket, one subscription for what all open modules read, commands, errors, Stop |
| `core/modules.js` | The loader: which modules fit this printer, when their code is fetched, what happens when one breaks |
| `core/job.js` | What is known about the running print: progress, time left, layers, the filament of a tool |
| `core/grid.js` | The layout: places, allowed sizes, what moves when a panel moves |
| `core/app.js` | The frame: printers, menu, pages, saved layouts, the Stop button |
| `core/edit.js` | Changing the layout: dragging, sizes, adding and taking off. Fetched when it is used |
| `core/ui.js`, `core/core.css` | What modules draw with: buttons, fields, dialogs, icons, and the look |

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
  "slots": { "spool": "Picking a spool" },
  "fills": { "lanes": "map" },
  "settings": { "dry": { "temperature": 50 } }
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
| `pages.x.fleet` | `true`: a page of all printers. It stands above them in the menu, only with more than one, and brings its own Stop for each |
| `fills` | The slots of others that this one fills, and the function that does it |
| `settings` | The defaults. The build's config sets others, for all printers or for one |

The script exports a function for each panel, page and filled slot. `show` in the manifest names another one.

```js
export function main(el, planar) {
    planar.watch({ mmu: ['gate', 'gate_color'] }, (status) => draw(el, status.mmu))
}
export const map = (planar) => ({ list: () => planar.status.mmu.gate_color })
```

A module uses only its element and `planar`. It never imports the core or another module.

| `planar.` | What |
|---|---|
| `watch(names, fn)` | Calls `fn(status)` now and after each change, at most once per frame. Name the fields where you can: less to send |
| `status`, `state`, `message`, `has(name)` | What is known now, how Klipper is, whether the printer has an object or component |
| `run(gcode)`, `call(method, params)` | A G-code command, a Moonraker method. Both give a promise |
| `on(name, fn)` | `state`, `objects`, `command`, or a notification of Moonraker by its name |
| `slot(name, ...args)` | What others put in a slot of this module: a list of `{ module, value }` |
| `slot('header')` | The core opens one slot itself, `header`: the filler gets an element next to the printer's name. It is shared, so add to it and don't empty it |
| `ui` | See below |
| `printing` | Whether a print runs or is paused. `on('printing', fn)` tells when that changes |
| `running` | Whether a print runs and is not paused. `on('running', fn)` tells when that changes |
| `objects`, `printer`, `url` | The names of Klipper's objects, the printer's name, the address of its web server |
| `config()`, `commands()` | The settings in printer.cfg as Klipper reads them, and all commands with their help. Fetched once, when first asked for |
| `file(path)`, `thumbnail(path, meta, min)` | The address of a print file, and of its picture |
| `holds(tool)` | `{ color, material, spool }` of a tool, from `tool_filament` of klipper-config or else from the variables of the tool's macro |
| `job()` | The running print: `progress()`, `remaining()`, `layers()`, `tool()`, `filament(tool)`, `draw(canvas)`, `meta` |
| `fleet` | All printers. Each has everything that is listed here, for that printer, and `current`, `short` and `stop()` |
| `badge(page, n, why)` | How many things on a page of this module need a person. The menu shows the number |
| `go(page)` | Opens a page like `files.all`, or the print page |
| `slot(name, ...)` | What others put there. `slot('start', path)` asks before a print, from any module |
| `save(script)` | Runs what stages a value and saves it, without a restart where Klipper can. A promise of whether it is saved |
| `store.get(key, other)`, `store.set(key, value)` | Kept in this browser, for this module |
| `settings` | The settings |
| `signal`, `onClose(fn)` | The end of the panel. What was asked for through `planar` ends by itself, a timer or a listener on `window` does not |

### `planar.ui`

| | |
|---|---|
| `h('button.btn', { title: 'x' }, 'text', ...)`, `svg(...)` | An element. Text stays text, so nothing from a printer can become HTML |
| `put(el, text)` | Writes only if it changed |
| `button(label, fn, { icon, kind, name, small, idle })` | Waits for the promise of `fn` and shows its error. `idle: true`: off during a print, with the reason as its tooltip. `idle: 'pause'`: allowed in a pause. `b.lock('why')` switches it off, `b.lock(null)` on |
| `number(name, send, { min, max, step, unit })` | A field that sends when it is entered. `set(v)` shows a value, but not while someone types |
| `slider(name, send, { icon })`, `tabs(name, list, pick, on)` | |
| `dialog(title, body, buttons, { icon, width })` | Gives `{ el, signal, close }`. It ends with the panel |
| `ask(title, { text, ok, danger, fields })` | A question. A promise of the fields' values, or null |
| `toast(text)`, `fail(error)` | |
| `icon(name)` | One of the core's, or your own: a path for 20 by 20 |
| `filename(path)`, `filaments(meta)`, `day(s)`, `bytes(n)`, `color(v)` | A file's name that keeps its end, what a print file needs for each tool, a date, a size, a colour |
| `title`, `duration`, `clock`, `quote` | `fan_generic nevermore` to "Nevermore", seconds to "1 h 10", a time, a value for a G-code parameter |

Classes to use: `.card` (paper) or `.equip` (always dark) around a panel, `.ph` for its first line, `.in` for the rest,
`.btn`, `.field`, `.rw` for rows, `.even` for equal columns. A panel is a size container named `pan`, so
`@container pan (max-width: 460px)` is the way to fit. `node tests/look.js` makes pictures, `tests/sizes.js` finds what
sticks out.

## What the core promises

- **First load.** All manifests are in `index.html`, so knowing what exists costs no request. A module's code is fetched
  when something of it is shown. The page subscribes right after the socket opens, to what it read last time.
- **Failing.** An error while a panel starts or draws takes down that panel, which then offers to start again. A filler
  that breaks is left out. The core catches errors, but not a module that never returns: modules are trusted code.
- **Stop** needs no module, is on every page and above every dialog, and goes over HTTP when the socket is down.
- **Choosing.** Modules are chosen in the build's config, by name or by a path to a folder. Not on the page.
- **Mistakes** in a manifest or a layout stop the build: another `api`, an unknown field, a size off the grid, panels on
  top of each other, a slot that nobody opens.
- A saved layout that names a panel which is gone keeps the rest.

`api` goes up when a change breaks modules. Adding to `planar` does not change it.
