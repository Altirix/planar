// Filament units, with Happy Hare and with AFC.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../build.js'
import { lanes, text, toolchanger, visit } from './moonraker.js'
import { SIZES, sizes } from './sizes.js'

const { [process.env.BROWSER ?? 'chromium']: chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
const HOME = new URL('..', import.meta.url).pathname, dir = mkdtempSync(join(tmpdir(), 'planar-')), out = join(dir, 'dist')
let browser
before(async () => {
    const c = JSON.parse(readFileSync(join(HOME, 'planar.json')))
    c.modules = c.modules.map((m) => join(HOME, 'modules', m))
    // The panel takes the place of the temperatures.
    for (const l of ['wide', 'narrow', 'wide-free', 'narrow-free'].map((k) => c.layouts[k])) l.find((o) => o.id === 'heat.main').id = 'lanes.main'
    writeFileSync(join(dir, 'planar.json'), JSON.stringify(c))
    build(join(dir, 'planar.json'), out)
    browser = await chromium.launch()
})
after(() => browser.close())
const open = async (m, options) => { const p = await visit(browser, out, m, options); await p.waitForFunction(() => !document.querySelector('[aria-busy=true]')); return p }
const clean = (page) => assert.deepEqual([page.errors, page.logs], [[], []])
const sent = async (page, m, want) => { for (let i = 0; i < 40 && m.scripts().at(-1) !== want; i++) await page.waitForTimeout(50); assert.equal(m.scripts().at(-1), want) }
const lane = (n) => `.lane >> nth=${n}`

test('happy hare: two units, the lane in use, and how far the filament is', async () => {
    const m = lanes('mmu'), page = await open(m)
    await text(page, '.lanes h2', 'Gate 2')
    await text(page, '.lanes .ph', '43 / 118')
    await text(page, '.lanes .ph', '18% 31°')
    assert.equal(await page.locator('.unit').count(), 2)
    assert.equal(await page.getAttribute(lane(4), 'aria-label'), 'Gate 4: empty')
    assert.equal(await page.locator('.dot1.hit').count(), 2)
    m.set({ mmu: { gate: 3, action: 'Loading', filament_pos: 3, bowden_progress: 50, sensors: { mmu_shared_exit: true, toolhead: false } } })
    await text(page, '.lanes h2', 'Loading, Gate 3')
    const w = await page.evaluate(() => parseFloat(document.querySelector('.unit .run').style.width) + parseFloat(document.querySelector('.unit .run').style.left))
    assert.ok(w > 82 && w < 90, `it is in the tube: ${w}`)
    m.set({ mmu: { is_paused: true, reason_for_pause: 'Gate 3 did not reach <b>the</b> extruder' } })
    await text(page, '.lanes .alarm', 'did not reach <b>the</b>')
    clean(page)
})

test('nothing moves filament during a print, all of it does in a pause', async () => {
    const m = lanes('mmu'), page = await open(m)
    await page.click(lane(0))
    assert.ok(await page.isDisabled('.dlg >> text=Load'))
    m.set({ print_stats: { state: 'paused' } })
    await page.click('.dlg >> text=Load')
    await sent(page, m, 'MMU_UNLOAD\nMMU_SELECT GATE=0\nMMU_LOAD')
    await page.click(lane(2))
    assert.ok(!await page.isVisible('.dlg >> text=/^Load$/'))
    await page.click('.dlg >> text=Unload')
    await sent(page, m, 'MMU_UNLOAD')
    await page.click(lane(4))
    assert.ok(await page.isDisabled('.dlg >> text=Load'), 'it is empty')
    clean(page)
})

test('happy hare: tool, the lane that takes over, spool, own values', async () => {
    const m = lanes('mmu'), page = await open(m)
    await page.click(lane(0))
    await page.waitForSelector('.picks')
    assert.equal(await page.locator('.picks .btn[aria-pressed=true]').allTextContents().then((t) => t.join()), '0,Gate 3')
    await page.click('[aria-label="A file that asks for tool 5 gets this lane"]')
    await sent(page, m, 'MMU_TTG_MAP TOOL=5 GATE=0')
    await page.click('.dlg >> text=Pause')
    await sent(page, m, 'MMU_ENDLESS_SPOOL ENABLE=1 GROUPS=8,1,2,0,4,5,6,7')
    await page.click('[aria-label="Go on with Gate 2"]')
    await sent(page, m, 'MMU_ENDLESS_SPOOL ENABLE=1 GROUPS=2,1,2,0,4,5,6,7')
    await page.click('.dlg >> text=Spool…')
    await page.fill('[aria-label="Find a spool"]', 'maker night')
    assert.equal(await page.locator('.spool').count(), 1)
    await page.click('.spool')
    await sent(page, m, 'MMU_GATE_MAP GATE=0 SPOOLID=9')
    await page.click('.dlg >> text=Edit…')
    await page.fill('[name=material]', 'PLA Silk')
    await page.click('.dlg >> text=Save')
    await sent(page, m, 'MMU_GATE_MAP GATE=0 MATERIAL="PLA Silk" COLOR=4b8df0 WEIGHT=820 AVAILABLE=1')
    clean(page)
})

test('happy hare: the units and a filament that is stuck', async () => {
    const m = lanes('mmu', { printing: false }), page = await open(m)
    await page.click('[aria-label="More about the unit"]')
    await text(page, '.boxes', 'Box B')
    await page.click('.dlg >> text=Dry…')
    await page.fill('[name=h]', '4.5')
    await page.click('.dlg footer .primary >> text=/^Dry$/')
    await sent(page, m, 'MMU_HEATER UNIT=0 DRY=1 TEMP=50 TIMER=270')
    m.set({ mmu: { drying: [{ temp: 50, time: 270 }, null] } })
    await page.click('.dlg >> text=Stop drying')
    await sent(page, m, 'MMU_HEATER UNIT=0 STOP=1')
    await page.click('.dlg >> text=Check all lanes')
    await sent(page, m, 'MMU_CHECK_GATE ALL=1')
    await page.keyboard.press('Escape')
    m.set({ print_stats: { state: 'paused' }, mmu: { is_paused: true, reason_for_pause: 'Stuck in the tube', sensors: { mmu_shared_exit: true, toolhead: false }, filament_pos: 3 } })
    await page.click('.lanes >> text=Fix…')
    await text(page, '.dlg', 'It passed the hub, but not the sensor')
    await page.click('.dlg >> text=It is loaded')
    await sent(page, m, 'MMU_RECOVER LOADED=1')
    await page.click('.dlg footer .primary')
    await page.waitForFunction(() => !document.querySelector('.dlg'))
    assert.ok(m.asked.some(([a]) => a === 'printer.print.resume'))
    clean(page)
})

test('afc: lanes, commands and an error', async () => {
    const m = lanes('AFC', { printing: false }), page = await open(m)
    await text(page, '.lanes h2', 'Lane 2')
    await page.click(lane(0))
    await page.waitForSelector('.picks')
    assert.equal(await page.locator('.picks .btn[aria-pressed=true]').allTextContents().then((t) => t.join()), '0,Lane 2')
    await page.click('[aria-label="Go on with Lane 3"]')
    await sent(page, m, 'SET_RUNOUT LANE=lane1 RUNOUT=lane3')
    await page.click('.dlg .picks >> text=Pause')
    await sent(page, m, 'SET_RUNOUT LANE=lane1 RUNOUT=NONE')
    await page.click('.dlg >> text=Load')
    await sent(page, m, 'TOOL_UNLOAD\nTOOL_LOAD LANE=lane1')
    m.set({ AFC: { current_load: null, current_lane: 'lane3', current_state: 'Loading' }, 'AFC_hub Turtle_1': { state: false }, 'AFC_extruder extruder': { tool_start_status: false, tool_end_status: false } })
    await text(page, '.lanes h2', 'Loading, Lane 3')
    assert.equal(await page.locator('.dot1.hit').count(), 0)
    m.set({ AFC: { error_state: true, message: { message: 'lane3 did not reach the hub', type: 'error' } } })
    await page.click('.lanes >> text=Fix…')
    await page.click('.dlg >> text=Clear the error')
    await sent(page, m, 'RESET_FAILURE\nAFC_CLEAR_MESSAGE')
    clean(page)
})

for (const [kind, want] of [['mmu', 'MMU_TTG_MAP TOOL=0 GATE=2\nMMU_TTG_MAP TOOL=1 GATE=1'], ['AFC', 'SET_MAP LANE=lane2 MAP=T0\nSET_MAP LANE=lane3 MAP=T1']]) test(`before a print each colour gets a lane, ${kind}`, async () => {
    const m = lanes(kind, { printing: false }), page = await open(m, { hash: '#one.test/files.all' })
    m.answers['server.files.metadata'] = { filament_type: 'PLA;PETG', filament_colors: ['#e5484d', '#ffaa00'], filament_weights: [96, 140], estimated_time: 9000 }
    const dir = m.answers['server.files.get_directory']({ path: 'gcodes' })
    Object.assign(dir.files[0], m.answers['server.files.metadata'])
    m.answers['server.files.get_directory'] = dir
    await page.reload()
    await page.click('.list .rw:not(.dir) >> nth=0')
    await page.click('.pick .primary')
    await text(page, '.has.w', 'only 120 g left')
    assert.equal(await page.locator('.has').count(), 2)
    if (kind === 'AFC') {
        await page.selectOption('.has select >> nth=0', '2')
        await text(page, '.maps', 'holds PETG')
        await page.selectOption('.has select >> nth=0', '1')
    }
    await page.click('.dlg >> text=Print anyway')
    await page.waitForFunction(() => !document.querySelector('.dlg'))
    assert.equal(m.scripts().filter((s) => /MAP/.test(s)).at(-1), want)
    const names = m.asked.map(([a, p]) => p?.script === want ? 'map' : a)
    assert.ok(names.indexOf('map') < names.indexOf('printer.print.start'))
    clean(page)
})

test('a printer without a unit has no panel for it and loads nothing of it', async () => {
    const page = await open(toolchanger())
    assert.ok(!page.fetched.some((f) => /modules\/(lanes|spools)\//.test(f)), page.fetched.join())
    clean(page)
})

for (const kind of ['mmu', 'AFC']) for (const part of [0, 1]) test(`every window size, ${kind}, part ${part + 1}`, async () => {
    const m = lanes(kind), page = await open(m)
    m.set(kind === 'mmu' ? { mmu: { is_paused: true, reason_for_pause: 'Gate 3 did not reach the extruder after three tries' } } : { AFC: { current_state: 'Loading' } })
    const list = SIZES.filter((_, i) => i % 2 === part)
    if (part) await page.click(lane(0))
    assert.deepEqual((await sizes(page, list)).filter((t) => /lanes|dialogs|scrolls/.test(t)), [])
    clean(page)
})
