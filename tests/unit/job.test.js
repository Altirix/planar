// What is known about a print, core/job.js.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createJob } from '../../core/job.js'
import { color, filaments } from '../../core/ui.js'

// A job on a printer with this status, and `meta` as the file's metadata.
async function start(status = {}, meta = {}, { holds = {}, printing = true, saved } = {}) {
    const kept = { tools: saved }, asked = []
    let changed
    const planar = {
        status, printing, ui: { filaments, color },
        store: { get: (k, other) => kept[k] ?? other, set: (k, v) => { kept[k] = structuredClone(v) } },
        holds: (t) => holds[t] ?? { color: null, material: '', spool: null },
        watch: (_, fn) => { changed = fn },
        call: async (method, params) => { asked.push([method, params]); if (meta instanceof Error) throw meta; return typeof meta === 'function' ? meta(params) : meta },
    }
    const job = createJob(planar)
    await changed(status)
    return { job, planar, kept, asked, changed: () => changed(planar.status) }
}
const stats = (more = {}) => ({ filename: 'dir/part.gcode', state: 'printing', info: {}, print_duration: 0, ...more })

test('the name of the file, without its folder and ending', async () => {
    assert.equal((await start({ print_stats: stats() })).job.last(), 'part')
    assert.equal((await start()).job.last(), '')
})

test('progress is that of the print, without the header, and stays in 0 to 1', async () => {
    const at = async (file_position, meta = { gcode_start_byte: 100, gcode_end_byte: 300 }) => (await start({ print_stats: stats(), virtual_sdcard: { file_position, progress: 0.9 } }, meta)).job.progress()
    assert.equal(await at(150), 0.25)
    assert.equal(await at(50), 0)
    assert.equal(await at(900), 1)
    assert.equal(await at(150, {}), 0.9, 'without metadata as Klipper says')
    assert.equal(await at(150, { gcode_start_byte: 0, gcode_end_byte: 0 }), 0.9)
    assert.equal((await start()).job.progress(), 0)
})

test('what remains: between the pace so far and the slicer\'s guess', async () => {
    const left = async (progress, print_duration, meta, more) => (await start({ print_stats: stats({ print_duration }), virtual_sdcard: { progress }, ...more }, meta)).job.remaining()
    assert.equal(await left(0.5, 1000, {}), 1000)
    assert.equal(await left(0.5, 1000, { estimated_time: 4000 }), 1500)
    assert.equal(await left(0.02, 1000, { estimated_time: 4000 }), 3920, 'too early for a pace')
    assert.equal(await left(0.5, 60, { estimated_time: 4000 }), 2000, 'too short for a pace')
    assert.equal(await left(0, 0, { estimated_time: 4000 }, { gcode_move: { speed_factor: 2 } }), 2000)
    assert.equal(await left(0, 0, { estimated_time: 4000 }, { gcode_move: { speed_factor: 0 } }), 4000)
    assert.equal(await left(0, 0, {}), null)
})

test('layers: from Klipper, else from the file, else from the height', async () => {
    const layers = async (info, meta, z, print_duration = 10) => (await start({ print_stats: stats({ info, print_duration }), gcode_move: { gcode_position: [0, 0, z] } }, meta)).job.layers()
    const meta = { first_layer_height: 0.3, layer_height: 0.2, object_height: 2.3 }
    assert.deepEqual(await layers({ current_layer: 4, total_layer: 9 }, meta, 1), { now: 4, total: 9 })
    assert.deepEqual(await layers({}, { ...meta, layer_count: 20 }, 0.3), { now: 1, total: 20 })
    assert.deepEqual(await layers({}, meta, 0.5), { now: 2, total: 11 })
    assert.deepEqual(await layers({}, meta, 99), { now: 11, total: 11 }, 'a lifted nozzle is not above the last layer')
    assert.deepEqual(await layers({}, meta, 0), { now: 0, total: 11 })
    assert.deepEqual(await layers({}, meta, 1, 0), { now: null, total: 11 }, 'nothing is printed yet')
    assert.deepEqual(await layers({}, { layer_height: 0.2, object_height: 1 }, 0.4), { now: 2, total: 5 }, 'the first layer is like the others')
    assert.deepEqual(await layers({}, {}, 1), { now: null, total: null })
})

test('the tool: from the toolchanger, else from the extruder', async () => {
    const tool = async (s) => (await start(s)).job.tool()
    assert.equal(await tool({ toolchanger: { tool_number: 3 }, toolhead: { extruder: 'extruder1' } }), 3)
    assert.equal(await tool({ toolhead: { extruder: 'extruder4' } }), 4)
    assert.equal(await tool({ toolhead: { extruder: 'extruder' } }), 0)
    assert.equal(await tool({}), 0)
})

test('the filament of a tool: what the printer says wins, the file fills the gaps', async () => {
    const meta = { filament_type: 'PLA;PETG', filament_colors: ['#111111', '#222222'] }
    const { job } = await start({ print_stats: stats() }, meta, { holds: { 0: { color: '#aaaaaa', material: '', spool: 7 }, 1: { color: null, material: 'ABS', spool: null }, 5: { color: null, material: '', spool: null } } })
    assert.deepEqual(job.filament(0), { color: '#aaaaaa', material: 'PLA', spool: 7 })
    assert.deepEqual(job.filament(1), { color: '#222222', material: 'ABS', spool: null })
    assert.deepEqual(job.filament(5), { color: null, material: '', spool: null })
    assert.equal(job.color(), '#aaaaaa')
    const none = await start({ toolhead: { extruder: 'extruder5' } })
    assert.equal(none.job.color(), '#4b8df0', 'a colour to draw with, always')
})

test('it remembers which tool printed which layer, for one file', async () => {
    const holds = { 1: { color: '#111111', material: 'x' }, 2: { color: '#222222', material: 'x' } }
    const t = await start({ print_stats: stats({ info: { current_layer: 1 } }), toolchanger: { tool_number: 1 } }, {}, { holds })
    Object.assign(t.planar.status, { print_stats: stats({ info: { current_layer: 2 } }), toolchanger: { tool_number: 2 } })
    await t.changed()
    assert.equal(t.job.color(1), '#111111')
    assert.equal(t.job.color(2), '#222222')
    assert.equal(t.job.color(9), '#222222', 'one not seen is like now')
    assert.deepEqual(t.kept.tools, { file: 'dir/part.gcode', at: t.kept.tools.at })
    assert.deepEqual([...t.kept.tools.at], [undefined, 1, 2])
    t.planar.status.print_stats = stats({ filename: 'other.gcode', info: { current_layer: 5 } })
    await t.changed()
    assert.equal(t.kept.tools.file, 'other.gcode')
    assert.equal(t.kept.tools.at[1], undefined)
})

test('it remembers nothing while nothing prints', async () => {
    assert.equal((await start({ print_stats: stats({ info: { current_layer: 1 } }) }, {}, { printing: false })).kept.tools, undefined)
})

test('metadata is fetched once for each file, and who listens hears of it', async () => {
    const t = await start({ print_stats: stats() }, { layer_height: 0.2 })
    let heard = 0
    t.job.on(() => heard++)
    await t.changed()
    assert.deepEqual(t.asked, [['server.files.metadata', { filename: 'dir/part.gcode' }]])
    assert.equal(heard, 0)
    t.planar.status.print_stats = stats({ filename: 'b.gcode' })
    await t.changed()
    assert.equal(heard, 1)
    assert.deepEqual(t.job.meta, { layer_height: 0.2 })
    t.planar.status.print_stats = stats({ filename: '' })
    await t.changed()
    assert.deepEqual(t.job.meta, {})
    assert.equal(t.asked.length, 2, 'no file, no question')
})

test('a file without metadata is no error, and a late answer for the last file does not count', async () => {
    assert.deepEqual((await start({ print_stats: stats() }, new Error('not found'))).job.meta, {})
    const answers = {}, t = await start({ print_stats: stats({ filename: '' }) }, ({ filename }) => new Promise((r) => { answers[filename] = r }))
    const s = t.planar.status
    s.print_stats = stats({ filename: 'a' }); const a = t.changed()
    s.print_stats = stats({ filename: 'b' }); const b = t.changed()
    answers.b({ of: 'b' }); await b
    answers.a({ of: 'a' }); await a
    assert.deepEqual(t.job.meta, { of: 'b' })
})

test('the picture of a print: a line for each layer in its colour, up to where it is', async () => {
    const lines = [], canvas = /** @type {any} */ ({ clientWidth: 100, clientHeight: 80, getContext: () => c }), c = { scale() {}, fillRect(...r) { lines.push({ c: this.fillStyle, a: this.globalAlpha, r }) }, fillStyle: '', globalAlpha: 1 }
    globalThis.devicePixelRatio = 2
    const t = await start({ print_stats: stats({ info: { current_layer: 5, total_layer: 10 } }) }, {}, { holds: { 0: { color: '#111111', material: 'x' }, 1: { color: '#222222', material: 'x' } }, saved: { file: 'dir/part.gcode', at: [1, 1, 1] } })
    t.job.draw(canvas)
    assert.deepEqual([canvas.width, canvas.height, canvas.ariaLabel], [200, 160, 'Layer 5 of 10'])
    assert.equal(lines.length, 11)
    assert.deepEqual(lines.slice(0, 10).map((l) => l.c), [...Array(3).fill('#222222'), ...Array(7).fill('#111111')])
    assert.deepEqual(lines.slice(0, 10).map((l) => l.a), [...Array(5).fill(1), ...Array(5).fill(0.22)])
    assert.deepEqual([lines[0].r, lines[1].r], [[0, 73, 100, 6.5], [18, 65, 82, 6.5]], 'from the bottom, and every tenth is longer')
    assert.deepEqual(lines[10], { c: '#ecede7', a: 1, r: [0, 39, 100, 2] }, 'where the nozzle is')
    t.job.draw(canvas)
    assert.equal(lines.length, 11, 'the same is not drawn again')
    canvas.clientHeight = 20
    t.job.draw(canvas)
    assert.equal(lines.length, 11 + 5 + 1, 'a low one has fewer lines')
    lines.length = 0
    for (const hidden of [{ clientWidth: 0 }, { clientHeight: 0 }]) t.job.draw({ ...canvas, ...hidden })
    const none = await start({ print_stats: stats() })
    none.job.draw({ ...canvas, drawn: null })
    assert.deepEqual(lines, [])
})
