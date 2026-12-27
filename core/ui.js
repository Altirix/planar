// What every module draws with: elements, icons, buttons, fields, dialogs and messages. Modules get it as `planar.ui`.

const NS = 'http://www.w3.org/2000/svg'
export const ICONS = {
    again: 'M16 10a6 6 0 1 1-1.8-4.300M16.500 2.500V6H13',
    air: 'M2 7h10a2.500 2.500 0 1 0-2.500-2.500M2 11h13a2.500 2.500 0 1 1-2.500 2.500M2 15h6',
    add: 'M10 4v12M4 10h12',
    bed: 'M2 15h16M4 11c1.500-1.500 1.500-3 0-4.500M10 11c1.500-1.500 1.500-3 0-4.500M16 11c1.500-1.500 1.500-3 0-4.500',
    bin: 'M3 5h14M8 5V3h4v2M5 5l1 12h8l1-12M8.500 8v6M11.500 8v6',
    box: 'M3 3h14v14H3zM3 7h14',
    cam: 'M2 6h4l1.500-2h5L14 6h4v10H2zM10 8a2.800 2.800 0 1 0 0 5.600A2.800 2.800 0 0 0 10 8z',
    chip: 'M5 5h10v10H5zM8 2v3M12 2v3M8 15v3M12 15v3M2 8h3M2 12h3M15 8h3M15 12h3',
    clock: 'M10 2.500a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15zM10 6v4l3 2',
    copy: 'M7 7h10v10H7zM4 13H3V3h10v1',
    dots: 'M4 10h.1M10 10h.1M16 10h.1',
    edit: 'M4 16l1-4 8.500-8.500 3 3L8 15zM12 5l3 3',
    fan: 'M10 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM10 8c-2-3 0-6 3-5 1 2-1 4-3 5M12 10c3-2 6 0 5 3-2 1-4-1-5-3M10 12c2 3 0 6-3 5-1-2 1-4 3-5M8 10c-3 2-6 0-5-3 2-1 4 1 5 3',
    flow: 'M10 2c3 4 5 6 5 9a5 5 0 0 1-10 0c0-3 2-5 5-9z',
    folder: 'M2 5h6l2 2h8v9H2z',
    git: 'M6 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6 13a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM14 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6 7v6M14 9c0 3-8 1-8 4',
    heat: 'M10 2c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z',
    height: 'M4 17h12M10 3v10M6.500 9.500L10 13l3.500-3.500',
    home: 'M3 9.500L10 3l7 6.500M5 8.500V17h10V8.500',
    lanes: 'M4 3v5M8 3v5M12 3v5M16 3v5M4 8c0 4 6 2 6 6M8 8c0 3 2 3 2 6M12 8c0 3-2 3-2 6M16 8c0 4-6 2-6 6v3',
    layers: 'M10 3l8 4-8 4-8-4zM2 11l8 4 8-4M2 14.500l8 4 8-4',
    light: 'M7 14a5.500 5.500 0 1 1 6 0v2H7zM8 18.500h4',
    load: 'M10 2v10M6 8l4 4 4-4M4 17h12',
    macro: 'M3 4h14v12H3zM8 8l4 2-4 2z',
    mesh: 'M3 3h14v14H3zM3 10h14M10 3v14',
    move: 'M10 2v16M2 10h16M7.500 4.500L10 2l2.500 2.500M7.500 15.500L10 18l2.500-2.500M4.500 7.500L2 10l2.500 2.500M15.500 7.500L18 10l-2.500 2.500',
    nozzle: 'M5 3h10v7l-3.500 3.500V17h-3v-3.500L5 10z',
    ok: 'M4 10l4 4 8-9',
    past: 'M4 6a7.500 7.500 0 1 1-1.500 4M4 2.500V6h3.500M10 6v4l3 2',
    pause: 'M7 4v12M13 4v12',
    play: 'M6 4l10 6-10 6z',
    power: 'M6 5a7 7 0 1 0 8 0M10 2.500V10',
    save: 'M3 3h11l3 3v11H3zM6 3v5h7V3M6 17v-5h8v5',
    search: 'M8.500 3a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11zM12.500 12.500L17 17',
    speed: 'M3 15a7.500 7.500 0 1 1 14 0M10 12l4-5',
    spool: 'M10 2.500a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15zM10 7.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
    stop: 'M7 2.500h6L17.500 7v6L13 17.500H7L2.500 13V7zM10 6v5M10 13.800v.2',
    term: 'M2 4h16v12H2zM5 8l2.500 2L5 12M10 13h4',
    up: 'M10 16V4M5 9l5-5 5 5',
    warn: 'M10 3l8 14H2zM10 8v4M10 14.500v.2',
    wave: 'M2 10h2l2-6 3 13 3-10 2 5 1-2h3',
    x: 'M5 5l10 10M15 5L5 15',
}

// svg('path', { d }) and h('button.btn', { type: 'button' }, 'Text', other elements). Text is always text, never HTML.
export function svg(tag, attrs = {}, ...kids) {
    const e = document.createElementNS(NS, tag)
    for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) e.setAttribute(k, v)
    e.append(...kids.flat().filter((k) => k != null && k !== false))
    return e
}
export function h(name, ...kids) {
    const [tag, ...classes] = name.split('.'), e = document.createElement(tag || 'div')
    if (classes.length) e.className = classes.join(' ')
    if (kids[0]?.constructor === Object) for (const [k, v] of Object.entries(kids.shift())) {
        if (v == null) continue
        if (k === 'style') e.style.cssText = v
        else if (k === 'data') Object.assign(e.dataset, v)
        else if (k in e) e[k] = v
        else e.setAttribute(k, v)
    }
    e.append(...kids.flat(2).filter((k) => k != null && k !== false && k !== ''))
    return e
}
// A name from the list, or the path of a module's own icon, drawn for 20 by 20.
export const icon = (name) => svg('svg', { class: 'ic', viewBox: '0 0 20 20', 'aria-hidden': 'true' }, svg('path', { d: ICONS[name] ?? (/^M/.test(name) ? name : ICONS.box) }))
// Writes only what changed. Most values are the same as a moment ago.
export const put = (e, text) => { text = String(text); if (e.textContent !== text) e.textContent = text }

// ---- Words and numbers

export const quote = (v) => (/^[\w.+-]+$/.test(v) ? v : `"${String(v).replaceAll('"', '\\"')}"`)
export function title(name) {
    const own = name.includes(' ') ? name.slice(name.indexOf(' ') + 1) : name
    const known = { heater_bed: 'Bed', extruder: 'Nozzle', fan: 'Part fan' }[own]
    const words = own.replace(/_/g, ' ').trim()
    if (known) return known
    return short(/^[A-Z0-9 ]+$/.test(words) && words.length > 4 ? words[0] + words.slice(1).toLowerCase() : words[0].toUpperCase() + words.slice(1))
}
const short = (t) => t.replace(/\b(pid|led|mcu|usb|psu|rgb|xyz?|z)\b/gi, (w) => w.toUpperCase())
export function duration(s) {
    if (s == null || !isFinite(s)) return '–'
    const m = Math.round(s / 60), hours = Math.floor(m / 60)
    if (hours >= 48) return `${Math.floor(hours / 24)} d ${hours % 24} h`
    return hours ? `${hours} h ${String(m % 60).padStart(2, '0')}` : `${m} min`
}
export const clock = (date = Date.now(), seconds) => new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...(seconds && { second: '2-digit' }) })

export const day = (s) => { const d = new Date(s * 1000), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5); return days === 0 ? 'today' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(days > 300 && { year: '2-digit' }) }) }
export const bytes = (n) => { const i = Math.min(4, Math.floor(Math.log10(Math.max(1, n)) / 3)); return `${(n / 1000 ** i).toFixed(i > 1 && n / 1000 ** i < 10 ? 1 : 0)} ${['B', 'kB', 'MB', 'GB', 'TB'][i]}` }
// The name of a print file. Too long, it loses its middle: the end often has the version.
export function filename(path) {
    const n = path.replace(/^.*\//, '').replace(/\.gcode$/i, ''), at = n.length > 16 ? n.length - 7 : n.length
    return h('b.fname', { title: path }, h('span.ell', n.slice(0, at)), h('span', n.slice(at)))
}
export const color = (v) => { const hex = /^#?([0-9a-f]{6})/i.exec(v ?? ''); return hex ? '#' + hex[1] : null }
// What a print file needs, from its metadata: [{ tool, type, color, grams }].
export function filaments(meta) {
    // OrcaSlicer's list is JSON, that of others is split by semicolons.
    const v = meta?.filament_type ?? ''
    let types
    try { types = [JSON.parse(v)].flat() } catch { types = String(v).split(';') }
    types = types.map((t) => String(t).trim())
    const grams = meta?.filament_weights ?? [], colors = meta?.filament_colors ?? [], n = Math.max(types[0] ? types.length : 0, colors.length, grams.length)
    const known = grams.length === n && n > 1
    return Array.from({ length: n }, (_, tool) => ({ tool, type: types[tool] ?? (types.length === 1 ? types[0] : ''), color: color(colors[tool]), grams: known || n === 1 ? grams[tool] ?? null : null }))
        .filter((f) => (meta.referenced_tools?.length ? meta.referenced_tools.includes(f.tool) : !known || f.grams > 0))
}

// ---- Messages

export function toast(text, kind = '') {
    const box = document.getElementById('toasts'), t = h('p.toast' + (kind ? '.' + kind : ''), { role: kind === 'bad' ? 'alert' : 'status' }, kind === 'bad' && icon('warn'), h('span', text))
    t.onclick = () => t.remove()
    box.append(t)
    while (box.children.length > 3) box.firstChild.remove()
    setTimeout(() => t.remove(), kind === 'bad' ? 10000 : 3500)
}
export const fail = (e) => { console.warn(e); toast(e?.message ?? String(e), 'bad') }

// ---- Buttons and fields

/** @typedef {{ icon?: string, kind?: string, name?: string, small?: boolean }} ButtonOptions */

// Waits for what it started, so a slow answer is not asked for twice, and an error is always shown.
/** @param {any} label @param {(event: any) => any} fn @param {ButtonOptions} [options] */
export function button(label, fn, { icon: i, kind = '', name, small } = {}) {
    const b = h('button.btn' + (kind ? '.' + kind : '') + (label ? '' : '.sq') + (small ? '.small' : ''), { type: 'button' }, i && icon(i), label)
    if (name) b.ariaLabel = b.title = name
    const locks = new Map()
    let busy = false
    const set = () => { const why = [...locks.values()][0]; b.disabled = busy || why != null; if (why || !busy) b.title = why || name || '' }
    // Off for a reason, which is its tooltip. Each caller has its own `key`, and null takes the reason back.
    b.lock = (why, key = 'own') => { if ((locks.get(key) ?? null) === why) return; why == null ? locks.delete(key) : locks.set(key, why); set() }
    b.onclick = async (event) => {
        let wait
        try { wait = fn(event) } catch (e) { return fail(e) }
        if (!wait?.then) return
        busy = true
        const slow = setTimeout(() => { set(); b.ariaBusy = 'true' }, 150)
        try { await wait } catch (e) { fail(e) }
        clearTimeout(slow)
        busy = false
        b.ariaBusy = null
        set()
    }
    return b
}

// A number that is sent when it is entered. `set` shows the printer's value, but not under someone's fingers.
/** @param {string} name @param {(v: number) => any} send @param {{ min?: number, max?: number, step?: number | 'any', unit?: string }} [options] */
export function number(name, send, { min, max, step = 'any', unit } = {}) {
    const e = h('input.field.num', { type: 'number', ariaLabel: name, inputMode: 'decimal', step, title: name + (unit ? `, ${unit}` : '') })
    if (min != null) e.min = min
    if (max != null) e.max = max
    let shown = ''
    e.onfocus = () => e.select()
    e.onblur = () => { e.value = shown }
    e.onkeydown = (k) => {
        if (k.key === 'Escape') { e.value = shown; e.blur() }
        if (k.key === 'Enter') e.blur()
    }
    // Comes before blur, also from the "Done" key of a phone, which is no Enter.
    e.onchange = () => {
        if (e.value === '' || e.value === shown) return
        if (!e.checkValidity()) return toast(`${name}: ${e.validationMessage}`, 'bad')
        shown = e.value
        Promise.resolve().then(() => send(+shown)).catch(fail)
    }
    e.set = (v) => { shown = v == null ? '' : String(v); if (document.activeElement !== e && e.value !== shown) e.value = shown }
    return e
}

// 0 to 1. It sends when let go, or when it rests for a moment.
/** @param {string} name @param {(v: number) => any} send @param {{ icon?: string, step?: number }} [options] */
export function slider(name, send, { icon: i, step = 0.01 } = {}) {
    const input = h('input', { type: 'range', min: 0, max: 1, step, ariaLabel: name }), out = h('output')
    let held = 0, timer
    const show = (v) => { input.style.setProperty('--v', v * 100 + '%'); put(out, Math.round(v * 100) + '%') }
    const go = () => { clearTimeout(timer); held = Date.now() + 1500; Promise.resolve().then(() => send(+input.value)).catch(fail) }
    input.oninput = () => { held = Infinity; show(+input.value); clearTimeout(timer); timer = setTimeout(go, 400) }
    input.onchange = go
    const e = h('label.slide', { title: name }, i ? icon(i) : null, h('span.ell', name), input, out)
    e.set = (v) => { if (Date.now() > held) { input.value = v; show(v) } }
    e.input = input
    show(0)
    return e
}

// ---- Dialogs. Not the browser's own kind: that one covers Stop, and Stop is never covered.

const open = []
/** @param {string} name @param {any} body @param {any[]} [actions] @param {{ icon?: string, width?: number, stay?: boolean, onClose?: () => void }} [options] */
export function dialog(name, body, actions = [], { icon: i, width, stay, onClose } = {}) {
    const end = new AbortController(), from = /** @type {HTMLElement} */ (document.activeElement)
    const x = button('', () => d.close(), { icon: 'x', name: 'Close' })
    const box = h('.dlg', { role: 'dialog', ariaModal: 'true', ariaLabel: name, tabIndex: -1, style: width ? `--w:${width}px` : null },
        h('header', i && icon(i), h('h2', name), !stay && x), h('.bd', body), actions.length > 0 && h('footer', actions))
    const veil = h('.veil', box)
    const d = {
        el: box, signal: end.signal,
        close() {
            if (end.signal.aborted) return
            end.abort()
            veil.remove()
            open.splice(open.indexOf(d), 1)
            behind()
            if (from?.isConnected) from.focus()
            onClose?.()
        },
    }
    veil.onpointerdown = (e) => { if (e.target === veil && !stay) d.close() }
    veil.onkeydown = (e) => { if (e.key === 'Escape' && !stay) { e.stopPropagation(); d.close() } }
    document.getElementById('dialogs').append(veil)
    open.push(d)
    behind()
    ;(box.querySelector('[autofocus]') ?? box).focus()
    return d
}
export const closeDialogs = () => { for (const d of [...open]) d.close() }
// What is behind a dialog can't be reached, but Stop can.
function behind() {
    for (const id of ['printers', 'pages', 'top', 'actions', 'edit', 'editbar', 'view']) { const e = document.getElementById(id); if (e) e.inert = open.length > 0 }
    const all = document.getElementById('dialogs').children
    ;[...all].forEach((/** @type {HTMLElement} */ e, i) => { e.inert = i < all.length - 1 })
}

// A question. Resolves with the fields' values, or null.
/** @param {string} name @param {{ text?: string, ok?: string, icon?: string, danger?: boolean, fields?: any[] }} [options] @returns {Promise<any>} */
export function ask(name, { text, ok = 'OK', icon: i, danger, fields = [] } = {}) {
    return new Promise((resolve) => {
        const inputs = fields.map((f) => h('label.fld', h('span', f.label ?? f.name), f.input ?? h('input.field', { name: f.name, type: f.type ?? 'text', placeholder: f.placeholder ?? '', value: f.value ?? '', required: f.required ?? false, step: 'any', autocomplete: 'off' })))
        const form = h('form', { onsubmit: (e) => { e.preventDefault(); done() } }, text && h('p', text), inputs.length > 0 && h('.flds', inputs))
        let answer = null
        const done = () => {
            if (!form.reportValidity()) return
            answer = Object.fromEntries(fields.map((f, k) => [f.name, (f.input ?? inputs[k].lastChild).value]))
            d.close()
        }
        const yes = button(ok, done, { icon: i, kind: danger ? 'bad' : 'primary' })
        const d = dialog(name, [form], [yes, button('Back', () => d.close())], { width: 460, onClose: () => resolve(answer) })
        ;(inputs[0]?.lastChild ?? (danger ? d.el.querySelector('footer .btn:last-child') : yes)).focus()
    })
}

// ---- Tabs

export function tabs(name, list, pick, on) {
    const e = h('.tabs', { role: 'group', ariaLabel: name })
    e.set = (v) => { for (const b of e.children) b.ariaPressed = String(b.dataset.v === v) }
    e.replaceChildren(...list.map((t) => {
        const o = typeof t === 'string' ? { id: t, name: t } : t
        return h('button', { type: 'button', data: { v: o.id }, onclick: () => { e.set(o.id); pick(o.id) } }, o.icon && icon(o.icon), o.name)
    }))
    e.set(on)
    return e
}
