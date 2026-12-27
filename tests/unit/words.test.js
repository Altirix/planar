// Words and numbers of core/ui.js: what does not need a page.
import test from 'node:test'
import assert from 'node:assert/strict'
import { bytes, clock, color, day, duration, filaments, quote, title } from '../../core/ui.js'

test('quote: only what needs it, so that Klipper reads one value', () => {
    assert.equal(quote('PLA+'), 'PLA+')
    assert.equal(quote('-0.05'), '-0.05')
    assert.equal(quote('two words'), '"two words"')
    assert.equal(quote('a"b'), '"a\\"b"')
    assert.equal(quote(''), '""')
})

for (const [name, want] of [
    ['heater_bed', 'Bed'], ['extruder', 'Nozzle'], ['fan', 'Part fan'],
    ['temperature_sensor chamber', 'Chamber'], ['heater_generic chamber_heater', 'Chamber heater'],
    ['PRINT_START', 'Print start'], ['PID', 'PID'], ['LOAD', 'LOAD'], ['led_strip', 'LED strip'], ['home_xy', 'Home XY'], ['G28', 'G28'],
]) test(`title: ${name} is "${want}"`, () => assert.equal(title(name), want))

for (const [s, want] of [[0, '0 min'], [89, '1 min'], [3599, '1 h 00'], [3660, '1 h 01'], [47 * 3600, '47 h 00'], [48 * 3600, '2 d 0 h'], [75 * 3600, '3 d 3 h'], [null, '–'], [NaN, '–'], [Infinity, '–']])
    test(`duration: ${s} s is "${want}"`, () => assert.equal(duration(s), want))

for (const [n, want] of [[0, '0 B'], [999, '999 B'], [1000, '1 kB'], [1500000, '1.5 MB'], [15000000, '15 MB'], [2.7e11, '270 GB'], [5e15, '5000 TB']])
    test(`bytes: ${n} is "${want}"`, () => assert.equal(bytes(n), want))

test('color: six digits with or without #, more are cut, anything else is none', () => {
    assert.equal(color('ff8800'), '#ff8800')
    assert.equal(color('#FF8800cc'), '#FF8800')
    for (const v of [null, '', 'red', '#fff', 'x#ff8800']) assert.equal(color(v), null)
})

test('clock: 24 hours, seconds only when asked', () => {
    const at = new Date(2026, 0, 5, 0, 7, 9)
    assert.equal(clock(at), '00:07')
    assert.match(clock(at, true), /^00:07:09$/)
})

test('day: today, or the date, with its year when that is long ago', () => {
    const ago = (days) => { const d = new Date(); d.setDate(d.getDate() - days); return d / 1000 }
    assert.equal(day(ago(0)), 'today')
    assert.match(day(ago(1)), /^\d{1,2} \w+$/)
    assert.match(day(ago(400)), /^\d{1,2} \w+ \d\d$/)
})

test('filaments: OrcaSlicer writes JSON, others semicolons', () => {
    const want = [{ tool: 0, type: 'PLA', color: '#ff0000', grams: 5 }, { tool: 1, type: 'PETG', color: '#00ff00', grams: 7 }]
    const rest = { filament_colors: ['#ff0000', '#00ff00'], filament_weights: [5, 7] }
    assert.deepEqual(filaments({ filament_type: '["PLA","PETG"]', ...rest }), want)
    assert.deepEqual(filaments({ filament_type: 'PLA; PETG', ...rest }), want)
})

test('filaments: only the tools that the file uses', () => {
    const meta = { filament_type: 'PLA;PETG;ABS', filament_weights: [0, 7, 0] }
    assert.deepEqual(filaments(meta).map((f) => f.tool), [1], 'by weight')
    assert.deepEqual(filaments({ ...meta, referenced_tools: [0, 2] }).map((f) => f.tool), [0, 2], 'the list wins')
    assert.deepEqual(filaments({ filament_type: 'PLA;PETG', filament_weights: [9] }).map((f) => f.grams), [null, null], 'a sum is not the weight of one')
})

test('filaments: one type counts for all colours, and nothing known is nothing', () => {
    assert.deepEqual(filaments({ filament_type: 'ABS', filament_colors: ['#111111', '#222222'] }).map((f) => f.type), ['ABS', 'ABS'])
    assert.deepEqual(filaments({ filament_type: 'PLA', filament_weights: [12] }), [{ tool: 0, type: 'PLA', color: null, grams: 12 }])
    assert.deepEqual(filaments({}), [])
    assert.deepEqual(filaments(undefined), [])
})
