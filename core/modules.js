// The module loader. A module is a manifest that came with the page, and a script that is fetched when something of it
// is shown. What a module can do is in docs/modules.md, all of it goes through the object made in `api`.
import { matches } from './link.js'
import { createJob } from './job.js'
import * as ui from './ui.js'

export const API = 1

// Whether the printer has what a module needs. `have` holds Klipper's objects and Moonraker's components.
export function fits(needs, have) {
    const one = (n) => have.some((h) => matches(n, h))
    return (needs?.all ?? []).every(one) && (!needs?.any || needs.any.some(one))
}

// One rule for all modules: what would harm a running print is off meanwhile, and says why.
function button(link, signal, label, fn, options = {}) {
    const b = ui.button(label, fn, options)
    if (!options.idle) return b
    const pause = options.idle === 'pause'
    const set = () => b.lock((pause ? link.running : link.printing) ? (options.name ?? label) + ': not during a print' : null, 'print')
    link.on(pause ? 'running' : 'printing', set, signal)
    set()
    return b
}

/** @param {any} entries @param {{ link: any, printer?: string, settings?: any, onChange?: (id: string) => void, badge?: (part: string, n: number, why: string) => void, fleet?: () => any[], load?: (src: string) => Promise<any> }} options */
export function createModules(entries, { link, printer = '', settings = {}, onChange = () => {}, badge = () => {}, fleet = () => [], load = (src) => import(src) }) {
    const failed = new Map() // module id: the error
    const loads = new Map()
    const own = { link, printer }

    const usable = (id, { link } = own) => !!entries[id] && entries[id].manifest.api === API && fits(entries[id].manifest.needs, [...link.objects, ...link.components])
    // Panels are named "module.panel", so two modules can both have a "main".
    function panel(name) {
        const at = name.indexOf('.'), id = name.slice(0, at), p = entries[id]?.manifest.panels?.[name.slice(at + 1)]
        return p && { ...p, id, part: name.slice(at + 1), name: p.name ?? entries[id].manifest.name, icon: p.icon ?? entries[id].manifest.icon }
    }
    const list = (kind) => Object.entries(entries).flatMap(([id, { manifest }]) => (usable(id) ? Object.entries(manifest[kind] ?? {}).map(([part, p]) => ({ ...p, id, part, key: `${id}.${part}`, name: p.name ?? manifest.name, icon: p.icon ?? manifest.icon })) : []))

    function script(id) {
        if (!loads.has(id)) {
            const { src, style, tries = 0 } = entries[id]
            let looks
            if (style && !document.querySelector(`link[data-module="${id}"]`)) {
                const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: style })
                css.dataset.module = id
                // Drawn after its style, so nothing jumps. Without it is better than not at all.
                looks = new Promise((done) => { css.onload = css.onerror = done })
                document.head.append(css)
            }
            // A browser keeps a failed import for good, so another try needs another address.
            const p = Promise.all([load(tries ? `${src}?${tries}` : src), looks]).then(([m]) => m)
            p.catch(() => { loads.delete(id); entries[id].tries = tries + 1 })
            loads.set(id, p)
        }
        return loads.get(id)
    }

    function setFailed(id, error) {
        if (error) { console.error(`Module ${id}:`, error); failed.set(id, error) } else failed.delete(id)
        onChange(id)
    }

    // What a module gets. The signal ends with the panel, and everything asked for through here ends with it.
    // `of` is another printer: the same module, talking to that one.
    function api(id, signal, broke, of = own) {
        const { link, printer } = of
        const guard = (fn) => (...a) => { try { return fn(...a) } catch (e) { broke(e) } }
        return {
            signal,
            settings: { ...entries[id].manifest.settings, ...settings[id] },
            get state() { return link.state },
            get message() { return link.message },
            get status() { return link.status },
            get objects() { return link.objects },
            get printing() { return link.printing },
            get running() { return link.running },
            url: link.url,
            // The address of a print file, and of its picture that is at least `min` wide, or else the biggest.
            file: (path) => `${link.url}/server/files/gcodes/${path.split('/').map(encodeURIComponent).join('/')}`,
            thumbnail(path, meta, min) {
                const all = [...(meta?.thumbnails ?? [])].sort((a, b) => a.width - b.width), t = all.find((x) => x.width >= min) ?? all.at(-1)
                return t ? this.file([...path.split('/').slice(0, -1), t.relative_path].join('/')) + `?${Math.round(meta.modified ?? 0)}` : null
            },
            // What is in a tool: from klipper-config's tool_filament, else from the variables of its macro. Watch those to
            // know when it changes.
            holds(tool) {
                const kept = link.status.tool_filament?.tools?.[tool]
                if (kept) return { color: ui.color(kept.color), material: kept.material || '', spool: kept.spool_id ?? null }
                const name = link.objects.find((o) => o.toLowerCase() === 'gcode_macro t' + tool), m = link.status[name] ?? {}
                return { color: ui.color(m.color), material: m.material || '', spool: m.spool_id ?? null }
            },
            go: (page = '') => { location.hash = `#/${encodeURIComponent(printer)}${page && '/' + page}` },
            printer,
            // All printers, this one too. Each has everything that `planar` has, but for that printer, and `stop`.
            get fleet() { return fleet().map((f) => Object.assign(api(id, signal, broke, f), { short: f.short, current: f.link === own.link, stop: f.link.stop })) },
            job() { return createJob(this) },
            // How many things on a page of this module need a person. The menu shows it.
            badge: (part, n, why = '') => { if (!signal.aborted) badge(`${id}.${part}`, n, why) },
            ui: {
                ...ui,
                button: (label, fn, options) => button(link, signal, label, fn, options),
                // It ends with the panel that opened it, and gets the style of the module.
                dialog: (name, body, actions, options) => { const d = ui.dialog(name, body, actions, options); d.el.classList.add('m-' + id); signal.addEventListener('abort', d.close, { once: true, signal: d.signal }); return d },
            },
            store: {
                get: (key, other) => { try { return JSON.parse(localStorage.getItem(`planar.${printer}.${id}.${key}`)) ?? other } catch { return other } },
                set: (key, value) => { try { localStorage.setItem(`planar.${printer}.${id}.${key}`, JSON.stringify(value)) } catch { /* private window */ } },
            },
            config: link.config,
            commands: link.commands,
            has: link.has,
            call: link.call,
            run: link.run,
            // Runs what stages a value, then saves it. With live_calibration (klipper-config) nothing restarts. True: it is saved.
            async save(script) {
                const live = 'SAVE_CALIBRATION' in await link.commands(), all = (end) => [script, end].filter(Boolean).join('\n')
                if (live) { await link.run(all('SAVE_CALIBRATION')); return true }
                if (link.printing) throw new Error('This printer can only save with a restart, so not during a print')
                if (!await ui.ask('Save with a restart?', { text: 'This Klipper can only save by restarting. Homing, levelling and the temperatures are lost.', ok: 'Save and restart' })) return false
                await link.run(all('SAVE_CONFIG'))
                return true
            },
            watch: (wanted, fn, until) => link.watch(wanted, fn, { signal: until ? AbortSignal.any([signal, until]) : signal, failed: broke }),
            on: (name, fn) => link.on(name, guard(fn), signal),
            onClose: (fn) => signal.addEventListener('abort', fn, { once: true }),
            slot: (name, ...args) => slot(name, of, signal, ...args),
        }
    }

    // What other modules put in a slot. One that fails is left out.
    async function slot(name, of, signal, ...args) {
        const fillers = Object.entries(entries).filter(([id, { manifest }]) => manifest.fills?.[name] && usable(id, of))
        const got = await Promise.all(fillers.map(async ([id, { manifest }]) => {
            try {
                const m = await script(id)
                if (signal.aborted) return
                return { module: id, value: await m[manifest.fills[name]](api(id, signal, (e) => setFailed(id, e), of), ...args) }
            } catch (e) { setFailed(id, e) }
        }))
        return got.filter(Boolean)
    }

    // Shows a panel or a page in an element. Returns a function that ends it.
    function mount(el, kind, id, part, ...args) {
        let run = new AbortController()
        const end = () => run.abort()
        async function begin() {
            const mine = run = new AbortController()
            // Its own element each time, so a panel that broke halfway leaves nothing behind.
            const root = document.createElement('div')
            root.className = 'module m-' + id
            el.replaceChildren(root)
            el.ariaBusy = 'true'
            const broke = (e) => {
                if (mine.signal.aborted) return
                mine.abort()
                setFailed(id, e)
                el.ariaBusy = null
                el.replaceChildren(stopped(entries[id].manifest.name, () => { setFailed(id); begin() }))
            }
            try {
                const m = await script(id)
                if (mine.signal.aborted) return
                await m[entries[id].manifest[kind][part].show ?? part](root, api(id, mine.signal, broke), ...args)
                if (!mine.signal.aborted) el.ariaBusy = null
            } catch (e) { broke(e) }
        }
        begin()
        return end
    }

    // Once everything that was asked for so far is here and has started.
    const settled = async () => { await Promise.allSettled([...loads.values()]); await new Promise((r) => setTimeout(r)) }
    return { entries, failed, settled, usable: (id) => usable(id), panel, panels: () => list('panels'), pages: () => list('pages'), mount, slot: (name, signal, ...args) => slot(name, own, signal, ...args) }
}

function stopped(name, again) {
    return ui.h('.stopped', ui.icon('warn'), ui.h('b', `${name} stopped`), ui.button('Start again', again, { icon: 'again' }))
}
