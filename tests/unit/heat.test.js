// Temperatures, modules/heat/data.js.
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { history, names, setTarget, thermometers } from '../../modules/heat/data.js'
import { quote, title } from '../../core/ui.js'

const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve() }
let printers = 0
function printer({ store = {}, state = 'ready', status = {} } = {}) {
    const on = {}, closers = [], ran = []
    return { url: 'http://p' + printers++, state, status, ran, closers, on: (n, fn) => { on[n] = fn }, onClose: (fn) => closers.push(fn), say: (s) => on.state(s),
        call: async () => { if (store instanceof Error) throw store; return store }, run: (c) => ran.push(c), ui: { quote, title } }
}

test('thermometers: what has a temperature, without the private ones', () => {
    const has = { temperature: 20 }
    assert.deepEqual(thermometers({ extruder: has, extruder1: has, heater_bed: has, 'heater_generic box': has, 'temperature_fan mcu': has, 'temperature_sensor chamber': has, 'temperature_sensor _hidden': has, 'temperature_sensor off': {}, fan: has, extruder_stepper: has }),
        ['extruder', 'extruder1', 'heater_bed', 'heater_generic box', 'temperature_fan mcu', 'temperature_sensor chamber'])
})

test('history: from Moonraker first, then a point each second, 20 minutes at most', async () => {
    mock.timers.enable({ apis: ['setInterval'] })
    try {
        const p = printer({ store: { extruder: { temperatures: Array(1300).fill(1), targets: Array(1300).fill(2) }, 'temperature_sensor x': {} }, status: { extruder: { temperature: 50, target: 60 }, 'temperature_sensor x': { temperature: 30 } } })
        let changed = 0
        const all = history(p, () => changed++)
        await settle()
        assert.equal(changed, 1)
        assert.deepEqual([all.extruder.t.length, all.extruder.goal.length, all['temperature_sensor x'].t], [1200, 1200, []])
        mock.timers.tick(1000)
        assert.equal(changed, 2)
        assert.deepEqual([all.extruder.t.length, all.extruder.goal.length, all.extruder.t.at(-1), all.extruder.goal.at(-1)], [1200, 1200, 50, 60])
        assert.deepEqual([all['temperature_sensor x'].t, all['temperature_sensor x'].goal], [[30], [null]])
        p.state = 'shutdown'
        mock.timers.tick(5000)
        assert.equal(all['temperature_sensor x'].t.length, 1, 'no new points while it is down')
        p.state = 'ready'
        for (const end of p.closers) end()
        mock.timers.tick(5000)
        assert.equal(all['temperature_sensor x'].t.length, 1, 'none after it is closed')
        assert.equal(history(p, () => {}), all, 'one list for the page')
        for (const end of p.closers) end()
    } finally { mock.timers.reset() }
})

test('history: it asks when the printer is ready, and an error is not shown', async () => {
    mock.timers.enable({ apis: ['setInterval'] })
    try {
        const p = printer({ state: 'connecting', store: { extruder: { temperatures: [1], targets: [2] } } }), all = history(p, () => {})
        await settle()
        assert.deepEqual(all, {})
        p.say('startup')
        await settle()
        assert.deepEqual(all, {})
        p.say('ready')
        await settle()
        assert.deepEqual(all, { extruder: { t: [1], goal: [2] } })
        history(printer({ store: new Error('down') }), () => assert.fail('nothing came'))
        await settle()
    } finally { mock.timers.reset() }
})

test('setTarget: the right command for each kind', () => {
    const p = printer()
    for (const o of ['extruder1', 'heater_bed', 'heater_generic my box', 'temperature_fan mcu']) setTarget(p, o, 60)
    assert.deepEqual(p.ran, ['SET_HEATER_TEMPERATURE HEATER=extruder1 TARGET=60', 'SET_HEATER_TEMPERATURE HEATER=heater_bed TARGET=60', 'SET_HEATER_TEMPERATURE HEATER="my box" TARGET=60', 'SET_TEMPERATURE_FAN_TARGET TEMPERATURE_FAN=mcu TARGET=60'])
})

test('names: tools have numbers when there is more than one', () => {
    const one = names(printer(), ['extruder', 'heater_bed']), two = names(printer(), ['extruder', 'extruder1'])
    assert.deepEqual([one('extruder'), one('heater_bed')], ['Nozzle', 'Bed'])
    assert.deepEqual([two('extruder'), two('extruder1')], ['T0', 'T1'])
})
