// The built page in Chromium, against a made-up Moonraker. Needs Playwright: PLAYWRIGHT=<path to it> if it is not found.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../build.js'
import { moonraker as printer, text, visit as open } from './moonraker.js'

const { [process.env.BROWSER ?? 'chromium']: chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
const HERE = new URL('.', import.meta.url).pathname
const out = join(mkdtempSync(join(tmpdir(), 'planar-')), 'dist')
let browser
before(async () => { build(join(HERE, 'planar.json'), out); browser = await chromium.launch() })
after(() => browser.close())

const OBJECTS = { webhooks: {}, extruder: { temperature: 25, target: 0 }, 'heater_generic bed2': { temperature: 30 }, toolhead: { position: [0, 0, 0] } }

const moonraker = (objects = OBJECTS) => printer(objects)
const visit = (m, options) => open(browser, out, m, { two: moonraker(), ...options })

test('shows the values, with the settings, and follows them', async () => {
    const m = moonraker(), page = await visit(m)
    await text(page, '#heat', 'extruder 25.00, heater_generic bed2 30.00')
    await text(page, '#extra', 'from the filler')
    m.tell('notify_status_update', { extruder: { temperature: 60 } }, 2)
    await text(page, '#heat', 'extruder 60.00')
    assert.equal(await page.locator('#heat').evaluate((e) => getComputedStyle(e).color), 'rgb(1, 2, 3)', 'its style works')
    assert.notEqual(await page.locator('#state').evaluate((e) => getComputedStyle(e).color), 'rgb(1, 2, 3)', 'and only there')
    assert.deepEqual(m.subscribed['heater_generic bed2'], ['temperature'])
    assert.ok(!('toolhead' in m.subscribed), 'asks for nothing that nobody shows')
    assert.deepEqual(page.errors, [])
})

test('a module this printer cannot use is never fetched', async () => {
    const page = await visit(moonraker())
    await text(page, '#heat', '25')
    assert.ok(!page.fetched.some((f) => f.includes('units')))
    assert.equal(await page.locator('#pages', { hasText: 'Lanes' }).count(), 0)
})

test('and one with a unit gets it', async () => {
    const page = await visit(moonraker({ ...OBJECTS, AFC: { lanes: [] } }))
    await text(page, '[data-panel="units.main"]', 'lanes')
    await page.click('#pages >> text=Lanes')
    await text(page, '#view', 'all lanes')
})

test('a panel that breaks takes down only itself, and can start again', async () => {
    const m = moonraker(), page = await visit(m)
    await text(page, '[data-panel="crash.start"]', 'Crash stopped')
    await text(page, '[data-panel="crash.late"]', 'fine 25')
    m.tell('notify_status_update', { extruder: { temperature: 120 } }, 2)
    await text(page, '[data-panel="crash.late"]', 'Crash stopped')
    await text(page, '#heat', 'extruder 120.00')
    m.tell('notify_status_update', { extruder: { temperature: 121 } }, 3)
    await text(page, '#heat', 'extruder 121.00')
    await page.evaluate(() => { window.fixed = true })
    await page.click('[data-panel="crash.late"] button')
    await text(page, '[data-panel="crash.late"]', 'fine 121')
    await page.click('#stop')
    assert.ok(m.asked.some(([a]) => a === 'printer.emergency_stop'))
})

test('a filler that breaks leaves the panel it fills alone', async () => {
    const page = await visit(moonraker(), { init: () => { window.badFiller = true } })
    await text(page, '#heat', '25')
    await page.waitForTimeout(100)
    assert.equal(await page.textContent('#extra'), '')
})

test('leaving a page ends what the panels asked for', async () => {
    const m = moonraker(), page = await visit(m)
    await text(page, '#heat', '25')
    await page.click('#pages >> text=Filler page')
    await page.click('text=Home')
    assert.deepEqual(m.asked.at(-1), ['printer.gcode.script', { script: 'G28' }])
    assert.equal(await page.evaluate(() => window.ended), 1)
    await page.click('#pages >> text=Print')
    await text(page, '#heat', '25')
})

test('the lost connection comes back with the values', async () => {
    const m = moonraker(), page = await visit(m)
    await text(page, '#heat', '25')
    m.objects.extruder.temperature = 77
    await m.sockets.at(-1).close()
    await text(page, '#state', 'Connecting')
    await text(page, '#heat', '77')
    assert.equal(await page.textContent('#state'), '')
})

test('Stop works without a socket', async () => {
    const m = moonraker()
    m.refuse = true
    const page = await visit(m)
    await page.waitForFunction(() => window.planar)
    await page.click('#stop')
    await page.waitForTimeout(100)
    assert.ok(m.asked.some(([a]) => a === 'http stop'))
})

test('Klipper that is down says why, and the page fills when it is up', async () => {
    const m = moonraker()
    m.state = 'shutdown'
    const page = await visit(m)
    await text(page, '#state', 'Klipper has shut down')
    await text(page, '#why', 'Lost the MCU')
    m.state = 'ready'
    m.tell('notify_klippy_ready')
    await text(page, '#heat', '25')
    m.state = 'disconnected'
    m.tell('notify_klippy_disconnected')
    await text(page, '#state', 'not running')
    m.state = 'ready'
    m.objects.extruder.temperature = 31
    m.tell('notify_klippy_ready')
    await text(page, '#heat', '31')
})

test('the second visit subscribes before it has the list of objects', async () => {
    const first = moonraker(), page = await visit(first)
    await text(page, '#heat', 'bed2')
    await page.waitForFunction(() => localStorage.getItem('planar.objects.http://one.test.read'))
    const m = moonraker(), again = await visit(m, { context: page.context() })
    await text(again, '#heat', 'bed2')
    await again.waitForTimeout(200)
    const asked = m.asked.filter(([a]) => a === 'printer.objects.subscribe')
    assert.equal(asked.length, 1, 'one request is enough')
    assert.ok('heater_generic bed2' in asked[0][1].objects)
})

test('what nobody reads any more is dropped after a moment', async () => {
    const m = moonraker(), page = await visit(m)
    await text(page, '#heat', '25')
    await page.click('#pages >> text=Filler page')
    await page.waitForTimeout(3300)
    assert.deepEqual(m.subscribed, {})
})

test('another printer, in the same page', async () => {
    const two = moonraker({ extruder: { temperature: 99 } }), m = moonraker(), page = await visit(m, { two })
    await text(page, '#heat', '25')
    await page.click('#printers >> text=two')
    await text(page, '#heat', 'extruder 99.00')
    assert.equal(await page.title(), 'two · Planar')
    const direct = await visit(moonraker(), { hash: '#/two', two: moonraker({ extruder: { temperature: 88 } }) })
    await text(direct, '#heat', 'extruder 88.00')
})

test('an own layout from the printer replaces the one from git', async () => {
    const m = moonraker()
    m.db = { wide: [{ id: 'heat.main', x: 1, y: 1, w: 3, h: 4 }, { id: 'gone.main', x: 4, y: 1, w: 3, h: 4 }] }
    const page = await visit(m)
    await page.waitForFunction(() => document.querySelectorAll('.panel').length === 1)
    await text(page, '#heat', '25')
})

test('a phone keeps the first panel, and gets tabs for the others', async () => {
    const page = await visit(moonraker(), { width: 390, height: 844 })
    await text(page, '#heat', '25')
    assert.deepEqual(await page.locator('#tabs .tabs button').allTextContents(), ['Crash'])
    await text(page, '.panel:last-child', 'fine 25')
})
