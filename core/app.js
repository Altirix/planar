// The frame around all modules: which printer, which page, the grid, and Stop. It has no feature of its own.
import { createLink } from './link.js'
import { createModules } from './modules.js'
import * as grid from './grid.js'

const config = JSON.parse(document.getElementById('planar').textContent)
const $ = (id) => document.getElementById(id)
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }
const store = {
    get(key) { try { return JSON.parse(localStorage.getItem('planar.' + key)) } catch { return null } },
    set(key, value) { try { localStorage.setItem('planar.' + key, JSON.stringify(value)) } catch { /* private window */ } },
}

const printers = config.printers?.length ? config.printers : [{ name: location.hostname, url: location.origin }]
const here = Math.max(0, printers.findIndex((p) => new URL(p.url, location).origin === location.origin))
let at = -1, printer, link, modules, ends = [], shown = '', tab = 0

const kind = () => (innerWidth <= 760 || innerHeight <= 520 || (innerWidth <= 1100 && innerHeight > innerWidth) ? 'phone' : innerWidth <= 1300 ? 'narrow' : 'wide')
const sizes = (k) => (id) => grid.sizesFor(modules.panel(id)?.sizes ?? [], k)
const known = (id) => { const p = modules.panel(id); return !!p && modules.usable(p.id) }

// ---- Which printer and page: #/<printer>/<page>

function route() {
    const [n, page = ''] = location.hash.replace(/^#\/?/, '').split('/')
    const i = printers.findIndex((p) => p.name === decodeURIComponent(n))
    open(i < 0 ? here : i)
    draw(decodeURIComponent(page))
}

function open(i) {
    if (i === at) return
    clear()
    link?.close()
    at = i
    printer = printers[i]
    shown = null
    tab = 0
    const url = new URL(printer.url, location).origin
    link = createLink(url, { socket: i === here ? window.earlySocket : undefined })
    window.earlySocket = undefined
    modules = createModules(config.modules, { link, settings: { ...config.settings, ...printer.settings } })
    link.on('state', state)
    // The list from the last visit was wrong or missing. Draw again only if other modules are of use now.
    const usable = () => Object.keys(config.modules).filter(modules.usable).join()
    let was = usable()
    link.on('objects', () => { if (usable() !== was) { was = usable(); shown = null } route() })
    link.start()
    state()
    loadLayout()
}

function clear() { ends.forEach((end) => end()); ends = [] }

// ---- The page: the grid, one panel with tabs on a phone, or a page of a module

function draw(page) {
    menu(page)
    const view = $('view'), k = kind(), now = page + k
    if (now === shown) return
    shown = now
    clear()
    view.className = page ? 'page' : k === 'phone' ? 'phone' : 'grid'
    const p = modules.pages().find((q) => q.key === page)
    if (page) {
        view.replaceChildren()
        if (p) ends.push(modules.mount(view, 'pages', p.id, p.part))
        else if (link.objects.length) view.append(el('p', { textContent: 'This printer has no such page.' }))
        return
    }
    const l = layout(k)
    if (k === 'phone') {
        tab = Math.min(tab, Math.max(0, l.length - 1))
        const box = el('section', { className: 'panel' })
        view.replaceChildren(box, el('nav', { id: 'tabs', ariaLabel: 'Panels' }, ...l.map((id, i) => el('button', { type: 'button', textContent: modules.panel(id).name, ariaPressed: i === tab, onclick: () => { tab = i; shown = null; route() } }))))
        if (l.length) show(box, l[tab])
        return
    }
    view.replaceChildren(...l.map((o) => {
        const box = el('section', { className: 'panel' })
        box.style.gridArea = `${o.y} / ${o.x} / span ${o.h} / span ${o.w}`
        show(box, o.id)
        return box
    }))
}
function show(box, name) {
    const p = modules.panel(name)
    box.ariaLabel = p.name
    box.dataset.panel = name
    ends.push(modules.mount(box, 'panels', p.id, p.part))
}

function menu(page) {
    $('printers').replaceChildren(...printers.map((p, i) => el('a', { href: `#/${encodeURIComponent(p.name)}`, textContent: p.name, ariaCurrent: i === at ? 'true' : null })))
    const base = '#/' + encodeURIComponent(printer.name)
    $('pages').replaceChildren(el('a', { href: base, textContent: 'Print', ariaCurrent: page ? null : 'page' }),
        ...modules.pages().map((p) => el('a', { href: `${base}/${p.key}`, textContent: p.name, ariaCurrent: page === p.key ? 'page' : null })))
}

// ---- Layouts: from git, own changes in Moonraker's database, and a copy here so that the first paint need not wait

const layoutKey = () => 'layouts.' + printer.name
function layout(k) {
    const l = store.get(layoutKey())?.[k] ?? printer.layouts?.[k] ?? config.layouts?.[k] ?? []
    return k === 'phone' ? l.filter(known) : grid.clean(l, known, sizes(k))
}
function loadLayout() {
    const mine = link
    link.on('state', async () => {
        if (link !== mine || mine.state === 'connecting' || mine.layouts) return
        mine.layouts = true
        const got = await mine.call('server.database.get_item', { namespace: 'planar', key: 'layouts' }).then((r) => r.value, () => null)
        if (link !== mine || JSON.stringify(got) === JSON.stringify(store.get(layoutKey()))) return
        store.set(layoutKey(), got)
        shown = null
        route()
    })
}

// ---- The connection, and Stop

const WORDS = { connecting: 'Connecting', startup: 'Klipper is starting', shutdown: 'Klipper has shut down', error: 'Klipper has an error', disconnected: 'Klipper is not running', ready: '' }
function state() {
    document.body.dataset.state = link.state
    $('state').textContent = [WORDS[link.state] ?? link.state, link.message].filter(Boolean).join('\n')
    document.title = printers.length > 1 ? `${printer.name} · Planar` : 'Planar'
}
$('stop').onclick = async () => {
    try { await link.stop() } catch (e) { $('state').textContent = `Stop did not reach the printer. Use the power switch.\n${e.message}` }
}

addEventListener('hashchange', route)
let was = kind()
addEventListener('resize', () => { if (kind() !== was) { was = kind(); route() } })
window.planar = { get link() { return link }, get modules() { return modules } }
route()
