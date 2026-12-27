// What is known about macros, modules/macros/read.js.
import test from 'node:test'
import assert from 'node:assert/strict'
import { macros, same } from '../../modules/macros/read.js'
import { quote, title } from '../../core/ui.js'

const SETTINGS = { groups: [], names: {}, hidden: ['PAUSE'], whilePrinting: [] }
async function read(texts, { settings = {}, printing = false, pins = [], answer = {} } = {}) {
    const ran = [], questions = []
    const t = macros({
        settings: { ...SETTINGS, ...settings }, printing,
        objects: ['toolhead', ...Object.keys(texts).map((m) => 'gcode_macro ' + m)],
        config: async () => Object.fromEntries(Object.entries(texts).map(([m, c]) => ['gcode_macro ' + m.toLowerCase(), typeof c === 'string' ? { gcode: c } : c])),
        store: { get: () => pins }, run: async (line) => { ran.push(line) },
        ui: { title, quote, ask: async (name, options) => { questions.push({ name, ...options }); return answer } },
    })
    await t.load()
    return { t, ran, questions }
}

test('same: in the list, however it is written', () => {
    assert.ok(same(['Pause'], 'PAUSE'))
    assert.ok(!same(['PAUSE'], 'PAUSE_NOW'))
    assert.ok(!same([], 'x'))
})

test('the list: sorted as a person would, without tools, helpers and the hidden', async () => {
    const { t } = await read(Object.fromEntries(['STEP_10', 'STEP_2', '_HELPER', 'T0', 't11', 'pause', 'TEST', 'T0_CLEAN', 'CLEAN'].map((m) => [m, ''])))
    assert.deepEqual(t.list(), ['CLEAN', 'STEP_2', 'STEP_10', 'T0_CLEAN', 'TEST'])
    assert.equal(t.every().length, 9)
})

test('the name and the text of a macro', async () => {
    const { t } = await read({ LOAD_FILAMENT: { description: 'Feeds it in' }, B_SIDE: { description: 'G-Code macro' }, C: '' }, { settings: { names: { LOAD_FILAMENT: 'Load', b_side: 'x' } } })
    assert.deepEqual(['LOAD_FILAMENT', 'load_filament', 'B_SIDE'].map(t.name), ['Load', 'Load', 'B side'])
    assert.deepEqual(['LOAD_FILAMENT', 'B_SIDE', 'C', 'GONE'].map(t.text), ['Feeds it in', '', '', ''])
})

test('parameters: from the text of the macro, with their defaults', async () => {
    const { t } = await read({ A: `
        {% set t = params.TEMP|default(200)|int %}
        {% set m = params.material | default('PLA Silk') %}
        {% set n = params.NAME|default("x") %}
        {% if params.FORCE %}{% endif %}
        {% set again = params.Temp|default(9) %}
        {% set late = params.LATE %}{{ params.LATE|default(3) }}` })
    assert.deepEqual([...t.parameters('A')], [['TEMP', '200'], ['MATERIAL', 'PLA Silk'], ['NAME', 'x'], ['FORCE', ''], ['LATE', '3']])
    assert.equal(t.parameters('GONE').size, 0)
})

test('calls: other macros at the start of a line, once each, not itself', async () => {
    const { t } = await read({ A: 'G28\nCLEAN X=1\n{% if x %}  heat_up{% endif %}\n{% if y %}{% set z = 1 %} CLEAN\nM117 PARK\nA\n_HELP', CLEAN: '', HEAT_UP: '', PARK: '', _HELP: '' })
    assert.deepEqual(t.calls('A'), ['CLEAN', 'HEAT_UP', '_HELP'])
    assert.deepEqual(t.calls('PARK'), [])
})

test('groups: in the order of git, without what is not there, and the rest', async () => {
    const texts = { A: '', B: '', C: '', PAUSE: '' }
    const { t } = await read(texts, { settings: { groups: [{ name: 'Two', macros: ['c', 'GONE', 'A'] }, { name: 'Empty', macros: ['GONE'] }] }, pins: ['B', 'GONE'] })
    const { pins, sets, rest, list } = t.sets()
    assert.deepEqual(sets, [{ id: 'Two', name: 'Two', list: ['C', 'A'] }])
    assert.deepEqual([rest, list], [['B'], ['A', 'B', 'C']])
    assert.deepEqual(pins, { id: 'Pinned', name: 'Pinned', list: ['B'] })
    assert.equal((await read(texts)).t.sets().pins, null)
})

test('the line that runs: values in quotes when they need it, empty ones left out', async () => {
    const { t } = await read({})
    assert.equal(t.line('A', { TEMP: '200', NAME: 'two words', NONE: '' }), 'A TEMP=200 NAME="two words"')
    assert.equal(t.line('A', {}), 'A')
})

test('run: one that asks for nothing runs at once', async () => {
    const { t, ran, questions } = await read({ A: 'G28' })
    await t.run('A')
    assert.deepEqual([ran, questions], [['A'], []])
})

test('run: it asks for parameters, and "Back" runs nothing', async () => {
    const texts = { A: { gcode: 'M104 S{params.TEMP|default(200)}', description: 'Heats' } }
    const { t, ran, questions } = await read(texts, { answer: { TEMP: '210' } })
    await t.run('A')
    assert.deepEqual(ran, ['A TEMP=210'])
    assert.deepEqual(questions, [{ name: 'A', text: 'Heats', ok: 'Run', icon: 'play', danger: false, fields: [{ name: 'TEMP', label: 'Temp', placeholder: '200' }] }])
    const back = await read(texts, { answer: null })
    await back.t.run('A')
    assert.deepEqual(back.ran, [])
    const given = await read(texts)
    await given.t.run('A', { TEMP: '5' })
    assert.deepEqual([given.ran, given.questions], [['A TEMP=5'], []], 'with values there is nothing to ask')
})

test('run: during a print it warns, but not for those that may', async () => {
    const texts = { A: 'G28', LIGHT: '' }, more = { printing: true, settings: { whilePrinting: ['light'] } }
    const { t, ran, questions } = await read(texts, more)
    await t.run('LIGHT')
    assert.deepEqual([ran, questions], [['LIGHT'], []])
    await t.run('A', { X: '1' })
    assert.deepEqual([questions[0].ok, questions[0].danger, questions[0].text], ['Run it anyway', true, 'A print is running, and this macro can disturb it.'])
    assert.deepEqual(ran, ['LIGHT', 'A X=1'], 'the values that were given stay')
    const back = await read(texts, { ...more, answer: null })
    await back.t.run('A', { X: '1' })
    assert.deepEqual(back.ran, [])
})
