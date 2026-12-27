// More than one printer: the overview, the rings in the menu, and changing from one to the other.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../build.js'
import { small, text, toolchanger, visit } from './moonraker.js'
import { SIZES, sizes } from './sizes.js'

const { [process.env.BROWSER ?? 'chromium']: chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
const HERE = new URL('.', import.meta.url).pathname, dir = mkdtempSync(join(tmpdir(), 'planar-')), out = join(dir, 'dist'), many = join(dir, 'many')
const camera = readFileSync(join(HERE, 'cam.jpg'))
let browser
before(async () => {
    build(join(HERE, 'fleet.json'), out)
    const c = JSON.parse(readFileSync(join(HERE, 'fleet.json'), 'utf8'))
    c.modules = c.modules.map((m) => m.split('/').pop())
    c.printers.push(...['Trident', 'Mini A', 'Mini B', 'Mini C', 'Ender'].map((name, i) => ({ name, short: name, url: `http://m${i}.test` })))
    writeFileSync(join(dir, 'many.json'), JSON.stringify(c))
    build(join(dir, 'many.json'), many)
    browser = await chromium.launch()
})
after(() => browser.close())
const three = () => ({ two: small(), three: small({ state: 'paused' }) })
const HOME = '#/Voron%202.4/overview.all'
const open = async (others, options) => { const p = await visit(browser, out, toolchanger(), { hash: HOME, camera, others, ...options }); await text(p, '.tile:nth-child(1) .big', '62'); return p }
const clean = (page) => assert.deepEqual([page.errors, page.logs], [[], []])
const tile = (page, name) => page.locator('.tile', { has: page.locator(`.name >> text="${name}"`) })

test('each printer says what it does and what it needs', async () => {
    const o = three(), page = await open(o)
    await text(page, '.tile:nth-child(2) .big', 'Free')
    await text(page, '.tile:nth-child(3) .alarm', 'No filament')
    assert.equal(await tile(page, 'Voron 2.4').locator('.spool').count(), 6)
    assert.equal(await tile(page, 'Voron V0.2').locator('.pic img').getAttribute('src').then((s) => s.startsWith('http://two.test/')), true, 'its own camera')
    await page.waitForFunction(() => document.querySelectorAll('.ringed.needs').length === 1)
    o.three.set({ print_stats: { state: 'printing' }, 'filament_switch_sensor runout': { filament_detected: true } })
    await page.waitForFunction(() => document.querySelectorAll('.alarm:not([hidden])').length === 0)
    clean(page)
})

test('a button goes to its own printer, above all Stop', async () => {
    const o = three(), m = toolchanger(), page = await visit(browser, out, m, { hash: HOME, camera, others: o })
    await text(page, '.tile:nth-child(3) .big', 'Paused')
    assert.equal(await page.isVisible('#stop'), false, 'one Stop for all would be a guess')
    await page.click('[aria-label="Stop VIRTU E3 at once"]')
    await page.waitForTimeout(100)
    const stops = (x) => x.asked.filter(([a]) => a.includes('stop')).length
    assert.deepEqual([stops(m), stops(o.two), stops(o.three)], [0, 0, 1])
    await tile(page, 'VIRTU E3').locator('text=Resume').click()
    await tile(page, 'Voron 2.4').locator('text=Pause').click()
    await page.waitForTimeout(100)
    assert.ok(o.three.asked.some(([a]) => a === 'printer.print.resume') && m.asked.some(([a]) => a === 'printer.print.pause'))
    await page.click('[aria-label="Cancel the print on VIRTU E3"]')
    await text(page, '.dlg', 'cable_duct_long, ')
    await page.click('.dlg .bad')
    await page.waitForTimeout(100)
    assert.ok(o.three.asked.some(([a]) => a === 'printer.print.cancel') && !m.asked.some(([a]) => a === 'printer.print.cancel'))
    await tile(page, 'Voron V0.2').locator('text=Print…').click()
    await page.waitForURL('**/#/Voron%20V0.2/files.all')
    await page.waitForSelector('#stop')
    clean(page)
})

test('one that is off or down does not hold up the others', async () => {
    const o = three()
    o.two.refuse = true
    o.three.state = 'shutdown'
    const page = await open(o)
    await text(page, '.tile:nth-child(2) .big', 'No answer')
    await text(page, '.tile:nth-child(3) .big', 'Stopped')
    await text(page, '.tile:nth-child(3) .alarm', 'Lost the MCU')
    await tile(page, 'VIRTU E3').locator('text=Restart').click()
    await page.waitForTimeout(100)
    assert.ok(o.three.asked.some(([a]) => a === 'printer.firmware_restart'))
    assert.deepEqual(page.errors, [])
})

test('the day: what was printed, prints and waits', async () => {
    const m = toolchanger(), now = Date.now() / 1000, meta = { filament_weight_total: 40, filament_total: 1000, filament_colors: ['#3fb765'], filament_type: 'PLA' }, start = Math.max(new Date().setHours(0, 0, 1, 0) / 1000, now - 7200)
    m.answers['server.history.list'] = { jobs: [{ filename: 'good.gcode', status: 'completed', start_time: start, end_time: start + 600, print_duration: 3600, filament_used: 1000, metadata: meta }, { filename: 'bad.gcode', status: 'error', start_time: start + 700, end_time: start + 900, print_duration: 1800, filament_used: 500, metadata: meta }, { filename: 'now.gcode', status: 'in_progress', start_time: now, end_time: null, metadata: meta }] }
    const none = small()
    none.answers['server.history.list'] = { jobs: [] }
    const page = await visit(browser, out, m, { hash: HOME, camera, others: { two: none, three: none } })
    await text(page, '.tally', '1.5 h')
    assert.deepEqual(await page.locator('.tally b').allTextContents(), ['1', '1', '1.5 h', '60 g'])
    assert.equal(await page.locator('.lane:nth-child(1) .waits').count(), 3)
    assert.equal(await page.locator('.lane:nth-child(1) .bad').count(), 1)
    clean(page)
})

test('from one printer to the other and back, on the same connections', async () => {
    const o = three(), m = toolchanger(), page = await visit(browser, out, m, { hash: '#/Voron%202.4', camera, others: o })
    await text(page, '[data-panel="heat.main"]', '100.0°')
    await page.click('#printers >> text=Voron V0.2')
    await text(page, '[data-panel="heat.main"]', '23.0°')
    await page.click('#printers >> text=Voron 2.4')
    await text(page, '[data-panel="heat.main"]', '100.0°')
    await page.click('#printers >> text=Voron V0.2')
    await text(page, '[data-panel="heat.main"]', '23.0°')
    assert.deepEqual([m.sockets.length, o.two.sockets.length], [1, 1])
    // What happens on the printer that is not shown must not change the page.
    m.tell('notify_klippy_disconnected')
    await page.waitForTimeout(100)
    assert.equal(await page.isVisible('#halt'), false)
    await page.click('#stop')
    await page.waitForTimeout(100)
    assert.ok(o.two.asked.some(([a]) => a === 'printer.emergency_stop') && !m.asked.some(([a]) => a === 'printer.emergency_stop'))
    clean(page)
})

test('a single printer has no overview in its menu', async () => {
    const one = join(dir, 'one')
    build(join(HERE, '../planar.json'), one)
    const page = await visit(browser, one, toolchanger(), {})
    await text(page, '#pages', 'Machine')
    assert.ok(!(await page.textContent('#side')).includes('Overview'))
})

test('three printers fit every window', async () => assert.deepEqual(await sizes(await open(three()), SIZES), []))
test('eight printers too', async () => {
    const others = { ...three(), m0: small(), m1: small({ state: 'paused' }), m2: small(), m3: small(), m4: small() }
    const page = await visit(browser, many, toolchanger(), { hash: HOME, camera, others })
    await text(page, '.tile:nth-child(8) .big', 'Free')
    assert.deepEqual(await sizes(page, SIZES), [])
})
