// The first screen: job, camera, temperatures and macros. The panels to move and tune come right after it, controls.js.
import { P, S, ask, busy, button, call, clock, config, duration, emit, fail, gcode, h, hasMacro, metres, on, panel, put, quote, save, saved, setting, thumbnail, title, watch } from './core.js'

export function show(root, scope) {
    const [left, middle, right] = [h('.col'), h('.col'), h('.col')]
    root.append(left, middle, right)
    left.append(jobPanel(scope))
    const camera = h('div')
    left.append(camera)
    cameras(camera, scope)
    if (S.klippy !== 'ready' || !P.toolhead) return
    middle.append(temperaturePanel(scope), macroPanel(scope))
    requestAnimationFrame(() => setTimeout(async () => {
        const { controls } = await import('./controls.js')
        if (!scope.signal.aborted) controls(right, middle, scope)
    }))
}

// ---- The job

let meta = {} // of the file in print_stats
let metaFor = ''

export function progress() {
    const card = P.virtual_sdcard ?? {}
    const { gcode_start_byte: a, gcode_end_byte: b } = meta
    // The thumbnails in the header are part of the file, but not of the print.
    if (a != null && b > a && metaFor === P.print_stats?.filename) return Math.min(1, Math.max(0, (card.file_position - a) / (b - a)))
    return card.progress ?? 0
}

// Between the slicer's guess and the pace so far, as neither is good alone.
function remaining() {
    const p = progress()
    const spent = P.print_stats?.print_duration ?? 0
    const guesses = []
    if (p > 0.02) guesses.push(spent / p - spent)
    if (meta.estimated_time) guesses.push(meta.estimated_time * (1 - p))
    return guesses.length ? guesses.reduce((a, b) => a + b) / guesses.length : null
}

function layers() {
    const info = P.print_stats?.info ?? {}
    const total = info.total_layer ?? meta.layer_count ?? (meta.object_height && meta.layer_height ? Math.max(0, Math.round((meta.object_height - (meta.first_layer_height ?? meta.layer_height)) / meta.layer_height)) + 1 : null)
    const now = info.current_layer ?? (total && P.print_stats.print_duration > 0 ? Math.min(total, Math.max(0, Math.ceil(((P.gcode_move?.gcode_position?.[2] ?? 0) - (meta.first_layer_height ?? 0)) / meta.layer_height + 1))) : null)
    return total ? `${now ?? '–'} of ${total}` : '–'
}

const fact = (label) => {
    const value = h('dd', '–')
    return { row: h('div', h('dt', label), value), set: (v) => put(value, v) }
}

function jobPanel(scope) {
    const image = h('img.thumb', { alt: '', hidden: true })
    const name = h('p.file')
    const note = h('p.note', { hidden: true })
    const bar = h('progress', { max: 1, value: 0, ariaLabel: 'Progress' })
    const percent = h('strong')
    const f = Object.fromEntries(Object.entries({ left: 'Time left', eta: 'Done at', spent: 'Printing for', layer: 'Layer', speed: 'Speed', flow: 'Flow', filament: 'Filament', z: 'Height' }).map(([k, v]) => [k, fact(v)]))
    const job = h('.job', image, h('div', name, h('.progress', bar, percent), note))
    const facts = h('dl.facts', Object.values(f).map((x) => x.row))
    const actions = h('.row')
    const idle = h('.idle', { hidden: true })
    const box = panel('Print', {}, job, facts, actions, idle)
    if (!P.print_stats) return box

    const buttons = {
        pause: button('Pause', () => call('printer.print.pause')),
        resume: button('Resume', () => call('printer.print.resume'), { kind: 'primary' }),
        cancel: button('Cancel print', async () => (await ask('Cancel this print?', { text: P.print_stats.filename, ok: 'Cancel print', danger: true })) && call('printer.print.cancel'), { kind: 'danger' }),
        objects: button('Skip an object', async () => (await import('./objects.js')).show()),
        layer: button('Pause at layer', async () => {
            const v = await ask('Pause at a layer', { fields: [{ name: 'layer', label: 'Layer', type: 'number', required: true }], ok: 'Set' })
            if (v) await gcode(`SET_PAUSE_AT_LAYER ENABLE=1 LAYER=${+v.layer}`)
        }),
        again: button('Print again', () => call('printer.print.start', { filename: P.print_stats.filename }), { kind: 'primary' }),
        clear: button('Clear', () => gcode('SDCARD_RESET_FILE')),
    }
    actions.append(...Object.values(buttons))

    const loadMeta = async () => {
        const file = P.print_stats.filename
        if (metaFor === file && image.src) return
        metaFor = file
        meta = {}
        image.hidden = true
        if (!file) return
        meta = await call('server.files.metadata', { filename: file }).catch(() => ({}))
        const src = thumbnail(file, meta)
        if (src) Object.assign(image, { src, hidden: false })
        draw()
    }

    function draw() {
        const { state, filename, message, print_duration, filament_used } = P.print_stats
        const running = busy()
        if (filename !== metaFor || (filename && !image.src)) loadMeta().catch(fail)
        job.hidden = !filename
        put(name, filename.replace(/\.gcode$/i, ''))
        const text = message || P.display_status?.message || ''
        note.hidden = !text
        put(note, text)
        bar.value = running ? progress() : state === 'complete' ? 1 : 0
        bar.parentElement.hidden = !running
        put(percent, (100 * progress()).toFixed(1) + '%')
        facts.hidden = !filename
        for (const k of ['left', 'eta', 'layer', 'speed', 'flow', 'z']) f[k].row.hidden = !running
        put(f.spent.row.firstChild, running ? 'Printing for' : 'Printed for')
        f.spent.set(duration(print_duration))
        f.filament.set(metres(filament_used) + (running && meta.filament_total ? ` of ${metres(meta.filament_total)}` : ''))
        if (running) {
            const left = remaining()
            f.left.set(state === 'paused' ? 'Paused' : duration(left))
            f.eta.set(left == null || state === 'paused' ? '–' : clock(Date.now() + left * 1000))
            f.layer.set(layers())
            const m = P.motion_report ?? {}
            f.speed.set(Math.round(m.live_velocity ?? 0) + ' mm/s')
            const d = setting(P.toolhead?.extruder ?? 'extruder').filament_diameter ?? 1.75
            f.flow.set(Math.max(0, (m.live_extruder_velocity ?? 0) * Math.PI * d * d / 4).toFixed(1) + ' mm³/s')
            f.z.set((P.gcode_move?.gcode_position?.[2] ?? 0).toFixed(2) + ' mm')
        }
        buttons.pause.hidden = state !== 'printing'
        buttons.resume.hidden = state !== 'paused'
        buttons.cancel.hidden = !running
        buttons.objects.hidden = !running || !(P.exclude_object?.objects?.length > 1)
        buttons.layer.hidden = !running || !hasMacro('SET_PAUSE_AT_LAYER')
        buttons.again.hidden = buttons.clear.hidden = running || !filename
        idle.hidden = running
    }
    watch(['print_stats', 'virtual_sdcard', 'display_status', 'motion_report', 'gcode_move', 'exclude_object'], draw, scope)

    // The next thing to print. It can wait for the rest.
    const recent = async () => {
        if (busy()) return
        const [files, queue] = await Promise.all([
            call('server.files.list', { root: 'gcodes' }),
            S.components.includes('job_queue') ? call('server.job_queue.status') : { queued_jobs: [] },
        ])
        const latest = files.sort((a, b) => b.modified - a.modified).slice(0, 4)
        idle.replaceChildren(...[
            queue.queued_jobs.length > 0 && h('.line', h('span', `${queue.queued_jobs.length} in the queue, next is ${queue.queued_jobs[0].filename}`),
                button('Start queue', () => call('server.job_queue.start'))),
            h('h3', latest.length ? 'Newest files' : 'No files yet'),
            ...latest.map(({ path }) => h('.line', h('span.file', path.replace(/\.gcode$/i, '')),
                button('Print', async () => (await import('./files.js')).confirmPrint(path)))),
            h('a.more', { href: '#/files' }, latest.length ? 'All files' : 'Upload a file'),
        ].filter(Boolean))
    }
    setTimeout(() => !scope.signal.aborted && recent().catch(fail), 50)
    for (const e of ['notify_filelist_changed', 'notify_job_queue_changed', 'notify_history_changed']) on(e, () => recent().catch(fail), scope)
    return box
}

// ---- Cameras

let webcams = null

async function cameras(root, scope) {
    const draw = () => {
        const list = webcams.filter((c) => c.enabled)
        if (!list.length) return root.replaceChildren()
        let stop = () => {}
        const body = h('div')
        const pick = (name) => {
            stop()
            save('camera', name)
            const chosen = name === 'All' ? list : [list.find((c) => c.name === name) ?? list[0]]
            const views = chosen.map(camera)
            stop = () => views.forEach((v) => v.stop())
            body.replaceChildren(...views.map((v) => v.element))
            tabs.forEach((t) => (t.ariaPressed = String(t.textContent === (chosen.length > 1 ? 'All' : chosen[0].name))))
        }
        const tabs = list.length > 1 ? [...list.map((c) => c.name), 'All'].map((n) => h('button', { onclick: () => pick(n) }, n)) : []
        const box = panel('Camera', {}, tabs.length > 0 && h('.choice', tabs), body)
        root.replaceChildren(box)
        // A folded or hidden camera must not keep streaming.
        const check = () => (box.open && !document.hidden ? pick(saved('camera', list[0].name)) : stop())
        box.addEventListener('toggle', check)
        document.addEventListener('visibilitychange', check, { signal: scope.signal })
        scope.signal.addEventListener('abort', () => stop())
        check()
    }
    if (webcams) return draw()
    const load = async () => {
        if (!S.connected || scope.signal.aborted) return
        webcams = (await call('server.webcams.list')).webcams
        if (!scope.signal.aborted) draw()
    }
    if (S.connected) load().catch(fail)
    else on('connected', () => load().catch(fail), scope)
}

export function camera(c) {
    const turn = `transform:${[c.rotation && `rotate(${c.rotation}deg)`, c.flip_horizontal && 'scaleX(-1)', c.flip_vertical && 'scaleY(-1)'].filter(Boolean).join(' ') || 'none'};aspect-ratio:${(c.aspect_ratio ?? '16:9').replace(':', '/')}`
    const absolute = (u) => new URL(u, c.base ?? location.href).href
    const stream = absolute(c.stream_url)
    if (c.service === 'mjpegstreamer-adaptive') return adaptive(c, absolute(c.snapshot_url), turn)
    if (['mjpegstreamer', 'uv4l-mjpeg'].includes(c.service)) {
        const img = h('img.camera', { src: stream, alt: 'Camera ' + c.name, style: turn })
        // Removing the element does not end the download, changing the address does.
        return { element: img, stop: () => (img.src = 'data:,') }
    }
    if (['ipstream', 'hlsstream'].includes(c.service)) {
        const video = h('video.camera', { src: stream, autoplay: true, muted: true, playsInline: true, style: turn })
        return { element: video, stop: () => video.removeAttribute('src') }
    }
    if (c.service === 'iframe') {
        const frame = h('iframe.camera', { src: stream, title: 'Camera ' + c.name, style: turn })
        return { element: frame, stop: () => (frame.src = 'about:blank') }
    }
    return { element: h('p.empty', `This page can't show "${c.service}" cameras. `, h('a', { href: stream }, 'Open the stream')), stop() {} }
}

// One picture after the other, as fast as they arrive and no faster than asked. A slow phone never falls behind.
function adaptive(c, url, style) {
    const img = h('img.camera', { alt: 'Camera ' + c.name, style })
    let running = true
    let timer
    const next = () => {
        if (!running) return
        const began = performance.now()
        const again = (wait) => (timer = setTimeout(next, wait))
        img.onload = () => again(Math.max(0, 1000 / (c.target_fps || 15) - (performance.now() - began)))
        img.onerror = () => again(3000)
        img.src = url + (url.includes('?') ? '&' : '?') + 't=' + Date.now()
    }
    next()
    return { element: img, stop: () => { running = false; clearTimeout(timer) } }
}

// ---- Temperatures

const rank = (o) => (/^extruder/.test(o) ? 0 : o === 'heater_bed' ? 1 : /^heater_generic/.test(o) ? 2 : /chamber/i.test(o) ? 3 : 4)

function thermometers() {
    const { available_heaters: heaters = [], available_sensors: sensors = [] } = P.heaters ?? {}
    // Without the heaters object: whatever reports a temperature. A sensor's own chip object is a second name for it.
    const all = heaters.length ? [...new Set([...heaters, ...sensors])] : S.objects.filter((o) => /^(extruder\d*|heater_bed|heater_generic .+|temperature_(sensor|fan) .+)$/.test(o))
    return all.filter((o) => P[o] && !title(o).startsWith('_') && !/ _/.test(o)).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, undefined, { numeric: true }))
}

export async function setTarget(o, value) {
    if (/^temperature_fan/.test(o)) return gcode(`SET_TEMPERATURE_FAN_TARGET TEMPERATURE_FAN=${quote(o.split(' ')[1])} TARGET=${value}`)
    return gcode(`SET_HEATER_TEMPERATURE HEATER=${quote(o.replace(/^heater_generic /, ''))} TARGET=${value}`)
}

function temperaturePanel(scope) {
    const list = thermometers()
    // Eight colors can be told apart. What comes after them is off, and gray when switched on.
    const hidden = new Set(saved('chart.hidden', list.slice(8).concat(list.filter((o) => rank(o) === 4))))
    const rows = list.map((o, i) => {
        const now = h('td.num')
        const power = h('td.num.dim')
        const heats = P[o].target != null
        const input = heats && h('input', { type: 'number', min: 0, inputMode: 'numeric', ariaLabel: title(o) + ' target', onkeydown: (e) => e.key === 'Enter' && input.blur() })
        if (input) input.onchange = () => setTarget(o, Math.max(0, +input.value)).catch(fail)
        const color = i < 8 ? `var(--series-${i + 1})` : 'var(--ink-3)'
        const key = h('button.key', { type: 'button', style: `--c:${color}`, ariaPressed: String(!hidden.has(o)), title: 'Show in the chart' }, h('i'), title(o))
        key.onclick = () => {
            hidden.has(o) ? hidden.delete(o) : hidden.add(o)
            key.ariaPressed = String(!hidden.has(o))
            save('chart.hidden', [...hidden])
            chart.draw()
        }
        return { o, now, power, input, color, row: h('tr', h('td', key), power, now, h('td.num', input || '')) }
    })
    const chart = temperatureChart(rows, hidden, scope)
    const presets = config.presets ?? []
    const box = panel('Temperatures', {},
        h('table.temps', h('thead', h('tr', h('th', 'Name'), h('th.num', 'Power'), h('th.num', 'Now'), h('th.num', 'Target'))), h('tbody', rows.map((r) => r.row))),
        chart.element,
        h('.row',
            presets.map((p) => button(p.name, () => Promise.all(Object.entries(p.temperatures).map(([o, t]) =>
                // "extruder" in a preset is the tool in use.
                setTarget(o === 'extruder' ? P.toolhead.extruder : o, t))))),
            button('Cool down', async () => {
                if (busy() && !(await ask('Switch the heaters off during a print?', { ok: 'Switch off', danger: true }))) return
                await gcode('TURN_OFF_HEATERS')
            })))
    watch(list, () => {
        for (const { o, now, power, input } of rows) {
            const v = P[o]
            put(now, v.temperature == null ? '–' : v.temperature.toFixed(1) + '°')
            put(power, v.power > 0 ? Math.round(v.power * 100) + '%' : v.speed > 0 ? Math.round(v.speed * 100) + '%' : '')
            if (input && document.activeElement !== input) input.value = Math.round(v.target)
        }
    }, scope)
    return box
}

const keep = 1200 // seconds
const samples = {}
let sampler

function temperatureChart(rows, hidden, scope) {
    const canvas = h('canvas.chart', { role: 'img', ariaLabel: 'Temperatures of the last 20 minutes' })
    const tip = h('.tip', { hidden: true })
    const element = h('.chart-box', canvas, tip)
    let pointer = null

    function draw() {
        const w = canvas.clientWidth
        const height = canvas.clientHeight
        if (!w || document.hidden) return
        const scale = devicePixelRatio || 1
        if (canvas.width !== Math.round(w * scale)) Object.assign(canvas, { width: Math.round(w * scale), height: Math.round(height * scale) })
        const c = canvas.getContext('2d')
        c.setTransform(scale, 0, 0, scale, 0, 0)
        c.clearRect(0, 0, w, height)
        const css = getComputedStyle(canvas)
        const color = (v) => css.getPropertyValue(v.slice(4, -1))
        const shown = rows.filter((r) => !hidden.has(r.o) && samples[r.o])
        let top = 50
        for (const { o } of shown) for (let i = 0; i < samples[o].t.length; i++) top = Math.max(top, samples[o].t[i], samples[o].goal[i] || 0)
        const step = top > 200 ? 100 : top > 100 ? 50 : 25
        top = Math.ceil((top * 1.05) / step) * step
        const [x0, y1] = [34, height - 18]
        const x = (i) => x0 + ((w - x0) * i) / (keep - 1)
        const y = (t) => y1 - ((y1 - 6) * t) / top
        c.font = '11px system-ui, sans-serif'
        c.lineWidth = 1
        c.strokeStyle = color('var(--line)')
        c.fillStyle = color('var(--ink-2)')
        c.textAlign = 'right'
        for (let t = 0; t <= top; t += step) {
            c.beginPath(); c.moveTo(x0, Math.round(y(t)) + 0.5); c.lineTo(w, Math.round(y(t)) + 0.5); c.stroke()
            c.fillText(t + '°', x0 - 6, y(t) + 4)
        }
        c.textAlign = 'center'
        for (const m of [15, 10, 5]) c.fillText(`${m} min ago`, x(keep - m * 60), height - 4)
        c.lineJoin = 'round'
        for (const { o, color: col } of shown) {
            const { t, goal } = samples[o]
            const every = Math.max(1, Math.floor(t.length / w))
            const line = (values, dash) => {
                c.setLineDash(dash)
                c.beginPath()
                let pen = false
                for (let i = 0; i < values.length; i += every) {
                    if (values[i] == null || (dash.length && !values[i])) { pen = false; continue }
                    const [px, py] = [x(keep - values.length + i), y(values[i])]
                    pen ? c.lineTo(px, py) : c.moveTo(px, py)
                    pen = true
                }
                c.stroke()
            }
            c.strokeStyle = color(col)
            c.lineWidth = 1
            c.globalAlpha = 0.6
            line(goal, [5, 4])
            c.globalAlpha = 1
            c.lineWidth = 2
            line(t, [])
        }
        c.setLineDash([])
        tip.hidden = pointer == null
        if (pointer == null) return
        const i = Math.max(0, Math.min(keep - 1, Math.round(((pointer - x0) / (w - x0)) * (keep - 1))))
        c.strokeStyle = color('var(--ink-2)')
        c.beginPath(); c.moveTo(x(i), 6); c.lineTo(x(i), y1); c.stroke()
        tip.replaceChildren(h('b', clock(Date.now() - (keep - 1 - i) * 1000)), ...shown.map(({ o, color: col }) => {
            const v = samples[o].t[samples[o].t.length - keep + i]
            return h('div', h('i', { style: `--c:${col}` }), title(o), h('span', v == null ? '–' : v.toFixed(1) + '°'))
        }))
        tip.style.left = Math.min(w - tip.offsetWidth, Math.max(0, x(i) + (x(i) > w / 2 ? -tip.offsetWidth - 10 : 10))) + 'px'
    }
    canvas.onpointermove = canvas.onpointerdown = (e) => { pointer = e.offsetX; draw() }
    canvas.onpointerleave = () => { pointer = null; draw() }

    for (const { o } of rows) samples[o] ??= { t: [], goal: [] }
    sampler ??= setInterval(() => {
        if (S.klippy !== 'ready') return
        for (const [o, s] of Object.entries(samples)) {
            s.t.push(P[o]?.temperature ?? null)
            s.goal.push(P[o]?.target ?? null)
            if (s.t.length > keep) { s.t.shift(); s.goal.shift() }
        }
        emit('sample')
    }, 1000)
    on('sample', draw, scope)
    new ResizeObserver(draw).observe(canvas)

    // Moonraker remembers the last 20 minutes.
    const past = async () => {
        const store = await call('server.temperature_store')
        for (const { o } of rows) if (store[o]) {
            samples[o].t = (store[o].temperatures ?? []).slice(-keep)
            samples[o].goal = (store[o].targets ?? []).slice(-keep)
        }
        draw()
    }
    if (S.settings) past().catch(fail)
    else on('settings', () => past().catch(fail), scope)
    return { element, draw }
}

// ---- Macros

export function macroParameters(name) {
    const params = new Map()
    for (const m of (setting('gcode_macro ' + name).gcode ?? '').matchAll(/params\.(\w+)(?:\s*\|\s*default\(\s*(?:'([^']*)'|"([^"]*)"|([^'",)\s]*)))?/gi)) {
        const key = m[1].toUpperCase()
        if (!params.get(key)) params.set(key, m[2] ?? m[3] ?? m[4] ?? '')
    }
    return params
}

function macroPanel(scope) {
    const hide = new Set((config.macros?.hidden ?? []).map((m) => m.toUpperCase()))
    const macros = S.objects.filter((o) => o.startsWith('gcode_macro ')).map((o) => o.slice(12))
        .filter((n) => !n.startsWith('_') && !/^T\d+$/i.test(n) && !hide.has(n.toUpperCase()))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    const body = h('div')
    const draw = () => {
        const one = (n) => {
            const params = macroParameters(n)
            const run = button(title(n), () => gcode(n), { title: setting('gcode_macro ' + n).description ?? '' })
            return h('span.macro', run, params.size > 0 && button('…', async () => {
                const v = await ask(title(n), { text: setting('gcode_macro ' + n).description, ok: 'Run', fields: [...params].map(([name, value]) => ({ name, placeholder: value })) })
                if (v) await gcode([n, ...Object.entries(v).filter(([, x]) => x !== '').map(([k, x]) => `${k}=${quote(x)}`)].join(' '))
            }, { ariaLabel: title(n) + ' with parameters' }))
        }
        const left = new Set(macros)
        const groups = (config.macros?.groups ?? []).map((g) => [g.name, macros.filter((n) => g.macros.some((m) => m.toUpperCase() === n.toUpperCase()) && left.delete(n))])
        groups.push([groups.length ? 'Others' : '', [...left]])
        body.replaceChildren(...groups.filter(([, l]) => l.length).flatMap(([name, l]) => [name && h('h3', name), h('.macros', l.map(one))]).filter(Boolean))
        if (!macros.length) body.replaceChildren(h('p.empty', 'The config has no macros.'))
    }
    draw()
    on('settings', draw, scope)
    return panel('Macros', {}, body)
}
