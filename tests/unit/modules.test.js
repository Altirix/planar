// The module loader, core/modules.js: which modules a printer can use, and what they get. No page is needed for that.
import test, { afterEach, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createModules, fits } from '../../core/modules.js'

beforeEach(() => { mock.method(console, 'error', () => {}) })
afterEach(() => mock.restoreAll())

const entry = (manifest, script = {}) => ({ src: script, manifest: { name: 'Name', api: 1, ...manifest } })
function start(entries, { objects = [], components = [], status = {}, printing = false, commands = {}, ...options } = {}) {
    const ran = [], link = { objects, components, status, printing, url: 'http://one', state: 'ready', message: '', on() {}, watch() {}, run: async (s) => { ran.push(s) }, commands: async () => commands }
    return { ran, link, modules: createModules(entries, { link, printer: 'One', load: async (src) => { if (src instanceof Error) throw src; return src }, ...options }) }
}
// What a module gets, caught through a slot.
async function api(options, manifest = {}) {
    const s = start({ a: entry({ fills: { x: 'fill' }, ...manifest }, { fill: (planar) => planar }) }, options)
    return { ...s, planar: (await s.modules.slot('x', new AbortController().signal))[0].value }
}

test('fits: all of these, and any of those', () => {
    const have = ['toolhead', 'fan_generic a', 'history']
    assert.ok(fits(undefined, have))
    assert.ok(fits({ all: ['toolhead', 'fan_generic *'] }, have))
    assert.ok(!fits({ all: ['toolhead', 'mmu'] }, have))
    assert.ok(fits({ any: ['mmu', 'history'] }, have))
    assert.ok(!fits({ any: ['mmu', 'AFC'] }, have))
    assert.ok(!fits({ all: ['mmu'], any: ['history'] }, have))
})

test('panels: only of modules that this printer can use, with a name and an icon', () => {
    const { modules } = start({
        heat: entry({ name: 'Heat', icon: 'heat', panels: { main: { sizes: [[3, 3]] }, more: { name: 'More', icon: 'x', sizes: [[3, 3]] } } }),
        lanes: entry({ needs: { any: ['mmu'] }, panels: { main: {} } }),
        old: entry({ api: 0, panels: { main: {} } }),
    }, { objects: ['toolhead'] })
    assert.deepEqual(modules.panels().map((p) => [p.key, p.name, p.icon]), [['heat.main', 'Heat', 'heat'], ['heat.more', 'More', 'x']])
    assert.deepEqual(modules.panel('heat.more'), { id: 'heat', part: 'more', name: 'More', icon: 'x', sizes: [[3, 3]] })
    assert.equal(modules.panel('heat.gone'), undefined)
    assert.equal(modules.panel('gone.main'), undefined)
    assert.deepEqual(modules.pages(), [])
    assert.deepEqual(['heat', 'lanes', 'old', 'gone'].map(modules.usable), [true, false, false, false])
})

test('needs may name a Moonraker component', () => assert.ok(start({ a: entry({ needs: { all: ['spoolman'] } }) }, { components: ['spoolman'] }).modules.usable('a')))

test('a slot: what each filler gives, without those that fail, and the failure is known', async () => {
    const told = [], { modules } = start({
        good: entry({ fills: { x: 'fill' } }, { fill: (_, a, b) => a + b }),
        other: entry({ fills: { y: 'fill' } }, { fill: () => 'no' }),
        broken: entry({ fills: { x: 'fill' } }, { fill() { throw new Error('broken') } }),
        gone: entry({ fills: { x: 'fill' } }, new Error('404')),
        off: entry({ fills: { x: 'fill' }, needs: { all: ['mmu'] } }, { fill: () => 'no' }),
    }, { onChange: (id) => told.push(id) })
    assert.deepEqual(await modules.slot('x', new AbortController().signal, 1, 2), [{ module: 'good', value: 3 }])
    assert.deepEqual([...modules.failed].map(([id, e]) => [id, e.message]).sort(), [['broken', 'broken'], ['gone', '404']])
    assert.deepEqual(told.sort(), ['broken', 'gone'])
})

test('settings: those of the config over those of the module', async () => {
    const { planar } = await api({ settings: { a: { x: 2 }, b: { y: 9 } } }, { settings: { x: 1, y: 1 } })
    assert.deepEqual(planar.settings, { x: 2, y: 1 })
})

test('the address of a file and of its picture', async () => {
    const { planar } = await api()
    assert.equal(planar.file('a b/c#1.gcode'), 'http://one/server/files/gcodes/a%20b/c%231.gcode')
    const meta = { modified: 12.6, thumbnails: [{ width: 400, relative_path: '.thumbs/big.png' }, { width: 32, relative_path: '.thumbs/small.png' }] }
    assert.equal(planar.thumbnail('dir/c.gcode', meta, 32), 'http://one/server/files/gcodes/dir/.thumbs/small.png?13')
    assert.match(planar.thumbnail('c.gcode', meta, 100), /\.thumbs\/big\.png/)
    assert.match(planar.thumbnail('c.gcode', meta, 900), /big/, 'the biggest, if all are too small')
    assert.equal(planar.thumbnail('c.gcode', {}, 1), null)
    assert.equal(planar.thumbnail('c.gcode', null, 1), null)
})

test('what a tool holds, from its macro, however that is written', async () => {
    const { planar } = await api({ objects: ['gcode_macro T0', 'gcode_macro t1'], status: { 'gcode_macro T0': { color: 'ff0000', material: 'ABS', spool_id: 4 } } })
    assert.deepEqual(planar.holds(0), { color: '#ff0000', material: 'ABS', spool: 4 })
    assert.deepEqual(planar.holds(1), { color: null, material: '', spool: null })
    assert.deepEqual(planar.holds(2), { color: null, material: '', spool: null })
})

test('save: without a restart where the printer can, also during a print', async () => {
    const { planar, ran } = await api({ commands: { SAVE_CALIBRATION: '' }, printing: true })
    assert.equal(await planar.save('Z_OFFSET_APPLY_PROBE'), true)
    assert.equal(await planar.save(), true)
    assert.deepEqual(ran, ['Z_OFFSET_APPLY_PROBE\nSAVE_CALIBRATION', 'SAVE_CALIBRATION'])
})

test('save: with a restart never during a print', async () => {
    const { planar, ran } = await api({ commands: { SAVE_CONFIG: '' }, printing: true })
    await assert.rejects(planar.save('X'), /not during a print/)
    assert.deepEqual(ran, [])
})

test('badge: what the menu shows, until the part is gone', async () => {
    const told = [], end = new AbortController(), { modules } = start({ a: entry({ fills: { x: 'fill' } }, { fill: (planar) => planar }) }, { badge: (...a) => told.push(a) })
    const [{ value: planar }] = await modules.slot('x', end.signal)
    planar.badge('all', 2, 'why')
    end.abort()
    planar.badge('all', 3)
    assert.deepEqual(told, [['a.all', 2, 'why']])
})
