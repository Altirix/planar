// The frame around all modules: which printer, which page, the grid, and Stop. It has no feature of its own.
import { createLink } from './link.js'
import { createModules } from './modules.js'
import * as grid from './grid.js'
import { button, clock, closeDialogs, fail, filename, h, icon, put, svg, tabs } from './ui.js'

const config = JSON.parse(document.getElementById('planar').textContent)
const $ = (id) => document.getElementById(id)
const store = {
    get(key) { try { return JSON.parse(localStorage.getItem('planar.' + key)) } catch { return null } },
    set(key, value) { try { localStorage.setItem('planar.' + key, JSON.stringify(value)) } catch { /* private window */ } },
}

const printers = config.printers?.length ? config.printers : [{ name: location.hostname, url: location.origin }]
const here = Math.max(0, printers.findIndex((p) => new URL(p.url, location.href).origin === location.origin))
const links = [] // one for each printer that was opened or is followed
let at = -1, printer, link, modules, ends = [], shown = '', laid = '', tab = 0, frame, page = '', stopEdit = null
let boxes = new Map() // panel id: { box, end }
let badges = new Map() // page: { n, why }

const kind = () => (innerWidth <= 760 || innerHeight <= 520 || (innerWidth <= 1100 && innerHeight > innerWidth) ? 'phone' : innerWidth <= 1300 ? 'narrow' : 'wide')
// While nothing prints, or in a pause, the grid is another one: moving matters then, and the height of the nozzle does not.
const free = () => !(link.status.print_stats ? link.running : store.get('runs.' + printer.name))
// A printer with a layout of its own in git keeps that one, unless it also has one for when it is free.
const place = () => { const k = kind(), f = k + '-free'; return free() && (printer.layouts?.[k] ? printer.layouts : config.layouts)?.[f] ? f : k }
const sizes = (k) => (id) => grid.sizesFor(modules.panel(id)?.sizes ?? [], k)
const known = (id) => { const p = modules.panel(id); return !!p && modules.usable(p.id) }

// ---- Which printer and page: #/<printer>/<page>

function route() {
    const [n, to = ''] = location.hash.replace(/^#\/?/, '').split('/')
    const i = printers.findIndex((p) => p.name === decodeURIComponent(n))
    open(i < 0 ? here : i)
    page = decodeURIComponent(to)
    document.body.classList.toggle('paged', !!page)
    draw()
}

function open(i) {
    if (i === at) return
    clear()
    closeDialogs()
    frame?.abort()
    frame = new AbortController()
    at = i
    badges = new Map()
    printer = printers[i]
    shown = null
    tab = 0
    const url = new URL(printer.url, location.href).origin
    const fresh = !links[i]
    link = links[i] ??= createLink(url, { socket: i === here ? window.earlySocket : undefined })
    window.earlySocket = undefined
    modules = createModules(config.modules, { link, printer: printer.name, settings: { ...config.settings, ...printer.settings }, fleet: () => printers.map((p, k) => ({ printer: p.name, short: p.short, link: follow(k) })), badge(p, n, why) { if (badges.get(p)?.n === n) return; badges.set(p, { n, why }); menu() } })
    link.on('state', state, frame.signal)
    // The list from the last visit was wrong or missing. Draw again only if other modules are of use now.
    const usable = () => Object.keys(config.modules).filter(modules.usable).join()
    let was = usable()
    link.on('objects', () => { if (usable() !== was) { was = usable(); shown = null; actions() } route() }, frame.signal)
    link.on('running', (on) => { store.set('runs.' + printer.name, on); draw() }, frame.signal)
    link.watch({ print_stats: ['filename'] }, ({ print_stats: p }) => $('sub').replaceChildren(p?.filename ? filename(p.filename) : ''), { signal: frame.signal })
    put($('title'), printer.name)
    put($('sub'), '')
    // The panels are drawn right after this.
    if (fresh) {
        link.hold(new Promise((r) => queueMicrotask(() => r(modules.settled()))))
        link.start()
        ring(i)
    }
    state()
    actions()
    loadLayout()
}
// The other printers, for their rings in the menu and for modules that show more than one. Not before the first paint.
function follow(i) {
    if (!links[i]) { links[i] = createLink(new URL(printers[i].url, location.href).origin); links[i].start(); ring(i) }
    return links[i]
}
if (printers.length > 1) setTimeout(() => printers.forEach((_, i) => follow(i)), 2000)
const rings = printers.map(() => svg('svg', { class: 'ringed', viewBox: '0 0 20 20', 'aria-hidden': 'true' }, svg('circle', { cx: 10, cy: 10, r: 7.5 }), svg('circle', { cx: 10, cy: 10, r: 7.5, pathLength: 100, class: 'part' })))
function ring(i) {
    const l = links[i], draw = () => {
        const { state } = l.status.print_stats ?? {}, up = l.state === 'ready', part = up && l.printing ? l.status.virtual_sdcard?.progress ?? 0 : 0
        rings[i].lastChild.setAttribute('stroke-dasharray', `${part * 100} 200`)
        rings[i].classList.toggle('needs', ['shutdown', 'error'].includes(l.state) || (up && ['paused', 'error'].includes(state)))
        rings[i].classList.toggle('away', !up)
    }
    l.watch({ print_stats: ['state'], virtual_sdcard: ['progress'] }, draw)
    l.on('state', draw)
    draw()
}
// What a module puts next to the title, like Pause. It stays while the pages change.
function actions() {
    frame.actions?.abort()
    const mine = frame.actions = new AbortController()
    frame.signal.addEventListener('abort', () => mine.abort())
    const box = h('div')
    $('actions').replaceChildren(box)
    modules.slot('header', mine.signal, box)
}

function clear() { stopEdit?.(); ends.forEach((end) => end()); ends = []; for (const b of boxes.values()) b.end(); boxes = new Map() }

// ---- The page: the grid, one panel with tabs on a phone, or a page of a module

function draw() {
    menu()
    const view = $('view'), k = kind(), now = page + k, at = place()
    if (now === shown) {
        if (!page && at !== laid) { stopEdit?.(); laid = at; arrange(layout(at)) }
        return
    }
    shown = now
    laid = at
    clear()
    // Such a page has its own title, and a Stop for each printer.
    document.body.classList.toggle('fleet', modules.pages().some((p) => p.fleet && p.key === page))
    view.className = page ? 'page' : k === 'phone' ? 'phone' : 'grid'
    if (page) {
        const p = modules.pages().find((q) => q.key === page)
        view.replaceChildren()
        if (p) ends.push(modules.mount(view, 'pages', p.id, p.part))
        else if (link.objects.length) view.append(h('p.empty', 'This printer has no such page.'))
        return
    }
    const l = layout(at)
    view.replaceChildren()
    if (k !== 'phone') return arrange(l)
    // The first panel stays, the others share the place under it.
    const [first, ...rest] = l
    view.classList.toggle('one', !rest.length)
    if (first) view.append(show(first))
    if (!rest.includes(tab)) tab = rest[0]
    const bar = tabs('Panels', rest.map((id) => ({ id, name: modules.panel(id).short ?? modules.panel(id).name })), (id) => {
        if (id === tab) return
        remove(tab)
        tab = id
        view.append(show(id))
    }, tab)
    view.append(h('div', { id: 'tabs' }, bar, button('', edit, { icon: 'edit', name: 'Choose the panels', small: true, kind: 'edit' })))
    if (tab) view.append(show(tab))
}
function show(name) {
    const p = modules.panel(name), box = h('section.panel', { ariaLabel: p.name, data: { panel: name } })
    boxes.set(name, { box, end: modules.mount(box, 'panels', p.id, p.part) })
    return box
}
function remove(id) { const b = boxes.get(id); b?.end(); b?.box.remove(); boxes.delete(id) }
// Panels that stay are only moved, so the camera and the chart go on.
function arrange(list) {
    for (const id of [...boxes.keys()]) if (!list.some((o) => o.id === id)) remove(id)
    for (const o of list) {
        if (!boxes.has(o.id)) $('view').append(show(o.id))
        boxes.get(o.id).box.style.gridArea = `${o.y} / ${o.x} / span ${o.h} / span ${o.w}`
    }
}

const entry = (href, i, name, short, current, badge) => h('a', { href, ariaCurrent: current }, typeof i === 'string' ? icon(i) : i, h('span.full', name), h('span.short', short ?? name), badge?.n > 0 && h('b.count', { title: badge.why }, badge.n))
function menu() {
    const base = '#/' + encodeURIComponent(printer.name), all = modules.pages().filter((p) => p.fleet), wide = all.some((p) => p.key === page)
    // Pages of all printers stand above them, and only with more than one.
    $('printers').replaceChildren(...(printers.length > 1 ? all : []).map((p) => entry(`${base}/${p.key}`, p.icon, p.name, p.short, page === p.key ? 'page' : null)),
        ...printers.map((p, i) => entry(`#/${encodeURIComponent(p.name)}`, printers.length > 1 ? rings[i] : 'box', p.name, p.short, i === at && !wide ? 'true' : null)))
    $('pages').replaceChildren(entry(base, 'nozzle', 'Print', null, page ? null : 'page'),
        ...modules.pages().filter((p) => !p.fleet).map((p) => entry(`${base}/${p.key}`, p.icon, p.name, p.short, page === p.key ? 'page' : null, badges.get(p.key))))
}

// ---- Layouts: from git, own changes in Moonraker's database, and a copy here so that the first paint need not wait

const layoutKey = () => 'layouts.' + printer.name
const fromGit = (k) => printer.layouts?.[k] ?? config.layouts?.[k] ?? []
function layout(k) {
    const l = store.get(layoutKey())?.[k] ?? fromGit(k)
    return k === 'phone' ? (Array.isArray(l) ? l : []).filter(known) : grid.clean(l, known, sizes(k))
}
function loadLayout() {
    const mine = link
    const load = async () => {
        if (link !== mine || mine.state === 'connecting' || mine.layouts) return
        mine.layouts = true
        const got = await mine.call('server.database.get_item', { namespace: 'planar', key: 'layouts' }).then((r) => r.value, () => null)
        if (link !== mine || stopEdit || JSON.stringify(got) === JSON.stringify(store.get(layoutKey()))) return
        store.set(layoutKey(), got)
        shown = null
        route()
    }
    link.on('state', load, frame.signal)
    load()
}
// null: back to the one from git. Each kind of window is saved on its own, so two devices don't undo each other.
let saves = Promise.resolve()
function save(k, list) {
    const { [k]: _, ...others } = store.get(layoutKey()) ?? {}, to = link
    store.set(layoutKey(), list ? { ...others, [k]: list } : others)
    // One after the other, else an early one could win.
    saves = saves.then(() => to.call(list ? 'server.database.post_item' : 'server.database.delete_item', { namespace: 'planar', key: `layouts.${k}`, ...(list && { value: list }) }))
        .catch((e) => { if (list) fail(new Error(`The layout is kept in this browser only. The printer did not take it: ${e.message}`)) })
}

async function edit() {
    const k = place(), mine = link
    const { editGrid, editTabs } = await import('./edit.js')
    if (stopEdit || page || link !== mine || place() !== k) return
    let list = layout(k)
    const board = {
        view: $('view'), kind: k, sizes: sizes(k), list: () => list, panels: modules.panels, info: modules.panel,
        // `draft`: only while dragging, nothing is saved yet.
        set(next, draft) { if (!draft) { list = next; save(k, next) } k === 'phone' ? redraw() : arrange(next) },
        reset() { save(k, null); list = layout(k); k === 'phone' ? redraw() : arrange(list) },
        json: () => ({ [k]: list }),
    }
    if (k === 'phone') return editTabs(board)
    document.body.classList.add('edit')
    stopEdit = editGrid(board, () => { stopEdit = null; document.body.classList.remove('edit'); arrange(list) })
}
const redraw = () => { shown = null; draw() }
$('edit').onclick = () => edit().catch(fail)

// ---- The connection, and Stop

const WORDS = {
    connecting: ['Connecting', 'connecting'], startup: ['Klipper is starting', 'starting'], shutdown: ['Klipper has shut down', 'down'],
    error: ['Klipper has an error', 'error'], disconnected: ['Klipper is not running', 'off'], ready: ['', ''],
}
let patience
function state() {
    const s = link.state, [text, word] = WORDS[s] ?? [s, s], halt = $('halt')
    clearTimeout(patience)
    document.body.dataset.state = s
    $('live').dataset.word = document.body.dataset.word = word
    document.title = printers.length > 1 ? `${printer.name} · Planar` : 'Planar'
    if (s !== 'ready') { closeDialogs(); stopEdit?.() }
    // Klipper ends its messages with what to type. There are buttons for that.
    const why = link.message.replace(/\s*Once the underlying issue is corrected[\s\S]*$/, '').trim()
    const fill = (title, text, ...buttons) => { halt.hidden = !title; put($('state'), title); put($('why'), text); $('again').replaceChildren(...buttons) }
    halt.toggleAttribute('data-bad', s === 'shutdown' || s === 'error')
    const restart = button('Restart', () => link.call('printer.firmware_restart'), { icon: 'again', kind: 'primary', name: 'Restart Klipper and the boards' })
    if (s === 'ready' || s === 'connecting') fill('', '')
    if (s === 'connecting') {
        put($('state'), text)
        // Most of the time this is over before anyone could read it.
        patience = setTimeout(() => fill('No answer', 'This printer does not answer. A print may still be running. Trying again until it does.'), 2500)
    }
    if (s === 'startup') fill(text, why)
    if (s === 'shutdown' || s === 'error') fill(text, why, restart, button('Restart only Klipper', () => link.call('printer.restart'), { name: 'Restart Klipper, not the boards' }))
    if (s === 'disconnected') fill(text, why || 'Its service has stopped.', button('Start Klipper', () => link.call('machine.services.restart', { service: 'klipper' }), { icon: 'play', kind: 'primary' }))
}
$('stop').onclick = async () => {
    try { await link.stop() } catch (e) { fail(new Error(`Stop did not reach the printer. Use the power switch.\n${e.message}`)) }
}
setInterval(function tick() { put($('live'), ''); $('live').replaceChildren(h('span', clock())); return tick }(), 10000)

addEventListener('hashchange', route)
let was = kind()
addEventListener('resize', () => { if (kind() !== was) { was = kind(); route() } })
window.planar = { get link() { return link }, get modules() { return modules } }
route()
