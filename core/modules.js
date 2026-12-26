// The module loader. A module is a manifest that came with the page, and a script that is fetched when something of it
// is shown. What a module can do is in docs/modules.md, all of it goes through the object made in `api`.
import { matches } from './link.js'

export const API = 1

// Whether the printer has what a module needs. `have` holds Klipper's objects and Moonraker's components.
export function fits(needs, have) {
    const one = (n) => have.some((h) => matches(n, h))
    return (needs?.all ?? []).every(one) && (!needs?.any || needs.any.some(one))
}

export function createModules(entries, { link, settings = {}, onChange = () => {}, load = (src) => import(src) }) {
    const failed = new Map() // module id: the error
    const loads = new Map()
    const have = () => [...link.objects, ...link.components]

    const usable = (id) => !!entries[id] && entries[id].manifest.api === API && fits(entries[id].manifest.needs, have())
    // Panels are named "module.panel", so two modules can both have a "main".
    function panel(name) {
        const at = name.indexOf('.'), id = name.slice(0, at), p = entries[id]?.manifest.panels?.[name.slice(at + 1)]
        return p && { ...p, id, part: name.slice(at + 1), name: p.name ?? entries[id].manifest.name, icon: p.icon ?? entries[id].manifest.icon }
    }
    const list = (kind) => Object.entries(entries).flatMap(([id, { manifest }]) => (usable(id) ? Object.entries(manifest[kind] ?? {}).map(([part, p]) => ({ ...p, id, part, key: `${id}.${part}`, name: p.name ?? manifest.name, icon: p.icon ?? manifest.icon })) : []))

    function script(id) {
        if (!loads.has(id)) {
            const { src, style, tries = 0 } = entries[id]
            if (style && !document.querySelector(`link[data-module="${id}"]`)) {
                const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: style })
                css.dataset.module = id
                document.head.append(css)
            }
            // A browser keeps a failed import for good, so another try needs another address.
            const p = load(tries ? `${src}?${tries}` : src)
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
    function api(id, signal, broke) {
        const guard = (fn) => (...a) => { try { return fn(...a) } catch (e) { broke(e) } }
        return {
            signal,
            settings: { ...entries[id].manifest.settings, ...settings[id] },
            get state() { return link.state },
            get status() { return link.status },
            has: link.has,
            call: link.call,
            run: link.run,
            watch: (wanted, fn) => link.watch(wanted, fn, { signal, failed: broke }),
            on: (name, fn) => link.on(name, guard(fn), signal),
            onClose: (fn) => signal.addEventListener('abort', fn, { once: true }),
            slot: (name, ...args) => slot(name, signal, ...args),
        }
    }

    // What other modules put in a slot. One that fails is left out.
    async function slot(name, signal, ...args) {
        const fillers = Object.entries(entries).filter(([id, { manifest }]) => manifest.fills?.[name] && usable(id))
        const got = await Promise.all(fillers.map(async ([id, { manifest }]) => {
            try {
                const m = await script(id)
                if (signal.aborted) return
                return { module: id, value: await m[manifest.fills[name]](api(id, signal, (e) => setFailed(id, e)), ...args) }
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

    return { entries, failed, usable, panel, panels: () => list('panels'), pages: () => list('pages'), mount, slot }
}

function stopped(name, again) {
    const box = document.createElement('div'), text = document.createElement('b'), b = document.createElement('button')
    box.className = 'stopped'
    text.textContent = `${name} stopped`
    b.type = 'button'
    b.textContent = 'Start again'
    b.onclick = again
    box.append(text, b)
    return box
}
