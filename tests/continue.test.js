// Going on with a print after a crash.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../build.js'
import { interrupted, text, toolchanger, visit } from './moonraker.js'
import { SIZES, sizes } from './sizes.js'

const { [process.env.BROWSER ?? 'chromium']: chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
const HOME = new URL('..', import.meta.url).pathname, out = join(mkdtempSync(join(tmpdir(), 'planar-')), 'dist')
let browser
before(async () => { build(join(HOME, 'planar.json'), out); browser = await chromium.launch() })
const fast = (page) => { page.setDefaultTimeout(5000); return page }
after(() => browser.close())
const clean = (page) => assert.deepEqual([page.errors, page.logs], [[], []])
const offer = '#actions .btn:has-text("Continue")', next = '.dlg footer .primary:visible'
const warm = (m) => m.set({ heater_bed: { temperature: 99.6 }, extruder2: { temperature: 149 } })
const to = async (page, m, n) => {
    await page.click(offer)
    if (n > 0) { await page.click(next); await text(page, '.steps [aria-current]', 'Heat') }
    if (n > 1) { await page.click(next); warm(m); await page.click('.dlg footer >> text=Next'); await text(page, '.steps [aria-current]', 'Place') }
    if (n > 2) { await page.click(next); await page.waitForSelector('.dlg >> text=It is there') }
    if (n > 3) { await page.click(next); await text(page, '.steps [aria-current]', 'Go') }
}

test('all four steps, in their order', async () => {
    const m = interrupted(), page = fast(await visit(browser, out, m))
    await page.click(offer)
    await text(page, '.dlg', 'dock_brackets_x6_ABS')
    await page.click('.dlg >> text=After a whole layer')
    await page.click('[aria-label="One layer lower"]')
    await page.click(next)
    await text(page, '.dlg', 'The bed cooled to 71°')
    await page.click(next)
    await page.waitForSelector('.dlg footer .primary:has-text("Next"):visible')
    assert.ok(await page.isDisabled('.dlg footer .primary:has-text("Next")'), 'nothing moves while the nozzle may stick')
    warm(m)
    await page.click('.dlg footer .primary:has-text("Next"):not(:disabled)')
    await page.click('.picks >> text=25')
    await page.click('.dlg >> text=Home X and Y >> visible=true')
    await text(page, '.say .big1', '10.00')
    assert.ok(await page.isDisabled('[aria-label="Down 10 mm"]') && !await page.isDisabled('[aria-label="Down 1 mm"]'))
    m.set({ gcode_move: { gcode_position: [140, 210, 17.2, 0] } })
    await page.waitForSelector('[aria-label="Down 1 mm"]:disabled')
    await page.click('[aria-label="Down 0.1 mm"]')
    await page.click('.dlg >> text=It is there')
    await text(page, '.sum', 'layer 73, 14.80 mm')
    await text(page, '.sum', '245°')
    await page.click('.picks >> text=Prime first')
    await page.click(next)
    await page.waitForFunction(() => !document.querySelector('.dlg'))
    assert.deepEqual(m.scripts(), ['CONTINUE_AT LAYER=72', 'SET_HEATER_TEMPERATURE HEATER=heater_bed TARGET=100\nSET_HEATER_TEMPERATURE HEATER=extruder2 TARGET=150', 'CONTINUE_PLACE LIFT=25',
        'SAVE_GCODE_STATE NAME=planar\nG91\nG1 Z-0.1 F300\nRESTORE_GCODE_STATE NAME=planar', 'CONTINUE_PRINT PRIME=0 SLOW=1'])
    await page.waitForSelector(offer, { state: 'hidden' })
    clean(page)
})

test('losing the place goes back to it', async () => {
    const m = interrupted(), page = fast(await visit(browser, out, m))
    await to(page, m, 4)
    m.set({ print_progress: { continue: { ...m.objects.print_progress.continue, placed: false } } })
    await page.waitForSelector('.dlg >> text=Home X and Y >> visible=true')
    assert.ok(!m.scripts().some((s) => s.startsWith('CONTINUE_PRINT')))
    clean(page)
})

test('a changed file, a crash halfway, and forgetting it', async () => {
    const m = interrupted(), page = fast(await visit(browser, out, m))
    m.broken = true
    await page.click(offer)
    await page.click(next)
    await text(page, '#toasts', 'The file has changed')
    assert.equal(await page.textContent('.steps [aria-current]'), 'Where')
    m.broken = false
    await page.click(next)
    await text(page, '.steps [aria-current]', 'Heat')
    m.state = 'shutdown'
    m.tell('notify_klippy_shutdown')
    await page.waitForFunction(() => !document.querySelector('.dlg'))
    await page.waitForSelector(offer, { state: 'hidden' })
    m.state = 'ready'
    m.tell('notify_klippy_ready')
    await page.click(offer)
    await page.click('.dlg >> text=Forget this print')
    await page.click('.dlg footer .bad')
    await page.waitForSelector(offer, { state: 'hidden' })
    assert.equal(m.scripts().at(-1), 'CLEAR_INTERRUPTED_PRINT')
    assert.deepEqual(page.errors, [])
})

test('no button without something to continue, during a print, or with a klipper-config that can\'t', async () => {
    const old = interrupted(), busy = interrupted()
    delete old.answers['printer.gcode.help'].CONTINUE_PRINT
    busy.objects.print_stats.state = 'printing'
    const none = interrupted()
    none.objects.print_progress.interrupted = null
    for (const m of [old, busy, none, toolchanger()]) {
        const page = fast(await visit(browser, out, m))
        await page.waitForFunction(() => !document.querySelector('[aria-busy=true]'))
        await page.waitForTimeout(200)
        assert.equal(await page.locator(offer).filter({ visible: true }).count(), 0)
        clean(page)
        await page.close()
    }
})

for (const n of [0, 1, 2, 3, 4]) test(`every window size, step ${n}`, async () => {
    const m = interrupted(), page = fast(await visit(browser, out, m))
    await to(page, m, n)
    assert.deepEqual((await sizes(page, SIZES, 30)).filter((t) => /dialogs|dlg|scrolls|Continue/.test(t)), [])
    if (process.env.LOOK) for (const [w, h] of [[1440, 810], [390, 844]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(200); await page.screenshot({ path: `${process.env.LOOK}/cont-${n}-${w}.png` }) }
    clean(page)
})
