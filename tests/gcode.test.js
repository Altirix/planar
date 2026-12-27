// Reading and drawing G-code.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../build.js'
import { parser } from '../modules/gcode/parse.js'
import { box, text, toolchanger, visit } from './moonraker.js'
import { SIZES, sizes } from './sizes.js'

const { [process.env.BROWSER ?? 'chromium']: chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
const HOME = new URL('..', import.meta.url).pathname, out = join(mkdtempSync(join(tmpdir(), 'planar-')), 'dist'), FILE = 'dock_brackets_x6_ABS_0.2mm_v12.gcode'
let browser
before(async () => { build(join(HOME, 'planar.json'), out); browser = await chromium.launch() })
after(() => browser.close())
const clean = (page) => assert.deepEqual([page.errors, page.logs.filter((t) => !/willReadFrequently/.test(t))], [[], []])
const read = (code, piece = 1e9) => { const p = parser(), b = new TextEncoder().encode(code); for (let i = 0; i < b.length; i += piece) p.push(b.subarray(i, i + piece)); return p.end() }
const open = async (code, options = {}, hash = '#one.test/gcode.all') => { const m = toolchanger(options); m.gcode = { [FILE]: code, 'dock_brackets_x6.gcode': code }; const page = await visit(browser, out, m, { hash }); page.setDefaultTimeout(8000); return [m, page] }

test('layers, kinds, tools, and the same in small pieces', () => {
    const a = read(box()), b = read(box(), 37)
    assert.equal(a.layers.length, 40)
    assert.deepEqual([a.layers[0].z, a.layers[39].z].map((z) => +z.toFixed(2)), [0.2, 8])
    assert.deepEqual([a.layers[19].tool, a.layers[20].tool], [0, 1])
    assert.deepEqual(b, a)
    assert.deepEqual(a.box.map(Math.round), [100, 100, 160, 140])
    const kinds = new Set(a.points.kind)
    assert.deepEqual([...kinds].sort(), [0, 1, 5])
    // The arc ends where it should and stays on its circle.
    const { x, y, kind } = a.points
    let on = 0
    for (let i = 0; i < a.count; i++) if (kind[i] === 0 && x[i] > 150.01 && y[i] > 130.01) { on++; assert.ok(Math.abs(Math.hypot(x[i] - 150, y[i] - 130) - 10) < 0.01) }
    assert.ok(on > 10)
})

test('other slicers: absolute filament, relative moves, Cura and no marks at all', () => {
    const cura = read('M82\nG92 E0\n;LAYER:0\n;TYPE:WALL-OUTER\nG1 F1800 X10 Y0 Z0.2 E1\nG1 X20 E2\n;LAYER:1\n;TYPE:FILL\nG1 Z0.4\nG1 X10 E3\nG1 X0 E2.5\n')
    assert.deepEqual(cura.layers.map((l) => l.mm), [20, 10])
    assert.equal(cura.points.kind.at(-1), 5, 'pulling back is no printing')
    const bare = read('M83\nG1 Z0.2\nG1 X10 E1\nG1 Z0.6\nG1 X0\nG1 Z0.4\nG1 X10 E1\nG91\nG1 X5 E1\nG90\n')
    assert.deepEqual(bare.layers.map((l) => [+l.z.toFixed(1), l.mm]), [[0.2, 10], [0.4, 15]])
    assert.equal(read('M83\nG1 X10 E1 F6000').layers.length, 1, 'no new line at the end')
    assert.equal(read('; nothing\nG28\n').layers.length, 0)
})

test('the page follows the print, and lets go when a layer is picked', async () => {
    const code = box(), [m, page] = await open(code), byte = (l) => code.indexOf(`CURRENT_LAYER=${l}\n`) + 200
    m.set({ virtual_sdcard: { file_position: byte(12) } })
    await text(page, '.facts h2', 'Layer 12 of 40')
    m.set({ virtual_sdcard: { file_position: byte(25) } })
    await text(page, '.facts h2', 'Layer 25')
    assert.equal(await page.getAttribute('.btn:has-text("Follow")', 'aria-pressed'), 'true')
    await page.focus('.pick')
    await page.keyboard.press('ArrowUp')
    await text(page, '.facts h2', 'Layer 26')
    m.set({ virtual_sdcard: { file_position: byte(30) } })
    await page.waitForTimeout(200)
    await text(page, '.facts h2', 'Layer 26')
    await text(page, '.legend', 'Walls')
    await page.click('text=Speed')
    await text(page, '.legend', '250 mm/s')
    await page.click('.gpage .tabs >> text=Tool')
    await text(page, '.legend', 'Tool 1')
    await page.click('[aria-label="Play the layer"]')
    await page.waitForFunction(() => document.querySelector('.time input').value > 0.2)
    await page.click('[aria-label="Stop playing"]')
    await page.click('text=Follow')
    await text(page, '.facts h2', 'Layer 30')
    clean(page)
})

test('something is drawn, and turning it draws something else', async () => {
    const [, page] = await open(box(), { printing: false }, '')
    await page.evaluate(() => { location.hash = '#/one.test/files.all' })
    await page.click('.list .rw:not(.dir) >> nth=0')
    await page.click('[aria-label=More]')
    await page.click('text=See the G-code')
    await text(page, '.facts h2', 'Layer 40 of 40')
    const picture = () => page.evaluate(() => { const c = document.querySelector('.pic canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, s = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { n++; s += i * d[i] % 997 } return [n, s] })
    await page.waitForTimeout(200)
    const a = await picture()
    assert.ok(a[0] > 3000, `${a[0]} pixels`)
    const b = await page.locator('.pic canvas').boundingBox()
    await page.mouse.move(b.x + 200, b.y + 200); await page.mouse.down(); await page.mouse.move(b.x + 330, b.y + 240, { steps: 4 }); await page.mouse.up()
    await page.waitForTimeout(400)
    assert.notDeepEqual(await picture(), a)
    clean(page)
})

test('a big file waits for a word, a lost one says so, and a pause after a layer', async () => {
    const [m, page] = await open(box(), { printing: true }, '')
    const small = m.answers['server.files.metadata']
    m.answers['server.files.metadata'] = (p) => ({ ...small(p), size: 9e7 })
    m.answers['printer.gcode.help'].SET_PAUSE_AT_LAYER = ''
    m.objects['gcode_macro SET_PRINT_STATS_INFO'] = { pause_at_layer: { enable: false, layer: 0 } }
    delete m.gcode
    await page.reload()
    await page.evaluate(() => { location.hash = '#/one.test/gcode.all' })
    await text(page, '.note', '90 MB to read')
    await page.click('text=Read it')
    await text(page, '.note', 'The file is gone')
    m.gcode = { [FILE]: box(100) }
    await page.click('text=Try again')
    await page.waitForSelector('.facts h2')
    await page.fill('.pick', '100')
    await page.click('text=After layer 100')
    await page.waitForTimeout(100)
    assert.equal(m.scripts().at(-1), 'SET_PAUSE_AT_LAYER ENABLE=1 LAYER=100')
    m.set({ 'gcode_macro SET_PRINT_STATS_INFO': { pause_at_layer: { enable: true, layer: 100 } } })
    await page.click('[aria-label="Don\'t pause there"]')
    await page.waitForTimeout(100)
    assert.equal(m.scripts().at(-1), 'SET_PAUSE_AT_LAYER ENABLE=0')
})

test('the tab next to the camera, and nothing fetched before it is opened', async () => {
    const [, page] = await open(box(), {}, '')
    await page.waitForSelector('.views >> text=G-code')
    assert.ok(!page.fetched.some((f) => /gcode\/(viewer|page|worker)|gcodes\/.*\.gcode$/.test(f)))
    await page.click('.views >> text=G-code')
    await page.waitForSelector('.m-gcode .note', { state: 'hidden' })
    await page.click('.views >> text=Map')
    assert.equal(await page.locator('.m-gcode').count(), 0)
    clean(page)
})

for (const part of [0, 1]) test(`every window size, part ${part + 1}`, async () => {
    const [m, page] = await open(box())
    m.set({ virtual_sdcard: { file_position: 6000 } })
    await page.waitForSelector('.facts h2', { state: 'attached' })
    assert.deepEqual(await sizes(page, SIZES.filter((_, i) => i % 2 === part)), [])
    clean(page)
})
