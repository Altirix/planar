// The running print: how far, how long, where the nozzle is, and the tools. The camera comes from another module.
import { bedMap } from './bed.js'
import { partsDialog } from './parts.js'
import { toolDock } from './tools.js'

const STATES = { standby: ['Free', 'ok'], complete: ['Done', 'ok'], cancelled: ['Cancelled', 'warn'], error: ['Stopped', 'bad'] }

export function main(el, planar) {
    const { h, icon, put, duration, clock } = planar.ui
    const job = planar.job()
    const layers = h('canvas.layers', { role: 'img' }), view = h('.view'), views = h('.views', { role: 'group', ariaLabel: 'View' })
    const big = h('b'), left = h('small'), end = h('span'), clockLine = h('.when', left, end)
    const facts = h('.facts'), alarm = h('p.alarm', { hidden: true }, icon('warn'), h('b'), h('span'))
    const spare = h('.spare', { hidden: true })
    const map = bedMap(planar, () => partsDialog(planar))
    const gauge = (i, name) => { const bar = h('i'), v = h('b'), u = h('small'); return { row: h('span.gauge', { title: name }, icon(i), h('.hb', bar), h('span', v, ' ', u)), set(part, value, unit) { bar.style.width = Math.max(0, Math.min(1, part || 0)) * 100 + '%'; put(v, value); put(u, unit) } } }
    const g = { layer: gauge('layers', 'Layer'), speed: gauge('speed', 'Speed'), flow: gauge('flow', 'Flow') }
    const gauges = h('button.gauges', { type: 'button', ariaLabel: 'Speed and limits', onclick: () => limitsDialog(planar) }, g.layer.row, g.speed.row, g.flow.row)
    const root = h('.equip.print', h('.stage', h('.left', layers, view, views), h('.right', h('.big', big, clockLine), map.el, gauges, facts)), alarm, spare, toolDock(planar, job))
    el.append(root)

    // ---- The tabs under the picture. Without a camera the bed takes its place.
    const own = [{ id: 'bed', name: 'Map', show: (box) => { const m = bedMap(planar, () => partsDialog(planar)); box.append(m.el); return m.end } }]
    let list = own, stop, on
    const pick = (id, keep = true) => {
        const v = list.find((o) => o.id === id) ?? list[0]
        if (keep) planar.store.set('view', v.id)
        if (on === v) return
        stop?.()
        on = v
        view.replaceChildren()
        stop = v.show(view)
        root.classList.toggle('bedview', v.id === 'bed')
        for (const b of views.children) b.ariaPressed = String(b.dataset.v === v.id)
    }
    const others = new Map()
    const fill = () => {
        list = [...[...others.values()].flat(), ...own].sort((a, b) => !!a.late - !!b.late)
        views.replaceChildren(...list.map((v) => h('button', { type: 'button', data: { v: v.id }, onclick: () => pick(v.id) }, v.name)))
        pick(planar.store.get('view'), false)
    }
    planar.slot('view', (key, more) => { others.set(key, more); fill() }).then(() => list === own && fill())
    planar.onClose(() => stop?.())

    // ---- What others show on a free printer. Their code is not fetched during a print.
    let resting
    function rest(on) {
        spare.hidden = !on
        if (!on) { resting?.forEach((end) => end?.()); resting = null; spare.replaceChildren(); return }
        if (resting) return
        const mine = resting = []
        planar.slot('free', spare).then((l) => { for (const { value } of l) mine === resting ? mine.push(value) : value?.() })
    }
    planar.onClose(() => rest(false))

    // Klipper only says why it gave up a print in the console.
    let why = ''
    planar.on('notify_gcode_response', (t) => { if (t.startsWith('!!')) why = t.replace(/^!! ?/gm, '') })
    planar.on('printing', (on) => { if (on) why = '' })

    // A tool that this print does not hold right now may well be empty.
    const here = (o) => { const t = /T(\d+)$/i.exec(o); return !t || +t[1] === job.tool() }

    // ---- The numbers
    const fact = (i, name, value, kind = '') => h('.fact', icon(i), h('span', name), h('b' + (kind && '.' + kind), value))
    let drawnFacts
    planar.watch({
        print_stats: null, virtual_sdcard: ['progress', 'file_position'], display_status: ['message'], motion_report: ['live_velocity', 'live_extruder_velocity'],
        gcode_move: ['gcode_position', 'speed_factor'], toolhead: ['homed_axes', 'max_velocity', 'extruder'], exclude_object: null,
        'filament_switch_sensor *': ['enabled', 'filament_detected'], 'filament_motion_sensor *': ['enabled', 'filament_detected'],
    }, (s) => {
        const p = s.print_stats
        if (!p) return
        const runs = planar.printing, paused = p.state === 'paused'
        root.classList.toggle('runs', runs)
        gauges.hidden = !runs
        facts.hidden = runs
        rest(!runs)
        const { now, total } = job.layers()
        layers.hidden = !runs
        if (runs) {
            big.className = ''
            const part = job.progress(), time = job.remaining()
            if (big.firstChild?.data !== String(Math.floor(part * 100))) big.replaceChildren(String(Math.floor(part * 100)), h('small', '%'))
            put(left, paused ? duration(p.print_duration) : duration(time))
            put(end, paused ? 'Paused' : time == null ? '' : clock(Date.now() + time * 1000))
            end.className = paused ? 'warn' : ''
            clockLine.title = paused ? 'Printed for' : 'Time left, and when it is done'
            const m = s.motion_report ?? {}, flow = Math.max(0, (m.live_extruder_velocity ?? 0) * 2.405)
            g.layer.set(now / total, now ?? '–', total ? '/ ' + total : '')
            g.speed.set(m.live_velocity / (s.toolhead?.max_velocity || 300), Math.round(m.live_velocity ?? 0), 'mm/s')
            g.flow.set(flow / planar.settings.flow, flow.toFixed(1), 'mm³/s')
            job.draw(layers)
        } else {
            const [word, kind] = STATES[p.state] ?? [p.state, '']
            big.className = kind
            put(big, word)
            put(left, p.state !== 'standby' && p.print_duration > 0 ? 'in ' + duration(p.print_duration) : '')
            put(end, '')
            const homed = (s.toolhead?.homed_axes ?? '').toUpperCase()
            const key = homed + job.last()
            if (key !== drawnFacts) {
                drawnFacts = key
                facts.replaceChildren(fact('move', 'Homed', homed || 'no', homed ? '' : 'warn'), job.last() && fact('folder', 'Last', job.last()))
            }
        }
        // One line for what needs a person.
        const empty = Object.keys(s).filter((o) => /^filament_/.test(o) && s[o].enabled && s[o].filament_detected === false && here(o))
        const say = p.state === 'error' || p.state === 'cancelled' ? p.message || why : paused ? s.display_status?.message || p.message || 'Paused' : ''
        const text = say || (runs && empty.length ? 'No filament: ' + empty.map((o) => planar.ui.title(o).replace(/^filament /i, '')).join(', ') : '')
        alarm.hidden = !text
        put(alarm.children[1], text)
        put(alarm.children[2], paused && empty.length ? 'no filament in ' + empty.map((o) => planar.ui.title(o).replace(/^filament /i, '')).join(', ') : '')
    })
    const size = new ResizeObserver(() => { layers.drawn = ''; if (planar.printing) job.draw(layers) })
    size.observe(layers)
    planar.onClose(() => { size.disconnect(); map.end() })
    job.on(() => { layers.drawn = '' })
}

// Pause, resume and cancel, next to the title on every page.
export function actions(planar, el) {
    const { h, button, ask } = planar.ui
    const pause = button('Pause', () => planar.call('printer.print.pause'), { icon: 'pause', kind: 'primary' })
    const resume = button('Resume', () => planar.call('printer.print.resume'), { icon: 'play', kind: 'primary' })
    const cancel = button('', async () => {
        const p = planar.status.print_stats ?? {}, part = planar.status.virtual_sdcard?.progress
        const text = `${p.filename?.replace(/\.gcode$/i, '')}${part ? `, ${Math.floor(part * 100)} % done` : ''}. It can't be continued afterwards.`
        if (await ask(`Cancel the print on ${planar.printer}?`, { text, ok: 'Cancel the print', danger: true })) await planar.call('printer.print.cancel')
    }, { icon: 'x', name: 'Cancel the print' })
    const again = button('Again', async () => {
        const file = planar.status.print_stats.filename
        if (await ask('Print it again?', { text: `${file.replace(/\.gcode$/i, '')}. Is the bed empty?`, ok: 'Print', icon: 'play' })) await planar.call('printer.print.start', { filename: file })
    }, { icon: 'past', name: 'Print the last file again' })
    const print = button('Print…', () => planar.go('files.all'), { icon: 'add', kind: 'primary' })
    // Others put their buttons here too.
    const mine = h('span', { style: 'display:contents' })
    el.append(mine)
    let was = ''
    // The files have a button of their own.
    const there = () => location.hash.endsWith('/files.all')
    addEventListener('hashchange', () => { print.hidden = there() }, { signal: planar.signal })
    planar.watch({ print_stats: ['state', 'filename'], virtual_sdcard: ['progress'] }, ({ print_stats: p }) => {
        if (!p) return
        const show = p.state === 'printing' ? [pause, cancel] : p.state === 'paused' ? [resume, cancel] : p.filename ? [again, print] : [print]
        const key = p.state + !!p.filename
        print.hidden = there()
        if (key !== was) { was = key; mine.replaceChildren(...show) }
    })
}

export const limits = (el, planar) => import('./limits.js').then((m) => { if (!planar.signal.aborted) m.panel(el, planar) })
const limitsDialog = (planar) => import('./limits.js').then((m) => m.dialog(planar)).catch(planar.ui.fail)
