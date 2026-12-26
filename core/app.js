// The frame around all modules: which printer, which page, the grid, and Stop. It has no feature of its own.
import { createLink } from './link.js'
import { createModules } from './modules.js'
import * as grid from './grid.js'
import { button, clock, closeDialogs, fail, h, icon, put, tabs } from './ui.js'

const config = JSON.parse(document.getElementById('planar').textContent)
const $ = (id) => document.getElementById(id)
const store = {
    get(key) { try { return JSON.parse(localStorage.getItem('planar.' + key)) } catch { return null } },
    set(key, value) { try { localStorage.setItem('planar.' + key, JSON.stringify(value)) } catch { /* private window */ } },
}

const printers = config.printers?.length ? config.printers : [{ name: location.hostname, url: location.origin }]
const here = Math.max(0, printers.findIndex((p) => new URL(p.url, location).origin === location.origin))
let at = -1, printer, link, modules, ends = [], shown = '', tab = 0, frame, page = ''

const kind = () => (innerWidth <= 760 || innerHeight <= 520 || (innerWidth <= 1100 && innerHeight > innerWidth) ? 'phone' : innerWidth <= 1300 ? 'narrow' : 'wide')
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
    link?.close()
    at = i
    printer = printers[i]
    shown = null
    tab = 0
    const url = new URL(printer.url, location).origin
    link = createLink(url, { socket: i === here ? window.earlySocket : undefined })
    window.earlySocket = undefined
    modules = createModules(config.modules, { link, printer: printer.name, settings: { ...config.settings, ...printer.settings } })
    link.on('state', state)
    // The list from the last visit was wrong or missing. Draw again only if other modules are of use now.
    const usable = () => Object.keys(config.modules).filter(modules.usable).join()
    let was = usable()
    link.on('objects', () => { if (usable() !== was) { was = usable(); shown = null; actions() } route() })
    link.watch({ print_stats: ['filename'] }, ({ print_stats: p }) => put($('sub'), p?.filename?.replace(/\.gcode$/i, '') ?? ''))
    put($('title'), printer.name)
    put($('sub'), '')
    // The panels are drawn right after this.
    link.hold(new Promise((r) => queueMicrotask(() => r(modules.settled()))))
    link.start()
    state()
    actions()
    loadLayout()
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

function clear() { ends.forEach((end) => end()); ends = [] }

// ---- The page: the grid, one panel with tabs on a phone, or a page of a module

function draw() {
    menu()
    const view = $('view'), k = kind(), now = page + k
    if (now === shown) return
    shown = now
    clear()
    view.className = page ? 'page' : k === 'phone' ? 'phone' : 'grid'
    if (page) {
        const p = modules.pages().find((q) => q.key === page)
        view.replaceChildren()
        if (p) ends.push(modules.mount(view, 'pages', p.id, p.part))
        else if (link.objects.length) view.append(h('p.empty', 'This printer has no such page.'))
        return
    }
    const l = layout(k)
    if (k !== 'phone') return view.replaceChildren(...l.map((o) => show(o.id, { gridArea: `${o.y} / ${o.x} / span ${o.h} / span ${o.w}` })))
    // The first panel stays, the others share the place under it.
    const [first, ...rest] = l
    view.classList.toggle('one', !rest.length)
    if (!first) return view.replaceChildren()
    if (!rest.includes(tab)) tab = rest[0]
    if (!rest.length) return view.replaceChildren(show(first))
    let end
    const bar = tabs('Panels', rest.map((id) => ({ id, name: modules.panel(id).short ?? modules.panel(id).name })), (id) => {
        tab = id
        end()
        ends.splice(ends.indexOf(end), 1)
        view.lastChild.replaceWith(show(id))
        end = ends.at(-1)
    }, tab)
    bar.id = 'tabs'
    view.replaceChildren(show(first), bar, show(tab))
    end = ends.at(-1)
}
function show(name, style = {}) {
    const p = modules.panel(name), box = h('section.panel', { ariaLabel: p.name, data: { panel: name } })
    Object.assign(box.style, style)
    ends.push(modules.mount(box, 'panels', p.id, p.part))
    return box
}

const entry = (href, i, name, short, current) => h('a', { href, ariaCurrent: current }, icon(i), h('span.full', name), h('span.short', short ?? name))
function menu() {
    $('printers').replaceChildren(...printers.map((p, i) => entry(`#/${encodeURIComponent(p.name)}`, 'box', p.name, p.short, i === at ? 'true' : null)))
    const base = '#/' + encodeURIComponent(printer.name)
    $('pages').replaceChildren(entry(base, 'nozzle', 'Print', null, page ? null : 'page'),
        ...modules.pages().map((p) => entry(`${base}/${p.key}`, p.icon, p.name, p.short, page === p.key ? 'page' : null)))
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
    if (s !== 'ready') closeDialogs()
    // Klipper ends its messages with what to type. There are buttons for that.
    const why = link.message.replace(/\s*Once the underlying issue is corrected[\s\S]*$/, '').trim()
    const fill = (title, text, ...buttons) => { halt.hidden = !title; put($('state'), title); put($('why'), text); $('again').replaceChildren(...buttons) }
    halt.toggleAttribute('data-bad', s === 'shutdown' || s === 'error')
    const restart = button('Restart', () => link.call('printer.firmware_restart'), { icon: 'past', kind: 'primary', name: 'Restart Klipper and the boards' })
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
