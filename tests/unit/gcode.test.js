// Reading G-code, modules/gcode/parse.js.
import test from 'node:test'
import assert from 'node:assert/strict'
import { parser } from '../../modules/gcode/parse.js'

const WALLS = 0, INFILL = 1, TOP = 2, SUPPORT = 3, OTHER = 4, TRAVEL = 5
const bytes = (text) => new TextEncoder().encode(text)
const read = (...lines) => { const p = parser(); p.push(bytes(lines.join('\n') + '\n')); return p.end() }
const path = (m) => Array.from({ length: m.count }, (_, i) => [m.points.x[i], m.points.y[i], m.points.kind[i]])

test('moves become points, and a new height with filament is a layer', () => {
    const m = read('G1 Z0.2 F600', 'G1 X10 Y0 E1', 'G1 X10 Y10 E2', 'G1 Z0.4', 'G1 X0 Y10 E3')
    assert.deepEqual(m.layers.map(({ z, from, to, mm }) => [z, from, to, mm]), [[0.2, 0, 3, 20], [0.4, 3, 5, 10]])
    assert.deepEqual(path(m), [[0, 0, TRAVEL], [10, 0, OTHER], [10, 10, OTHER], [10, 10, TRAVEL], [0, 10, OTHER]])
    assert.deepEqual(m.box, [0, 0, 10, 10])
})

test('a height that only differs by rounding is the same layer', () => {
    assert.equal(read('G1 Z0.2', 'G1 X10 E1', 'G1 Z0.24', 'G1 X20 E2').layers.length, 1)
    assert.equal(read('G1 Z0.2', 'G1 X10 E1', 'G1 Z0.25', 'G1 X20 E2').layers.length, 2)
})

test('moves before the first filament are not drawn, later ones are travel', () => {
    const m = read('G0 X50 Y50', 'G1 Z0.2', 'G1 X60 E1', 'G0 X80')
    assert.deepEqual(path(m), [[50, 50, TRAVEL], [60, 50, OTHER], [80, 50, TRAVEL]])
    assert.deepEqual(m.box, [60, 50, 60, 50], 'travel does not make the print bigger')
})

test('pulling filament back is travel, and so is filament without a way', () => {
    const m = read('G1 X10 E5', 'G1 X20 E4', 'G1 E9', 'G1 X30 E10')
    assert.deepEqual(path(m).map(([x, , k]) => [x, k]), [[0, TRAVEL], [10, OTHER], [20, TRAVEL], [30, OTHER]])
    assert.equal(m.layers[0].mm, 20)
})

test('with marks only a mark starts a layer, whatever the height does', () => {
    for (const mark of [';LAYER_CHANGE', '; CHANGE_LAYER', ';LAYER:0', ';LAYER:-1']) {
        const m = read(mark, 'G1 Z0.2', 'G1 X10 E1', 'G1 Z0.6', 'G1 X20 E2', 'G1 Z0.2', 'G1 X30 E3', mark, 'G1 X40 E4')
        assert.deepEqual(m.layers.map((l) => l.from), [0, 4], mark)
    }
    assert.equal(read('; LAYER_CHANGES are below', 'G1 X10 E1', 'G1 X20 E2').layers.length, 1)
    for (const text of ['; after ;LAYER:1', '; no ; LAYER_CHANGE', ';LAYER:x', '; see ;TYPE:Support']) {
        const m = read('G1 X10 E1', text, 'G1 X20 E2')
        assert.deepEqual([m.layers.length, m.points.kind[2]], [1, OTHER], text)
    }
})

test('a layer has the height and the tool of its first filament, not of the way there', () => {
    const m = read(';LAYER_CHANGE', 'G1 Z5', 'G1 X1', 'T1', 'G1 Z0.2', 'G1 X10 E1', 'T2', 'G1 Z0.3', 'G1 X20 E2')
    assert.deepEqual(m.layers.map(({ z, tool }) => [z, tool]), [[0.2, 1]])
})

test('a mark without a print after it is no layer', () => {
    assert.equal(read('G1 Z0.2', 'G1 X10 E1', ';LAYER_CHANGE', 'G1 X20 E2', ';LAYER_CHANGE').layers.length, 2)
    assert.equal(read('G28', 'G1 X10').layers.length, 0)
    assert.equal(read(';LAYER_CHANGE', 'G1 X10 E1', ';LAYER_CHANGE', 'G0 X20').layers.length, 1)
})

for (const [name, kind] of [['Outer wall', WALLS], ['Perimeter', WALLS], ['Sparse infill', INFILL], ['Solid fill', INFILL], ['Top surface', TOP], ['Bottom surface', TOP], ['Ironing', TOP], ['Skin', TOP], ['Support interface', SUPPORT], ['Skirt', OTHER]]) {
    test(`"${name}" is kind ${kind}, as Orca and as Prusa write it`, () => {
        for (const mark of [`; FEATURE: ${name}`, `;TYPE:${name}`]) assert.equal(read(mark, 'G1 X10 E1').points.kind[1], kind, mark)
    })
}

test('relative positions, relative filament and G92', () => {
    assert.deepEqual(path(read('G91', 'G1 X10 Y5 E1', 'G1 X10 Y5 E1')).slice(1), [[10, 5, OTHER], [20, 10, OTHER]])
    assert.deepEqual(path(read('G91', 'G1 X10 E1', 'G90', 'G1 X5 E2')).slice(1), [[10, 0, OTHER], [5, 0, OTHER]])
    assert.deepEqual(path(read('M83', 'G1 X10 E1', 'G1 X20 E1')).map((p) => p[2]), [TRAVEL, OTHER, OTHER])
    assert.deepEqual(path(read('M83', 'G1 X10 E1', 'M82', 'G1 X20 E1')).map((p) => p[2]), [TRAVEL, OTHER, TRAVEL])
    assert.deepEqual(read('G91', 'G1 Z0.2', 'G1 X10 E1', 'G1 Z0.2', 'G1 X10 E1').layers.map((l) => +l.z.toFixed(3)), [0.2, 0.4])
    assert.deepEqual(path(read('G91', 'G1 X10 E5', 'G1 X10 E5')).map((p) => p[2]), [TRAVEL, OTHER, OTHER], 'G91 counts for the filament too')
    assert.deepEqual(path(read('G1 X10 E5', 'G92 E0', 'G1 X20 E1')).map((p) => p[2]), [TRAVEL, OTHER, OTHER])
    assert.deepEqual(path(read('G1 X10 E5', 'G92 X0', 'G1 X20 E1')).map((p) => p[2]), [TRAVEL, OTHER, TRAVEL], 'G92 without E leaves the filament')
})

test('speed in mm/s, and flow in quarters of a cubic millimetre', () => {
    const m = read('M83', 'G1 X10 E1 F600')
    assert.equal(m.points.speed[1], 10)
    // 1 mm of 1.75 mm filament in one second is 2.405 mm³/s.
    assert.equal(m.points.flow[1], Math.floor(2.405 * 4))
    assert.equal(read('G1 X1 E100 F60000').points.flow[1], 255, 'it stays in its byte')
    assert.equal(read('M83', 'G1 X10 E1 F600', 'G1 X20 E1 F0').points.speed[2], 10, 'F0 is ignored')
})

test('tools: T, SELECT_TOOL and ACTIVATE_EXTRUDER', () => {
    for (const [line, tool] of [['T3', 3], ['t2', 2], ['SELECT_TOOL T=4', 4], ['ACTIVATE_EXTRUDER EXTRUDER=extruder5', 5], ['ACTIVATE_EXTRUDER EXTRUDER=extruder', 0], ['PRINT_START T=9', 1]]) {
        const m = read('T1', line, 'G1 X10 E1')
        assert.equal(m.points.tool[1], tool, line)
        assert.equal(m.layers[0].tool, tool, line)
    }
})

test('arcs: a half circle is drawn in short steps, the right way round', () => {
    for (const [code, side] of [['G2', 1], ['G3', -1]]) {
        const m = read('G1 X0 Y0', `${code} X20 Y0 I10 J0 E5`), all = path(m).slice(1)
        assert.equal(all.length, Math.ceil(Math.PI * 10 / 0.8))
        assert.deepEqual(all.at(-1), [20, 0, OTHER])
        for (const [x, y] of all) assert.ok(Math.abs(Math.hypot(x - 10, y) - 10) < 1e-4, `${x}, ${y} is on the circle`)
        assert.ok(all.slice(0, -1).every(([, y]) => y * side > 0), code)
    }
})

test('arcs: anywhere on the bed, with I, J or both, while it climbs', () => {
    // A quarter around 50, 40, from its right side to its top, and the other way round.
    const m = read('G1 X60 Y40 Z1', ';LAYER:0', 'G3 X50 Y50 Z2 I-10 E1', 'G2 X60 Y40 J-10 E2'), all = path(m).slice(1)
    assert.equal(all.length, 40)
    for (const [x, y] of all) assert.ok(Math.abs(Math.hypot(x - 50, y - 40) - 10) < 1e-4 && x > 49.9 && y > 39.9, `${x}, ${y}`)
    const [half] = all.slice(9, 10)
    assert.ok(Math.abs(half[0] - 50 - 10 * Math.SQRT1_2) < 1e-4)
    assert.ok(m.layers[0].z > 1 && m.layers[0].z <= 1.05, `it begins low: ${m.layers[0].z}`)
    assert.ok(Math.abs(m.layers.reduce((a, l) => a + l.mm, 0) - 10 * Math.PI) < 0.05)
    const flow = [...m.points.flow].filter((_, i) => m.points.kind[i] !== TRAVEL)
    assert.ok(Math.max(...flow) - Math.min(...flow) <= 1, 'the filament is spread over the way')
})

test('arcs: one that ends where it began is a full circle, one without a middle is a line', () => {
    const m = read('G1 X10 Y0', 'G2 X10 Y0 I-10 J0 E5')
    assert.ok(Math.abs(m.layers[0].mm - 2 * Math.PI * 10) < 0.2, String(m.layers[0].mm))
    assert.deepEqual(path(read('G2 X20 Y0 E5')).slice(1), [[20, 0, OTHER]])
})

test('comments, empty lines and commands that are not moves change nothing', () => {
    const plain = read('G1 X10 E1', 'G1 X20 E2')
    const m = read('', '  ', 'G1 X10 E1 ; X99 E99', 'M104 S200', 'SET_FAN_SPEED FAN=x SPEED=1', 'G1.1 X50 E9', '  g1 x20 e2')
    assert.deepEqual(path(m), path(plain))
})

test('pieces may end anywhere, and each point knows its byte in the file', () => {
    const text = 'G1 X10 E1\nG1 X20 E2\nG1 X30 E3', whole = parser(), parts = parser()
    whole.push(bytes(text))
    for (const b of bytes(text)) parts.push(Uint8Array.of(b))
    const a = whole.end(), b = parts.end()
    assert.deepEqual(b, a)
    assert.deepEqual([...a.points.byte], [0, 0, 10, 20])
    assert.equal(a.count, 4, 'the last line needs no line break')
})

test('a long file outgrows the first lists', () => {
    const lines = Array.from({ length: 70000 }, (_, i) => `G1 X${i % 2 ? 0 : 10} E${i + 1}`), m = read(...lines)
    assert.equal(m.count, 70001)
    assert.equal(m.points.x.length, 70001)
    assert.deepEqual([m.points.x[1], m.points.x[65537], m.points.x[70000]], [10, 10, 0])
})
