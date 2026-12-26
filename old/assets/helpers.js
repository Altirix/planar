// What Klipper asks for in the middle of a command: a manual probe, bed screws, a macro's own questions.
import { P, button, dialog, gcode, h, put } from './core.js'

let open = {}

export function update() {
    const probe = P.manual_probe?.is_active
    if (probe && !open.probe) open.probe = probeDialog()
    if (!probe && open.probe) { open.probe.close(); delete open.probe }
    open.probe?.update()
    const screws = P.bed_screws?.is_active
    if (screws && !open.screws) open.screws = screwDialog()
    if (!screws && open.screws) { open.screws.close(); delete open.screws }
    open.screws?.update()
    if (probe || screws) setTimeout(update, 300)
}

// These answer a running command. Closing one without an answer would leave Klipper waiting.
const stay = (d) => d.addEventListener('cancel', (e) => e.preventDefault())

function probeDialog() {
    const z = h('b.big')
    const range = h('p.note')
    const step = (v) => button((v > 0 ? '+' : '−') + Math.abs(v), () => gcode(`TESTZ Z=${v}`))
    const d = dialog('Set the nozzle height', [
        h('p', 'Move the nozzle until a sheet of paper just drags.'), z, range,
        h('.grid4', [-1, -0.1, -0.05, -0.01, 1, 0.1, 0.05, 0.01].map(step)),
        h('.row', button('Halfway down', () => gcode('TESTZ Z=-')), button('Halfway up', () => gcode('TESTZ Z=+'))),
    ], [button('Abort', () => gcode('ABORT')), button('Accept', () => gcode('ACCEPT'), { kind: 'primary' })])
    stay(d)
    d.update = () => {
        const p = P.manual_probe
        put(z, p.z_position == null ? '–' : p.z_position.toFixed(3) + ' mm')
        put(range, `Tried: ${p.z_position_lower?.toFixed(3) ?? 'nothing'} below, ${p.z_position_upper?.toFixed(3) ?? 'nothing'} above`)
    }
    return d
}

function screwDialog() {
    const text = h('p')
    const d = dialog('Level the bed screws', [text, h('p.note', '"Adjusted" repeats the round, as one screw moves the others.')], [
        button('Abort', () => gcode('ABORT')), button('Adjusted', () => gcode('ADJUSTED')), button('Accept', () => gcode('ACCEPT'), { kind: 'primary' }),
    ])
    stay(d)
    d.update = () => put(text, `Screw ${P.bed_screws.current_screw + 1}, ${P.bed_screws.state === 'fine' ? 'fine' : 'first'} adjustment. ${P.bed_screws.accepted_screws ?? 0} accepted in a row.`)
    return d
}

export function screws() {
    open.tilt?.close()
    const { results, error } = P.screws_tilt_adjust
    open.tilt = dialog('Turn the bed screws', [
        error && h('p.note', 'The bed is further off than the allowed deviation.'),
        h('table', h('thead', h('tr', h('th', 'Screw'), h('th.num', 'Z'), h('th.num', 'Turn'))), h('tbody', Object.entries(results).map(([k, r]) =>
            // The value is turns:minutes, like on a clock.
            h('tr', h('td', r.name ?? k), h('td.num', (+r.z).toFixed(3)), h('td.num', r.is_base ? 'reference' : r.adjust === '00:00' ? 'fine' : `${r.sign === 'CW' ? 'clockwise' : 'counterclockwise'} ${r.adjust}`))))),
        h('p.note', '01:15 is one full turn and a quarter.'),
    ], [h('button.quiet', { value: '' }, 'Close'), button('Measure again', () => { open.tilt.close(); return gcode('SCREWS_TILT_CALCULATE') }, { kind: 'primary' })])
}

// A macro can ask with "action:prompt_*" lines. https://www.klipper3d.org/G-Codes.html, RESPOND.
let draft

export function prompt(line) {
    const [, action, rest] = line.match(/^(\w+) ?(.*)$/s) ?? []
    const make = (kindOf) => {
        const [label, script = label, color] = rest.split('|')
        const b = button(label, () => gcode(script), { kind: { primary: 'primary', error: 'danger', warning: 'warn' }[color] ?? '' })
        kindOf(b)
    }
    if (action === 'begin') draft = { title: rest, body: [], footer: [], group: null }
    if (action === 'end') { open.prompt?.close(); delete open.prompt }
    if (!draft) return
    if (action === 'text') draft.body.push(h('p', rest))
    if (action === 'button_group_start') draft.body.push(draft.group = h('.row'))
    if (action === 'button_group_end') draft.group = null
    if (action === 'button') make((b) => (draft.group ? draft.group.append(b) : draft.body.push(b)))
    if (action === 'footer_button') make((b) => draft.footer.push(b))
    if (action === 'show') {
        open.prompt?.close()
        open.prompt = dialog(draft.title, draft.body, [h('button.quiet', { value: '' }, 'Close'), ...draft.footer])
        draft = null
    }
}
