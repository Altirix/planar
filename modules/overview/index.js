// All printers at once: what each does, what it needs, and the day.
import { day } from './day.js'

const EXTRUDERS = Object.fromEntries(Array.from({ length: 16 }, (_, i) => ['extruder' + (i || ''), ['temperature', 'target']]))

export function all(el, planar) {
    const { h, icon, put } = planar.ui, fleet = planar.fleet
    const n = fleet.length, tiles = h('.equip.tiles', { data: { n: Math.min(n, 5) } }, fleet.map((p) => tile(p)))
    tiles.style.setProperty('--n', n > 4 ? Math.ceil(n / 2) : n)
    const count = (i, name) => { const v = h('b'); return { e: h('span', { title: name }, icon(i), v), v } }
    const t = { done: count('ok', 'Done today'), bad: count('x', 'Failed or cancelled today'), time: count('clock', 'Hours printed today'), grams: count('spool', 'Filament today, in grams') }
    const track = day(fleet, planar, ({ done, bad, hours, grams }) => { put(t.done.v, done); put(t.bad.v, bad); put(t.time.v, hours.toFixed(1) + ' h'); put(t.grams.v, Math.round(grams) + ' g') })
    el.append(h('.over' + (n > 4 ? '.many' : ''), h('header', h('h1', 'Today'), h('.tally', Object.values(t).map((x) => x.e))), tiles, track))
}

function tile(p) {
    const { h, icon, svg, button, ask, put, duration, clock, filename, fail } = p.ui, job = p.job()
    const file = h('span.file'), name = h('a.name', { href: '#/' + encodeURIComponent(p.printer) }, h('b.ell', p.printer), file)
    const layers = h('canvas.layers', { role: 'img' }), view = h('.pic'), big = h('b'), left = h('small'), end = h('span'), alarm = h('p.alarm', { hidden: true }, icon('warn'), h('b.ell'))
    const tools = h('.tools'), heats = h('.heats'), acts = h('.acts')
    const root = h('section.tile', { ariaLabel: p.printer }, name, h('.view2', layers, view), h('.big', big, h('.when', left, end)), alarm, h('.mid', heats, tools), acts)

    // ---- The picture: a camera, else what it prints
    let stop, shown = ''
    const cams = new Map()
    const picture = () => {
        const cam = [...cams.values()].flat().find((c) => !c.late), thumb = !cam && p.printing ? p.thumbnail(p.status.print_stats.filename, job.meta, 200) : null, key = cam ? 'cam' + cam.id : thumb ?? ''
        if (key === shown && view.firstChild) return
        shown = key
        stop?.(); stop = null
        view.replaceChildren()
        if (cam) stop = cam.show(view)
        else view.append(thumb ? h('img', { src: thumb, alt: '' }) : icon('cam'))
    }
    p.slot('view', (key, list) => { cams.set(key, list); picture() }).then(picture)
    p.onClose(() => stop?.())

    // ---- What can be done from here. Stop is always there, apart from the others.
    const pause = button('Pause', () => p.call('printer.print.pause'), { icon: 'pause' }), resume = button('Resume', () => p.call('printer.print.resume'), { icon: 'play', kind: 'primary' })
    const cancel = button('Cancel', async () => { if (await ask(`Cancel the print on ${p.printer}?`, { text: `${job.last()}, ${Math.floor(job.progress() * 100)} % done. It can't be continued afterwards.`, ok: 'Cancel the print', danger: true })) await p.call('printer.print.cancel') }, { icon: 'x', name: `Cancel the print on ${p.printer}` })
    const print = button('Print…', () => p.go('files.all'), { icon: 'add', kind: 'primary' }), start = button('Restart', () => p.call('printer.firmware_restart'), { icon: 'again', kind: 'primary', name: `Restart Klipper on ${p.printer}` })
    const halt = button('Stop', () => p.stop().catch((e) => fail(new Error(`Stop did not reach ${p.printer}. Use the power switch.\n${e.message}`))), { icon: 'stop', kind: 'bad', name: `Stop ${p.printer} at once` })
    halt.classList.add('halt')
    pause.classList.add('short'); resume.classList.add('short'); cancel.classList.add('short')

    const heat = (i, o, goal) => { const v = h('b'), fill = h('i'), mark = h('u'); return { e: h('.heat', icon(i), h('.hb', fill, mark), v), set(x) { const top = goal ?? 120; put(v, Math.round(x.temperature) + '°'); fill.style.width = Math.min(100, x.temperature / top * 100) + '%'; fill.style.setProperty('--h', Math.min(100, Math.max(0, (x.temperature - 25) / (top - 25) * 100)) + '%'); mark.hidden = !(x.target > 0); mark.style.left = Math.min(100, (x.target ?? 0) / top * 100) + '%' } } }
    const spool = (t) => { const ring = svg('circle', { cx: 19, cy: 19, r: 14, class: 'ring' }), temp = h('span'); return { e: h('.spool', { title: `Tool ${t}` }, svg('svg', { viewBox: '0 0 38 44' }, ring, svg('text', { x: 19, y: 23.5, 'text-anchor': 'middle' }, String(t)), svg('path', { class: 'tip', d: 'M14 39h10l-5 5z' })), temp), ring, temp } }
    let parts = {}, key = '', did = ''
    function draw() {
        const s = p.status, st = p.state, ps = s.print_stats ?? {}, runs = st === 'ready' && p.printing, paused = runs && ps.state === 'paused', up = st === 'ready'
        const doing = !up ? (['shutdown', 'error', 'disconnected'].includes(st) ? 'down' : 'wait') : runs ? (paused ? 'paused' : 'runs') : 'free'
        root.dataset.state = doing
        if (did !== (did = doing)) acts.replaceChildren(...{ runs: [pause, cancel, halt], paused: [resume, cancel, halt], free: [print, halt], down: [start], wait: [] }[doing])
        // Without a print the place of its layers stays, so the pictures of all printers line up.
        layers.classList.toggle('none', !runs)
        if (runs) {
            const part = String(Math.floor(job.progress() * 100)), rest = job.remaining()
            if (big.firstChild?.data !== part) big.replaceChildren(part, h('small', '%'))
            put(left, paused ? duration(ps.print_duration) + ' printed' : rest == null ? '' : duration(rest) + ' left'); put(end, paused ? 'Paused' : rest == null ? '' : 'done ' + clock(Date.now() + rest * 1000))
            job.draw(layers)
        } else {
            put(big, { free: ps.state === 'error' ? 'Failed' : ps.state === 'complete' ? 'Done' : 'Free', down: 'Stopped', wait: 'No answer' }[doing])
            put(left, ''); put(end, '')
        }
        const f = runs || ps.state === 'error' ? ps.filename : ''
        if (file.dataset.f !== f) { file.dataset.f = f; file.replaceChildren(f ? filename(f) : '') }
        // One line for what needs a person.
        const on = job.tool(), sensor = Object.entries(s).find(([o, v]) => /^filament_(switch|motion)_sensor /.test(o) && v.enabled && v.filament_detected === false && +(/T(\d+)$/i.exec(o)?.[1] ?? on) === on)
        const say = doing === 'down' ? p.message?.split('\n')[0] || 'Klipper is not running' : ps.state === 'error' ? ps.message : runs && sensor ? 'No filament' : paused ? s.display_status?.message || 'Waits for you' : ''
        alarm.hidden = !say; put(alarm.lastChild, say)

        const numbers = [...new Set(Object.keys(s).filter((o) => /^tool /.test(o)).map((o) => s[o].tool_number))].filter((x) => x >= 0).sort((a, b) => a - b), chamber = Object.keys(s).find((o) => /^(temperature_sensor|heater_generic) .*chamber/i.test(o))
        const want = [numbers.length > 1 ? numbers.join() : 'one', !!s.heater_bed, chamber, up].join()
        if (want !== key) {
            key = want
            parts = { tools: numbers.length > 1 ? numbers.map(spool) : [], hot: !s.extruder ? null : heat('nozzle', 'extruder', 300), bed: s.heater_bed && heat('bed', 'heater_bed'), air: chamber && heat('box', chamber, 80) }
            tools.replaceChildren(...parts.tools.map((t) => t.e)); tools.hidden = !parts.tools.length
            heats.replaceChildren(...[parts.hot, parts.bed, parts.air].filter(Boolean).map((x) => x.e))
        }
        parts.tools.forEach((t, i) => { const n = numbers[i], own = Object.keys(s).find((o) => /^tool /.test(o) && s[o].tool_number === n), x = s[s[own]?.extruder || (n ? 'extruder' + n : 'extruder')]; put(t.temp, x ? Math.round(x.temperature) + '°' : '–'); t.ring.style.stroke = job.filament(n).color ?? '#5c5e56'; t.e.classList.toggle('on', s.toolchanger?.tool_number === n) })
        if (parts.hot) parts.hot.set(s[s.toolhead?.extruder] ?? s.extruder)
        if (parts.bed) parts.bed.set(s.heater_bed)
        if (parts.air) parts.air.set(s[chamber])
        picture()
    }
    p.watch({ ...EXTRUDERS, print_stats: null, virtual_sdcard: ['progress', 'file_position'], gcode_move: ['speed_factor', 'gcode_position'], heater_bed: ['temperature', 'target'], toolhead: ['extruder'], toolchanger: ['tool_number'], tool_filament: null, 'tool *': ['tool_number', 'extruder'], 'gcode_macro *': ['color', 'material', 'spool_id'], 'temperature_sensor *': ['temperature'], 'heater_generic *': ['temperature', 'target'], 'filament_switch_sensor *': ['enabled', 'filament_detected'], 'filament_motion_sensor *': ['enabled', 'filament_detected'], display_status: ['message'] }, draw)
    p.on('state', draw)
    job.on(() => { layers.drawn = ''; draw() })
    const size = new ResizeObserver(() => { if (p.printing) { layers.drawn = ''; job.draw(layers) } })
    size.observe(layers)
    p.onClose(() => size.disconnect())
    draw()
    return root
}
