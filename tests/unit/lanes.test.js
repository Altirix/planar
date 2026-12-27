// Filament units, modules/lanes/model.js: two kinds, one picture.
import test from 'node:test'
import assert from 'node:assert/strict'
import { read } from '../../modules/lanes/model.js'
import { quote } from '../../core/ui.js'
import { lanes } from '../moonraker.js'

const mmu = (more = {}, rest = {}) => { const o = lanes('mmu').objects; return read({ ...o, ...rest, mmu: { ...o.mmu, ...more } }) }
const afc = (more = {}, change = (_o) => {}) => { const o = lanes('AFC').objects; change(o); return read({ ...o, AFC: { ...o.AFC, ...more } }) }

test('a printer without a unit has no picture', () => assert.equal(read({ toolhead: {} }), null))

test('happy hare: what is in each gate', () => {
    const u = mmu()
    assert.deepEqual(u.lanes[0], { id: 0, name: 'Gate 0', color: '#4b8df0', material: 'PLA', weight: 820, full: 1000, spool: 3, state: 'ready', tools: [0], partner: 3 })
    assert.deepEqual(u.lanes[4], { id: 4, name: 'Gate 4', color: null, material: '', weight: null, full: null, spool: null, state: 'empty', tools: [4], partner: null })
    assert.equal(u.lanes[5].state, 'unknown')
    assert.equal(u.lanes[7].color, '#ffa600', 'a colour by its name comes from the numbers')
})

test('happy hare: a gate keeps every tool that is sent to it', () => {
    assert.deepEqual(mmu({ ttg_map: [1, 1, 2, 0] }).lanes.slice(0, 3).map((l) => l.tools), [[3], [0, 1], [2]])
})

test('happy hare: the next gate of the same group takes over, around the end', () => {
    const partners = (more) => mmu({ endless_spool_groups: [0, 1, 0, 1, 0, 5, 6, 7], ...more }).lanes.map((l) => l.partner)
    assert.deepEqual(partners({}), [2, 3, 4, 1, 0, null, null, null])
    assert.deepEqual(partners({ endless_spool_enabled: 0 }), Array(8).fill(null))
})

test('happy hare: its units, their heater and air', () => {
    const [a, b] = mmu({ drying: [{ time: 5 }, null] }).units
    assert.deepEqual([a.name, a.lanes.map((l) => l.id), a.dry, a.air], ['Box A', [0, 1, 2, 3], { on: { time: 5 }, heater: 'heater_generic box_a' }, 'temperature_sensor box_a'])
    assert.deepEqual([b.name, b.lanes.map((l) => l.id), b.dry, b.air], ['Box B', [4, 5, 6, 7], null, null])
    const one = mmu({}, { mmu_machine: undefined }).units
    assert.deepEqual([one.length, one[0].name, one[0].lanes.length], [1, 'Unit', 8])
})

test('happy hare: which gate is in use, and how far the filament is', () => {
    const at = (more) => { const { active, bypass, reach, loaded } = mmu(more); return { active, bypass, reach, loaded } }
    assert.deepEqual(at({}), { active: 2, bypass: false, reach: 1, loaded: true })
    assert.deepEqual(at({ gate: 0, filament_pos: 0 }), { active: 0, bypass: false, reach: 0, loaded: false })
    assert.deepEqual(at({ gate: -2, filament_pos: 0 }), { active: null, bypass: true, reach: 0, loaded: false })
    assert.deepEqual(at({ gate: -1, filament_pos: -1 }), { active: null, bypass: false, reach: 0.4, loaded: true }, 'not known where: it may be in')
    assert.equal(at({ filament_pos: 3, bowden_progress: 50 }).reach, 0.55)
    assert.equal(at({ filament_pos: 3, bowden_progress: -1 }).reach, 0.55)
    assert.equal(at({ filament_pos: 42 }).reach, 0)
})

test('happy hare: sensors, whatever the version calls them', () => {
    const sensors = (s) => mmu({ sensors: s }).sensors
    assert.deepEqual(sensors({ mmu_shared_exit: false, toolhead: true, extruder: false }), [false, true])
    assert.deepEqual(sensors({ mmu_gate: true, extruder: false }), [true, false])
    assert.deepEqual(sensors({ mmu_gate: null, toolhead: null }), [null, null])
})

test('happy hare: what it does, how many changes, and why it stopped', () => {
    assert.equal(mmu({ action: 'Exiting Ext' }).action, 'Unloading')
    assert.equal(mmu({ action: 'Idle' }).action, '')
    assert.deepEqual(mmu().changes, [43, 118])
    assert.equal(mmu({ slicer_tool_map: { total_toolchanges: 0 } }).changes, null)
    assert.equal(mmu().problem, '')
    assert.equal(mmu({ is_paused: true, reason_for_pause: 'Clog' }).problem, 'Clog')
    assert.equal(mmu({ is_paused: true }).problem, 'It waits for you')
    assert.equal(mmu({ enabled: false }).on, false)
})

test('happy hare: an old version, or one that starts, tells almost nothing', () => {
    const u = read({ mmu: { num_gates: 2, gate: -1, filament_pos: 0 } })
    assert.deepEqual(u.lanes.map((l) => [l.name, l.color, l.material, l.weight, l.spool, l.state, l.tools]), [['Gate 0', null, '', null, null, 'unknown', []], ['Gate 1', null, '', null, null, 'unknown', []]])
    assert.deepEqual([u.on, u.active, u.changes, u.problem, u.hint, u.sensors], [true, null, null, '', '', [null, null]])
    assert.deepEqual(u.fixes.map((f) => f[1]), ['MMU_RECOVER', 'MMU_UNLOAD', 'MMU_RECOVER LOADED=1', 'MMU_RECOVER LOADED=0'])
})

test('happy hare: only real units count', () => {
    const units = (machine) => mmu({}, { mmu_machine: machine }).units.map((u) => u.name)
    assert.deepEqual(units({ unit_0: { name: 'a', num_gates: 4, first_gate: 0 }, unit_10: { num_gates: 4, first_gate: 4 }, num_units: 2, my_unit_1: { num_gates: 1 }, unit_1x: { num_gates: 1 }, unit_2: null, unit_3: { num_gates: 0 } }), ['a', 'Unit 2'])
})

test('happy hare: its commands', () => {
    const u = mmu()
    assert.equal(u.load(5), 'MMU_UNLOAD\nMMU_SELECT GATE=5\nMMU_LOAD')
    assert.equal(mmu({ filament_pos: 0 }).load(5), 'MMU_SELECT GATE=5\nMMU_LOAD')
    assert.equal(u.unload(), 'MMU_UNLOAD')
    assert.equal(u.eject(1), 'MMU_EJECT GATE=1')
    assert.equal(u.check(), 'MMU_CHECK_GATE ALL=1')
    assert.equal(u.check(0), 'MMU_CHECK_GATE GATE=0')
    assert.equal(u.pass(), 'MMU_SELECT BYPASS=1')
    assert.equal(u.setTool(3, 1), 'MMU_TTG_MAP TOOL=1 GATE=3')
    assert.equal(u.setPartner(1, 0), 'MMU_ENDLESS_SPOOL ENABLE=1 GROUPS=0,0,2,0,4,5,6,7')
    assert.equal(u.setPartner(3, null), 'MMU_ENDLESS_SPOOL ENABLE=1 GROUPS=0,1,2,8,4,5,6,7', 'on its own is a new group')
    assert.equal(u.setSpool(2, { id: 9 }), 'MMU_GATE_MAP GATE=2 SPOOLID=9')
    assert.equal(u.setSpool(2, 'none'), 'MMU_GATE_MAP GATE=2 SPOOLID=-1 MATERIAL= COLOR= AVAILABLE=0')
    assert.equal(u.setFilament(2, { material: 'PLA Silk', color: '#ff0000', weight: 500 }, quote), 'MMU_GATE_MAP GATE=2 MATERIAL="PLA Silk" COLOR=ff0000 WEIGHT=500 AVAILABLE=1')
    assert.equal(u.setFilament(2, { material: 'PLA', color: '#ff0000' }, quote), 'MMU_GATE_MAP GATE=2 MATERIAL=PLA COLOR=ff0000 AVAILABLE=1')
    assert.equal(u.dry(1, 55, 240), 'MMU_HEATER UNIT=1 DRY=1 TEMP=55 TIMER=240')
    assert.equal(u.dryStop(1), 'MMU_HEATER UNIT=1 STOP=1')
})

test('afc: what is in each lane', () => {
    const u = afc()
    assert.deepEqual(u.lanes[0], { id: 'lane1', name: 'Lane 1', color: '#4b8df0', material: 'PLA', weight: 820, full: 1000, spool: null, unit: 'Turtle_1', hub: 'Turtle_1', state: 'ready', tools: [0], partner: 'lane2' })
    assert.deepEqual([u.lanes[3].state, u.lanes[3].color, u.lanes[3].weight, u.lanes[3].partner], ['empty', null, null, null])
    assert.deepEqual(u.units.map((x) => [x.name, x.lanes.length]), [['Turtle 1', 4]])
})

test('afc: a lane counts as filled by any of its sensors, and may have many tools or none', () => {
    const lane = (more) => afc({}, (o) => Object.assign(o['AFC_stepper lane4'], more)).lanes[3]
    for (const k of ['load', 'prep', 'tool_loaded']) assert.equal(lane({ [k]: true }).state, 'ready', k)
    assert.deepEqual(lane({ map: ['T3', 'T12'] }).tools, [3, 12])
    assert.deepEqual(lane({ map: null }).tools, [])
    assert.deepEqual(lane({ map: ['XT3', 'T4x', 'NONE'] }).tools, [])
    assert.equal(lane({ runout_lane: 'gone' }).partner, null)
})

test('afc: lanes of the newer kind are found too, and an unknown one is empty', () => {
    const u = afc({}, (o) => { o['AFC_lane lane4'] = { ...o['AFC_stepper lane4'], material: 'TPU' }; delete o['AFC_stepper lane4']; delete o['AFC_stepper lane3'] })
    assert.equal(u.lanes[3].material, 'TPU')
    assert.deepEqual([u.lanes[2].state, u.lanes[2].tools], ['empty', []])
})

test('afc: how far the filament is', () => {
    const at = (a, change) => { const { reach, loaded, active, sensors } = afc(a, change); return { reach, loaded, active, sensors } }
    assert.deepEqual(at({}), { reach: 1, loaded: true, active: 'lane2', sensors: [true, true] })
    const moving = { current_load: null, current_lane: 'lane1' }, head = (v) => (o) => Object.assign(o['AFC_extruder extruder'], { tool_start_status: v, tool_end_status: false })
    assert.deepEqual(at(moving, head(true)), { reach: 0.9, loaded: false, active: 'lane1', sensors: [true, true] })
    assert.deepEqual(at(moving, head(false)), { reach: 0.55, loaded: false, active: 'lane1', sensors: [true, false] })
    assert.equal(at(moving, (o) => { head(false)(o); o['AFC_hub Turtle_1'].state = false }).reach, 0.2)
    assert.deepEqual(at({ current_load: null }), { reach: 0, loaded: false, active: null, sensors: [null, null] })
})

test('afc: what it does, how many changes, and what is wrong', () => {
    assert.equal(afc({ current_state: 'ToolSwap' }).action, 'Changing')
    assert.equal(afc().action, '')
    assert.deepEqual(afc().changes, [43, 118])
    assert.equal(afc({ number_of_toolchanges: 0 }).changes, null)
    const problem = (error_state, message, type) => afc({ error_state, message: { message, type } }).problem
    assert.equal(problem(true, 'Jam', 'error'), 'Jam')
    assert.equal(problem(true, '', ''), 'It needs you')
    assert.equal(problem(false, 'Jam', 'error'), 'Jam')
    assert.equal(problem(false, 'Hello', 'info'), '')
    assert.equal(afc({ message: undefined }).problem, '')
    assert.deepEqual([afc().on, afc().bypass, afc().share], [true, false, false])
    assert.deepEqual([afc({ bypass_state: true }).bypass, afc({ multiple_tool_mapping: true }).share], [true, true])
    assert.deepEqual(afc().fixes.map((f) => f[1]), ['TOOL_UNLOAD', 'UNSET_LANE_LOADED', 'RESET_FAILURE\nAFC_CLEAR_MESSAGE'])
})

test('afc: its commands', () => {
    const u = afc()
    assert.equal(u.load('lane1'), 'TOOL_UNLOAD\nTOOL_LOAD LANE=lane1')
    assert.equal(afc({ current_load: null }).load('lane1'), 'TOOL_LOAD LANE=lane1')
    assert.equal(u.unload(), 'TOOL_UNLOAD')
    assert.equal(u.eject('lane1'), 'LANE_UNLOAD LANE=lane1')
    assert.equal(u.setTool('lane1', 2), 'SET_MAP LANE=lane1 MAP=T2')
    assert.equal(u.setPartner('lane1', 'lane3'), 'SET_RUNOUT LANE=lane1 RUNOUT=lane3')
    assert.equal(u.setPartner('lane1', null), 'SET_RUNOUT LANE=lane1 RUNOUT=NONE')
    assert.equal(u.setSpool('lane1', { id: 4 }), 'SET_SPOOL_ID LANE=lane1 SPOOL_ID=4')
    assert.equal(u.setSpool('lane1', 'none'), 'SET_SPOOL_ID LANE=lane1 SPOOL_ID=')
    assert.equal(u.setFilament('lane1', { material: 'PLA', color: '#ff0000', weight: 9 }, quote), 'SET_MATERIAL LANE=lane1 MATERIAL=PLA\nSET_COLOR LANE=lane1 COLOR=ff0000\nSET_WEIGHT LANE=lane1 WEIGHT=9')
    assert.equal(u.setFilament('lane1', { material: 'PLA', color: '#ff0000' }, quote), 'SET_MATERIAL LANE=lane1 MATERIAL=PLA\nSET_COLOR LANE=lane1 COLOR=ff0000')
})
