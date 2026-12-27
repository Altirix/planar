// The Tune page: bed meshes, Shake&Tune's results, heaters and tools.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../build.js'
import { text, toolchanger, visit } from './moonraker.js'
import { SIZES, sizes } from './sizes.js'

const { [process.env.BROWSER ?? 'chromium']: chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
const HOME = new URL('..', import.meta.url).pathname, out = join(mkdtempSync(join(tmpdir(), 'planar-')), 'dist')
let browser
before(async () => { build(join(HOME, 'planar.json'), out); browser = await chromium.launch() })
after(() => browser.close())
const idle = () => {
    const m = toolchanger({ printing: false })
    for (const o of ['extruder', 'extruder1', 'heater_bed']) m.objects.configfile.settings[o] = { ...m.objects.configfile.settings[o], control: 'pid', pid_kp: 24.112, pid_ki: 1.402, pid_kd: 103.7 }
    return m
}
const tune = async (m, tab, options) => { const p = await visit(browser, out, m, { hash: '#one.test/tune.all', ...options }); await p.click(`.tabs >> text="${tab}"`); return p }
const clean = (page) => assert.deepEqual([page.errors, page.logs], [[], []])
const settle = (page) => page.waitForTimeout(150)

test('the bed: another mesh, measuring under a filament\'s name, renaming, deleting', async () => {
    const m = idle(), page = await tune(m, 'Bed')
    m.objects.toolhead.homed_axes = ''
    await text(page, '.huge', '.236')
    await page.click('.past >> text=textured')
    await page.click('.head .btn >> text=/^Use$/')
    await settle(page)
    assert.deepEqual(m.scripts(), ['BED_MESH_PROFILE LOAD=textured'])
    await page.click('text=Measure bed')
    await page.click('.dlg >> text=ABS')
    await page.click('.dlg footer .primary')
    await settle(page)
    assert.deepEqual(m.scripts().slice(1), ['BED_MESH_CALIBRATE PROFILE=abs', 'SAVE_CALIBRATION'])
    await page.click('.past >> text=default')
    await page.click('text=Rename')
    await page.fill('.dlg input', 'with space')
    await page.click('.dlg footer .primary')
    assert.ok(await page.isVisible('.dlg'), 'PRINT_START takes no spaces')
    await page.fill('.dlg input', 'pla')
    await page.click('.dlg footer .primary')
    await settle(page)
    assert.equal(m.scripts().at(-1), 'BED_MESH_PROFILE LOAD=default\nBED_MESH_PROFILE SAVE=pla\nBED_MESH_PROFILE REMOVE=default\nSAVE_CALIBRATION')
    clean(page)
})

test('without live_calibration, saving asks before it restarts', async () => {
    const m = idle()
    delete m.answers['printer.gcode.help'].SAVE_CALIBRATION
    const page = await tune(m, 'Bed')
    await page.click('[aria-label="Delete this mesh"]')
    await page.click('.dlg footer .bad')
    await text(page, '.dlg', 'can only save by restarting')
    await page.click('.dlg >> text=Back')
    await settle(page)
    assert.deepEqual(m.scripts(), [])
})

test('shapers: the best one is picked, another can be, and it is saved for its axis', async () => {
    const m = idle(), page = await tune(m, 'Shapers')
    await text(page, '.huge', 'MZV')
    await text(page, '.huge', '54.6 Hz')
    assert.equal(await page.locator('.past .rw').count(), 2)
    await page.click('.list >> text=/^EI$/')
    await text(page, '.huge', 'EI')
    await page.click('text=Use and save')
    await settle(page)
    assert.match(m.scripts().at(-1), /^SET_INPUT_SHAPER SHAPER_TYPE_X=ei SHAPER_FREQ_X=[\d.]+ DAMPING_RATIO_X=0\.0674\nKEEP_INPUT_SHAPER\nSAVE_CALIBRATION$/)
    await page.click('[aria-label="Axis Y"]')
    await text(page, '.both1', 'Nothing measured yet')
    // By now the page has let go of what only the bed reads.
    await page.waitForTimeout(3300)
    await page.click('text=Measure Y')
    await settle(page)
    assert.equal(m.scripts().at(-1), 'AXES_SHAPER_CALIBRATION AXIS=Y')
    // Its result shows up by itself.
    m.files['input_shaper/shaper_20261226_190000_Y.json'] = 'shaper'
    m.tell('notify_filelist_changed', { action: 'create_file', item: { root: 'config', path: 'x' } })
    await text(page, '.huge', 'MZV')
    clean(page)
})

test('belts and speeds, in words', async () => {
    const m = idle(), page = await tune(m, 'Belts')
    await text(page, '.head', '82%')
    await text(page, '.head', 'A is looser')
    await page.click('.tabs >> text=Speeds')
    await text(page, '.side', '10 to 60')
    await text(page, '.side', 'The motors ring at 136 Hz.')
    clean(page)
})

test('a heater: measured, used at once, and saved', async () => {
    const m = idle()
    m.answers['printer.gcode.script'] = ({ script }) => { if (script.startsWith('PID_CALIBRATE')) m.set({ configfile: { save_config_pending_items: { extruder1: { pid_kp: '25.870', pid_ki: '1.516', pid_kd: '110.4' } } } }); return 'ok' }
    const page = await tune(m, 'Heaters')
    await page.click('.bar .tabs >> text=T1')
    await text(page, '.side', '24.112')
    await page.click('.bar .primary')
    await page.fill('.dlg input', '245')
    await page.click('.dlg footer .primary')
    await text(page, '.side', '25.870')
    await settle(page)
    assert.deepEqual(m.scripts(), ['PID_CALIBRATE HEATER=extruder1 TARGET=245', 'SET_HEATER_PID HEATER=extruder1 KP=25.870 KI=1.516 KD=110.4\nSAVE_CALIBRATION'])
    clean(page)
})

test('tools: an offset is changed and saved', async () => {
    const m = idle(), page = await tune(m, 'Tools')
    await page.click('.rw.four >> nth=2')
    await page.click('text=Change…')
    await page.fill('.dlg input[name=y]', '0.05')
    await page.click('.dlg footer .primary')
    await settle(page)
    assert.deepEqual(m.scripts(), ['SET_TOOL_PARAMETER T=2 PARAMETER=gcode_y_offset VALUE=0.05\nSAVE_TOOL_PARAMETER T=2 PARAMETER=gcode_y_offset\nSAVE_CALIBRATION'])
    clean(page)
})

test('tools: measuring needs a nozzle sensor, levels first, and is saved after a look', async () => {
    const m = idle()
    m.answers['printer.gcode.help'] = { ...m.answers['printer.gcode.help'], CALIBRATE_ALL_OFFSETS: '' }
    const without = await tune(m, 'Tools')
    await without.waitForSelector('.rw.four')
    assert.equal(await without.locator('text=Measure tools').count(), 0)
    Object.assign(m.objects, { tools_calibrate: { last_result: [0, 0, 0] }, quad_gantry_level: { applied: false } })
    m.objects.toolhead.homed_axes = ''
    const page = await tune(m, 'Tools')
    assert.equal(await page.getByLabel('Save the measured offsets').isVisible(), false)
    await page.click('text=Measure tools')
    await page.click('.dlg footer .primary')
    await settle(page)
    assert.equal(m.scripts().at(-1), 'G28\nQUAD_GANTRY_LEVEL\nCALIBRATE_ALL_OFFSETS')
    m.set({ configfile: { save_config_pending_items: { 'tool T1': { gcode_x_offset: '0.12' } } } })
    await page.getByLabel('Save the measured offsets').click()
    await settle(page)
    assert.equal(m.scripts().at(-1), 'SAVE_CALIBRATION')
    clean(page)
})

test('nothing is measured during a print', async () => {
    const page = await tune(toolchanger(), 'Bed')
    await page.waitForSelector('.btn:disabled >> text=Measure bed')
    await page.click('.tabs >> text=Shapers')
    await page.waitForSelector('.bar .primary')
    await page.waitForSelector('.bar .primary:disabled')
})

for (const tab of ['Bed', 'Shapers', 'Belts', 'Speeds', 'Heaters', 'Tools']) test(`${tab}: nothing sticks out, is cut off or overlaps, at any size`, { timeout: 120000 }, async () => {
    const page = await tune(idle(), tab)
    await page.waitForSelector('.two')
    assert.deepEqual(await sizes(page, SIZES), [])
})
