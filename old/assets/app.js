// The frame around every page: which printer, its state, the pages, and what Klipper asks for.
import { P, S, ask, busy, button, call, config, fail, h, on, put, start, watch } from './core.js'
import * as dashboard from './dashboard.js'

const $ = (id) => document.getElementById(id)

// Only the dashboard is loaded with the page. The others come when they are opened.
const pages = {
    '': ['Dashboard', () => dashboard],
    files: ['Files', () => import('./files.js')],
    viewer: ['G-code', () => import('./viewer.js')],
    mesh: ['Bed mesh', () => import('./mesh.js')],
    history: ['History', () => import('./history.js')],
    console: ['Console', () => import('./console.js')],
    machine: ['Machine', () => import('./machine.js')],
}
if (config.printers?.length > 1) pages.printers = ['Printers', () => import('./fleet.js')]

let scope = new AbortController()

async function route() {
    const [path, ...rest] = location.hash.replace(/^#\/?/, '').split('/')
    const name = path in pages ? path : ''
    scope.abort()
    const mine = scope = new AbortController()
    for (const a of $('nav').children) a.ariaCurrent = a.dataset.page === name ? 'page' : null
    $('nav').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    const root = h('.page.page-' + (name || 'dashboard'))
    try {
        const page = await pages[name][1]()
        if (mine !== scope) return
        $('view').replaceChildren(root)
        page.show(root, mine, decodeURIComponent(rest.join('/')))
        scrollTo(0, 0)
    } catch (e) {
        root.replaceChildren(h('p.empty', 'This page did not load. ', e.message))
        $('view').replaceChildren(root)
        console.error(e)
    }
}

$('nav').append(...Object.entries(pages).map(([name, [label]]) => {
    const a = h('a', { href: '#/' + name }, label)
    a.dataset.page = name
    return a
}))

// ---- State line and tab title

function headline() {
    const job = P.print_stats ?? {}
    const percent = busy() ? Math.floor(100 * dashboard.progress()) + '%' : ''
    let text = { printing: 'Printing ' + percent, paused: 'Paused at ' + percent, error: 'Print failed', complete: 'Print finished', cancelled: 'Print cancelled' }[job.state] ?? 'Ready'
    if (S.klippy !== 'ready') text = { startup: 'Klipper is starting', shutdown: 'Klipper has shut down', error: 'Klipper has an error', disconnected: 'Klipper is not running' }[S.klippy] ?? S.klippy
    if (!S.connected) text = 'Connecting'
    put($('headline'), text)
    $('headline').dataset.state = !S.connected ? 'wait' : S.klippy !== 'ready' ? 'bad' : job.state ?? ''
    const name = here?.name ?? S.hostname
    const tab = busy() ? `${percent} ${name}` : name
    if (document.title !== tab) document.title = tab
}

// ---- The printers. Every host serves the same page, so another printer is a link.

const here = config.printers?.find((p) => new URL(p.url, location).host === location.host)

function drawPrinters() {
    const list = config.printers?.length ? config.printers : [{ name: S.hostname, url: '/' }]
    $('printers').replaceChildren(...list.map((p) => {
        const current = p === here || list.length === 1
        const a = h('a.printer', { href: p.url, ariaCurrent: current ? 'true' : null }, h('i'), h('span', p.name), h('small'))
        a.dataset.url = p.url
        // Stay on the same page of the other printer.
        a.onclick = () => (a.href = p.url.replace(/\/$/, '') + '/' + (/^#\/(viewer|files|machine)\//.test(location.hash) ? location.hash.replace(/^(#\/\w+).*/, '$1') : location.hash))
        return a
    }))
    $('printers').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

// ---- What needs an answer

function banners() {
    const list = []
    const restart = [
        button('Restart Klipper', () => call('printer.restart')),
        button('Restart firmware', () => call('printer.firmware_restart'), { kind: 'primary' }),
    ]
    if (S.connected && S.klippy !== 'ready') list.push(h('.banner.bad',
        h('pre', S.message || (S.klippy === 'disconnected' ? 'Moonraker answers, but Klipper does not. Is the klipper service running?' : 'Klipper is starting.')),
        S.klippy !== 'startup' && h('.row', ...restart, h('a.button', { href: '#/machine/klippy.log' }, 'Klipper log'))))
    if (P.configfile?.save_config_pending && S.klippy === 'ready') list.push(h('.banner',
        h('p', 'Klipper has calibration values that are not saved yet.'),
        h('.row', button('Show values', async () => (await import('./calibration.js')).show(), { kind: 'primary' }))))
    $('banners').replaceChildren(...list)
}

$('stop').onclick = async () => {
    if (!S.connected) return fail('Not connected. Use the power switch.')
    if (await ask('Stop the printer now?', { text: 'Heaters and motors switch off at once. A running print is lost.', ok: 'Emergency stop', danger: true }))
        call('printer.emergency_stop').catch(fail)
}

on('klippy', () => { headline(); banners(); $('stop').disabled = !S.connected })
on('printer', () => {
    if (!here) drawPrinters()
    watch(['print_stats', 'virtual_sdcard', 'display_status'], headline, printerScope())
    watch(['configfile'], banners, printerScope(false))
    // Klipper asks for these by itself, so they open on every page.
    watch(['manual_probe', 'bed_screws'], async () => {
        if (P.manual_probe?.is_active || P.bed_screws?.is_active) (await import('./helpers.js')).update()
    }, printerScope(false))
    // Klipper keeps the last result. Only a new one is worth a dialog.
    let old = true
    watch(['screws_tilt_adjust'], async () => {
        if (!old && Object.keys(P.screws_tilt_adjust?.results ?? {}).length) (await import('./helpers.js')).screws()
        old = false
    }, printerScope(false))
    route()
})
// Klipper restarted: the old watches would run twice.
let watches = new AbortController()
function printerScope(fresh = true) {
    if (fresh) { watches.abort(); watches = new AbortController() }
    return watches
}
on('console', async ({ text, type }) => {
    if (type === 'response' && text.startsWith('// action:prompt_')) (await import('./helpers.js')).prompt(text.slice(17))
})

drawPrinters()
headline()
route()
addEventListener('hashchange', route)
start()
if (config.printers?.length > 1) on('printer', function once() {
    // The others wait until this printer is drawn.
    if (once.done) return
    once.done = true
    setTimeout(async () => { (await import('./fleet.js')).chips() }, 300)
})
