// The modules of the print page, on the six-tool printer as real Klipper reports it. See tests/moonraker.js.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from '../build.js'
import { keeps, text, toolchanger, visit as open } from './moonraker.js'
import { SIZES, sizes } from './sizes.js'

const { [process.env.BROWSER ?? 'chromium']: chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright')
const HOME = new URL('..', import.meta.url).pathname, out = join(mkdtempSync(join(tmpdir(), 'planar-')), 'dist')
const camera = readFileSync(join(HOME, 'tests/cam.jpg'))
let browser
before(async () => { build(join(HOME, 'planar.json'), out); browser = await chromium.launch() })
after(() => browser.close())
const visit = async (m, options) => { const p = await open(browser, out, m, { camera, ...options }); await text(p, '[data-panel="heat.main"]', '100.0°'); return p }
const idle = () => toolchanger({ printing: false })
const panel = (page, id) => page.locator(`[data-panel="${id}.main"]`)
const said = async (page, m, want) => { await page.waitForTimeout(120); assert.deepEqual(m.scripts().slice(-[want].flat().length), [want].flat()) }
const clean = (page) => assert.deepEqual([page.errors, page.logs], [[], []])

test('a running print: how far, when it is done, what each tool holds', async () => {
    const m = toolchanger(), page = await visit(m), p = panel(page, 'print')
    await text(page, '.big', '62%')
    await text(page, '.gauges', '74 / 120')
    await text(page, '.gauges', '182 mm/s')
    await text(page, '#sub', 'dock_brackets_x6_ABS_0.2mm_v12')
    assert.equal(await p.locator('.tool').count(), 6)
    assert.match(await p.locator('.tool[aria-pressed=true]').textContent(), /2245°ABS/)
    assert.equal(await p.locator('.right .part.gone').count(), 1)
    await page.waitForFunction(() => document.querySelector('.view img')?.naturalWidth > 0)
    m.set({ print_stats: { state: 'paused' }, display_status: { message: 'Filament ran out' } })
    await text(page, '.alarm', 'Filament ran out')
    await page.click('text=Resume')
    assert.equal(m.asked.at(-1)[0], 'printer.print.resume')
    clean(page)
})

test('cancel asks first, and names the printer and the file', async () => {
    const m = toolchanger(), page = await visit(m)
    await page.click('[aria-label="Cancel the print"]')
    await text(page, '.dlg h2', 'Cancel the print on one.test?')
    await text(page, '.dlg', 'dock_brackets_x6_ABS_0.2mm_v12, 62 % done')
    await page.click('.dlg >> text=Back')
    assert.ok(!m.asked.some(([a]) => a === 'printer.print.cancel'))
    await page.click('[aria-label="Cancel the print"]')
    await page.click('.dlg footer .bad')
    await page.waitForTimeout(100)
    assert.ok(m.asked.some(([a]) => a === 'printer.print.cancel'))
})

for (const [width, height] of [[1440, 810], [390, 844], [844, 390]]) test(`Stop works while a dialog is open, ${width}x${height}`, async () => {
    const m = toolchanger(), page = await visit(m, { width, height })
    await page.click('[data-panel="heat.main"] .name')
    await text(page, '.dlg h2', 'Temperatures')
    await page.click('#stop', { timeout: 10000 })
    assert.ok(m.asked.some(([a]) => a === 'printer.emergency_stop'))
    clean(page)
})

test('what would harm a print is off meanwhile, and says why', async () => {
    const m = toolchanger(), page = await visit(m)
    assert.equal(await page.locator('.heat >> text=Cool').isDisabled(), true)
    assert.equal(await page.locator('.heat >> text=Cool').getAttribute('title'), 'Cool: not during a print')
    m.set({ print_stats: { state: 'complete' } })
    await page.waitForFunction(() => !document.querySelector('.heat .btn:last-child').disabled)
    await page.click('.heat >> text=PLA')
    await said(page, m, ['SET_HEATER_TEMPERATURE HEATER=extruder2 TARGET=210', 'SET_HEATER_TEMPERATURE HEATER=heater_bed TARGET=60'])
})

test('a free printer says so, and a print that failed says why', async () => {
    const m = idle(), page = await visit(m)
    await text(page, '.big', 'Free')
    await text(page, '.facts', 'XYZ')
    m.tell('notify_gcode_response', '!! Move out of range')
    m.set({ print_stats: { state: 'cancelled', filename: 'a.gcode' } })
    await text(page, '.alarm', 'Move out of range')
    await page.click('#actions >> text=Again')
    await page.click('.dlg footer .primary')
    assert.deepEqual(m.asked.find(([a]) => a === 'printer.print.start'), ['printer.print.start', { filename: 'a.gcode' }])
})

test('a free printer has the panel to move and the newest files, a print brings back the other layout', async () => {
    const m = idle(), page = await visit(m), panels = () => page.$$eval('[data-panel]', (l) => l.map((e) => e.dataset.panel.split('.')[0]).sort().join())
    await text(page, '.recent', 'tool_dock')
    assert.equal(await panels(), 'fans,filament,heat,height,macros,move,print')
    assert.deepEqual(await page.locator('.recent .fname').allTextContents(), ['dock_brackets_x6', 'tool_dock', 'skirt_panels', 'a_long_name_that_says_much_about_the_part_and_ends_in_v12'])
    await page.click('.recent >> text=tool_dock')
    await text(page, '.dlg h2', 'tool_dock')
    await page.keyboard.press('Escape')
    await page.evaluate(() => { document.querySelector('[data-panel="heat.main"]').firstChild.mark = 1 })
    m.set({ print_stats: { state: 'printing', filename: 'a.gcode' } })
    await page.waitForSelector('[data-panel="console.main"]')
    assert.equal(await panels(), 'console,fans,heat,height,macros,print')
    assert.equal(await page.locator('.recent').count(), 0)
    // In a pause the head may move out of the way, but homing could hit the print.
    m.set({ print_stats: { state: 'paused' } })
    await page.waitForSelector('[data-panel="move.main"]')
    assert.equal(await page.getByLabel('Left', { exact: true }).isDisabled(), false)
    assert.equal(await page.getByLabel('Home all').isDisabled(), true)
    assert.equal(await page.evaluate(() => document.querySelector('[data-panel="heat.main"]').firstChild.mark), 1, 'panels are not started again')
    clean(page)
})

test('filament is fed and pulled with the nozzle in use, if it is warm', async () => {
    const m = idle()
    m.objects.configfile.settings.extruder2 = { ...m.objects.configfile.settings.extruder2, max_extrude_only_distance: 60 }
    m.objects.extruder2.can_extrude = true
    m.objects.extruder.can_extrude = false
    const page = await visit(m), feed = page.locator('.m-filament >> text=Feed'), wrap = (g) => `SAVE_GCODE_STATE NAME=_planar_feed\nM83\n${g}\nRESTORE_GCODE_STATE NAME=_planar_feed`
    await text(page, '.m-filament h2', 'Tool 2')
    await feed.click()
    await said(page, m, wrap('G1 E10 F300'))
    await page.getByLabel('Length', { exact: true }).selectOption('100')
    await page.click('.m-filament >> text=Pull')
    await said(page, m, wrap('G1 E-60 F300\nG1 E-40 F300'))
    m.set({ toolhead: { extruder: 'extruder' }, toolchanger: { tool_number: 0 } })
    await text(page, '.m-filament h2', 'Tool 0')
    assert.match(await page.locator('.m-filament button').first().getAttribute('title'), /too cold/)
    m.set({ toolhead: { extruder: 'extruder2' }, toolchanger: { tool_number: 2 }, print_stats: { state: 'paused', filename: 'a.gcode' } })
    await page.waitForFunction(() => !document.querySelector('.m-filament button').disabled)
    clean(page)
})

test('what is in a tool is said where the tool is', async () => {
    const m = keeps(idle(), [{ material: 'PLA', color: 'e5484d' }, {}, { material: 'ABS', color: '4b8df0' }, {}, {}, {}]), page = await visit(m)
    await text(page, '.m-filament .what', 'Tool 2: ABS')
    await page.click('.m-filament .what')
    await text(page, '.dlg h2', 'Filament in tool 2')
    await page.click('.dlg >> text=PETG')
    await page.getByLabel('Yellow').click()
    await page.click('.dlg >> text=Save')
    await said(page, m, 'SET_TOOL_FILAMENT T=2 MATERIAL=PETG COLOR=f0c02f')
    await text(page, '.m-filament .what', 'Tool 2: PETG')
    // From the tool itself, with a material that no chip has.
    await page.click('.tool >> nth=0')
    await text(page, '.dlg .what', 'PLA')
    await page.click('.dlg >> text=Change…')
    await page.getByLabel('Material', { exact: true }).fill('PLA Silk')
    await page.click('.dlg >> text=Save')
    await said(page, m, 'SET_TOOL_FILAMENT T=0 MATERIAL="PLA Silk" COLOR=e5484d')
    await text(page, '.dlg .what', 'PLA Silk')
    await page.click('.dlg >> text=Change…')
    await page.getByLabel('Nothing is in it').click()
    await said(page, m, 'SET_TOOL_FILAMENT T=0')
    clean(page)
})

test('Print… leads to the files, and is not there twice', async () => {
    const page = await visit(idle())
    await page.click('#actions >> text=Print…')
    await page.waitForSelector('.files')
    assert.equal(await page.locator('#actions >> text=Print…').isVisible(), false)
})

test('a target is typed in, and the printer has the last word', async () => {
    const m = toolchanger(), page = await visit(m), bed = page.getByLabel('Bed target')
    await bed.fill('70')
    m.set({ heater_bed: { target: 95 } })
    await page.waitForTimeout(80)
    assert.equal(await bed.inputValue(), '70', 'not under the fingers')
    await bed.press('Enter')
    await said(page, m, 'SET_HEATER_TEMPERATURE HEATER=heater_bed TARGET=70')
    await bed.fill('10')
    await bed.press('Escape')
    await said(page, m, 'SET_HEATER_TEMPERATURE HEATER=heater_bed TARGET=70')
})

test('a parked tool can be heated and, without a print, picked up', async () => {
    const m = toolchanger(), page = await visit(m)
    await page.click('.tool >> nth=3')
    await text(page, '.dlg h2', 'Tool 3')
    assert.equal(await page.locator('.dlg >> text=Pick it up').isDisabled(), true)
    await page.getByLabel('Target of tool 3').fill('200')
    await page.getByLabel('Target of tool 3').press('Enter')
    await said(page, m, 'SET_HEATER_TEMPERATURE HEATER=extruder3 TARGET=200')
    m.set({ print_stats: { state: 'complete' } })
    await page.click('.dlg >> text=Pick it up')
    await said(page, m, 'T3')
    await page.waitForFunction(() => !document.querySelector('.dlg'))
})

test('a part is skipped after a question', async () => {
    const m = toolchanger(), page = await visit(m)
    await page.click('.right .part >> nth=0')
    await text(page, '.dlg h2', 'Parts')
    await page.locator('.partlist .rw', { hasText: 'PART_0' }).locator('button').click()
    await page.click('.dlg >> text=Skip it')
    await said(page, m, 'EXCLUDE_OBJECT NAME=PART_0')
})

test('macros: parameters from their own text, and a warning during a print', async () => {
    const m = idle(), page = await visit(m)
    await page.click('.macp >> text=Load filament…')
    await text(page, '.dlg h2', 'Load filament')
    const first = page.locator('.dlg .field').first(), name = await first.getAttribute('name')
    await first.fill('230')
    await page.click('.dlg >> text=Run')
    await said(page, m, `LOAD_FILAMENT ${name}=230`)
    m.set({ print_stats: { state: 'printing' } })
    await page.click('.macp >> text=Prompt test')
    await text(page, '.dlg', 'A print is running')
    await page.click('.dlg >> text=Back')
    await said(page, m, `LOAD_FILAMENT ${name}=230`)
})

test('moving: relative, only homed axes, and not during a print', async () => {
    const m = idle(), page = await visit(m, { width: 390, height: 844 })
    await page.click('#tabs >> text=Move')
    await page.click('[aria-label="1 mm a step"]')
    await page.click('[aria-label="Left"]')
    await said(page, m, 'SAVE_GCODE_STATE NAME=_planar_move\nG91\nG1 X-1 F6000\nRESTORE_GCODE_STATE NAME=_planar_move')
    await page.click('[aria-label="Down"]')
    await said(page, m, 'SAVE_GCODE_STATE NAME=_planar_move\nG91\nG1 Z-1 F900\nRESTORE_GCODE_STATE NAME=_planar_move')
    m.set({ toolhead: { homed_axes: 'xy' } })
    await page.waitForFunction(() => document.querySelector('.pad .btn:nth-child(5)').title === 'Home Z first')
    m.set({ print_stats: { state: 'printing' } })
    await page.waitForFunction(() => [...document.querySelectorAll('.pad .btn')].every((b) => b.disabled))
})

test('the nozzle height is saved without a restart where Klipper can', async () => {
    const m = toolchanger()
    m.answers['printer.gcode.help'] = { Z_OFFSET_APPLY_PROBE: '', SAVE_CALIBRATION: '' }
    const page = await visit(m)
    await page.click('[data-panel="height.main"] >> text=+.005')
    await said(page, m, 'SET_GCODE_OFFSET Z_ADJUST=0.005 MOVE=1')
    await page.click('[aria-label="Save this height"]')
    await said(page, m, 'Z_OFFSET_APPLY_PROBE\nSAVE_CALIBRATION')
    await text(page, '#toasts', 'Saved')
    m.set({ gcode_move: { homing_origin: [0, 0, 0, 0] } })
    await page.waitForFunction(() => document.querySelector('[aria-label="Save this height"]').hidden)
})

test('and where it can not, never during a print', async () => {
    const m = toolchanger()
    m.answers['printer.gcode.help'] = { Z_OFFSET_APPLY_ENDSTOP: '', SAVE_CONFIG: '' }
    const page = await visit(m), before = m.scripts().length
    await page.click('[aria-label="Save this height"]')
    await text(page, '#toasts', 'only save with a restart')
    assert.equal(m.scripts().length, before)
    m.set({ print_stats: { state: 'complete' } })
    await page.click('[aria-label="Save this height"]')
    await page.click('.dlg >> text=Save and restart')
    await said(page, m, 'Z_OFFSET_APPLY_ENDSTOP\nSAVE_CONFIG')
})

test('fans: the one of the tool in use, and the rest behind a button', async () => {
    const m = toolchanger(), page = await visit(m), f = panel(page, 'fans')
    assert.deepEqual(await f.locator('output').allTextContents(), ['60%', '80%', '100%'])
    await f.getByLabel('Part fan').fill('0.3')
    await page.waitForTimeout(500)
    await said(page, m, 'SET_FAN_SPEED FAN=T2_partfan SPEED=0.3')
    m.set({ toolchanger: { tool_number: 0 }, 'fan_generic T0_partfan': { speed: 0.1 } })
    await text(page, '.fans', '10%')
    await f.getByLabel('All fans and lights').click()
    await page.getByRole('switch').first().click()
    await page.waitForTimeout(100)
    assert.match(m.scripts().at(-1), /^SET_PIN PIN=\w+ VALUE=1$/)
})

test('the console: past, answers, errors, own history', async () => {
    const m = toolchanger(), page = await visit(m), c = panel(page, 'console')
    await text(page, '.log', 'M104 T3 S150')
    await page.getByLabel('G-code', { exact: true }).fill('M117 hi')
    await page.keyboard.press('Enter')
    await said(page, m, 'M117 hi')
    m.tell('notify_gcode_response', '!! Unknown command')
    m.tell('notify_gcode_response', 'ok T0:20.0 /0.0')
    await text(page, '.log', 'Unknown command')
    assert.equal(await c.locator('.log .bad').count(), 1)
    assert.ok(!(await c.locator('.log').textContent()).includes('ok T0'))
    await page.keyboard.press('ArrowUp')
    assert.equal(await page.getByLabel('G-code', { exact: true }).inputValue(), 'M117 hi')
    await page.click('#pages >> text=Console')
    await text(page, '.help', 'BED_MESH_CLEAR')
    // The long list of commands must not push the input off the screen.
    const ask = await page.locator('.ask').boundingBox()
    assert.ok(ask.y + ask.height <= page.viewportSize().height, `the input ends at ${ask.y + ask.height}`)
    clean(page)
})

test('a camera that does not answer says so, and one that is gone leaves the map', async () => {
    const page = await visit(toolchanger(), { camera: null })
    await text(page, '.view', 'The camera does not answer')
    const m = toolchanger()
    m.answers['server.webcams.list'] = { webcams: [] }
    const none = await visit(m)
    await none.waitForSelector('.view > .map')
    assert.deepEqual(await none.locator('.views button').allTextContents(), ['Map', 'G-code'])
})

test('G-code from a macro name or a file name is text, not HTML', async () => {
    const m = toolchanger()
    m.objects.print_stats.filename = '<img src=x onerror=window.bad=1>.gcode'
    const page = await visit(m)
    // A line that comes before the console listens is in the history of a real Moonraker, but not of this one.
    await text(page, '.log', 'M104 T3')
    m.tell('notify_gcode_response', '<img src=x onerror=window.bad=1>')
    await text(page, '.log', '<img')
    await text(page, '#sub', '<img')
    assert.equal(await page.evaluate(() => window.bad), undefined)
})

test('nothing sticks out or overlaps, whatever the window', async () => {
    const phone = SIZES.filter((z) => { const [w, h] = z.split('x').map(Number); return w <= 760 || h <= 520 || (w <= 1100 && h > w) })
    const bad = await Promise.all([toolchanger(), idle()].map(async (m) => {
        const page = await visit(m), found = await sizes(page)
        for (const tab of ['Macros', 'Move', 'Height', 'Fans', 'Console']) {
            await page.setViewportSize({ width: 390, height: 844 })
            await page.click(`#tabs >> text=${tab}`)
            found.push(...await sizes(page, phone))
        }
        clean(page)
        return found
    }))
    assert.deepEqual(bad.flat(), [])
})

test('speed and limits, from the gauges and as a panel', async () => {
    const m = toolchanger()
    Object.assign(m.objects.configfile.settings.printer, { max_velocity: 300, max_accel: 3000 })
    m.answers['printer.gcode.help'].KEEP_PRESSURE_ADVANCE = ''
    m.objects.configfile.settings.extruder2.pressure_advance = 0
    const page = await visit(m)
    await page.click('.gauges')
    await page.waitForSelector('.dlg .lims')
    await page.fill('.dlg [aria-label="Acceleration"]', '5000')
    await page.keyboard.press('Enter')
    await page.fill('.dlg [aria-label="Pressure advance"]', '0.05')
    await page.keyboard.press('Enter')
    await page.fill('.dlg input.num[aria-label="Speed"]', '120')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(100)
    assert.deepEqual(m.scripts(), ['SET_VELOCITY_LIMIT ACCEL=5000', 'SET_PRESSURE_ADVANCE EXTRUDER=extruder2 ADVANCE=0.05', 'M220 S120'])
    m.set({ toolhead: { max_accel: 5000 }, extruder2: { pressure_advance: 0.05 }, gcode_move: { speed_factor: 1.2 } })
    await page.click('text=For git…')
    assert.equal(await page.inputValue('textarea'), '[printer]\nmax_accel: 5000\n\n[extruder2]\npressure_advance: 0.05')
    await page.keyboard.press('Escape')
    await page.click('text=Save advance')
    await page.waitForTimeout(100)
    assert.equal(m.scripts().at(-1), 'KEEP_PRESSURE_ADVANCE EXTRUDER=extruder2\nSAVE_CALIBRATION')
    await page.click('.dlg >> text=Reset')
    await page.waitForTimeout(100)
    assert.deepEqual(m.scripts().slice(-2), ['SET_VELOCITY_LIMIT ACCEL=3000', 'SET_PRESSURE_ADVANCE EXTRUDER=extruder2 ADVANCE=0'])
    assert.deepEqual(page.errors, [])
})

test('the limits panel fits in each of its sizes', async () => {
    const m = toolchanger(), page = await visit(m)
    for (const [w, h] of [[3, 4], [3, 5], [6, 3], [6, 4]]) {
        await page.evaluate(([w, h]) => localStorage.setItem('planar.layouts.one.test', JSON.stringify({ wide: [{ id: 'heat.main', x: 1, y: 9, w: 9, h: 4 }, { id: 'print.limits', x: 1, y: 1, w, h }], narrow: [{ id: 'heat.main', x: 1, y: 9, w: 8, h: 4 }, { id: 'print.limits', x: 1, y: 1, w: w === 3 ? 4 : 8, h }] })), [w, h])
        m.db = JSON.parse(await page.evaluate(() => localStorage.getItem('planar.layouts.one.test')))
        await page.reload()
        await page.waitForSelector('.limits .lim')
        assert.deepEqual(await sizes(page, ['1440x810', '1024x768', '1920x950']), [], `${w}x${h}`)
    }
})
