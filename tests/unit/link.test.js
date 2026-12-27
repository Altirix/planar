// The connection to a printer, core/link.js, with a made-up socket.
import test, { afterEach, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createLink, errorText, matches } from '../../core/link.js'

const sockets = [], links = []
class Socket {
    readyState = 0
    asked = []
    constructor(url) { this.url = url; sockets.push(this) }
    send(text) { const m = JSON.parse(text); this.asked.push(m); this.answer?.(m) }
    close() { this.readyState = 3 }
    open() { this.readyState = 1; this.onopen() }
    lose() { this.readyState = 3; this.onclose() }
    tell(method, ...params) { this.onmessage({ data: JSON.stringify({ method, params }) }) }
    reply(id, result) { this.onmessage({ data: JSON.stringify({ id, result }) }) }
    refuse(id, message) { this.onmessage({ data: JSON.stringify({ id, error: { message } }) }) }
    methods() { return this.asked.map((m) => m.method) }
    subscribed() { return this.asked.filter((m) => m.method === 'printer.objects.subscribe').map((m) => m.params.objects) }
}
// Lets every promise that can go on do so.
const settle = async () => { for (let i = 0; i < 30; i++) await Promise.resolve() }
const store = (kept = {}) => ({ kept, getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v } })

let frames
beforeEach(() => {
    sockets.length = 0
    frames = []
    globalThis.requestAnimationFrame = (fn) => frames.push(fn)
    globalThis.WebSocket = /** @type {any} */ (Socket)
    mock.timers.enable({ apis: ['setTimeout', 'Date'] })
})
afterEach(() => { for (const l of links.splice(0)) l.close(); mock.timers.reset() })
const frame = () => { for (const f of frames.splice(0)) f(0) }

// A printer that answers. `printer` can be changed between questions.
const answers = (printer) => function ({ id, method, params }) {
    const p = { state: 'ready', objects: {}, components: [], ...printer }
    if (method === 'printer.info') this.reply(id, { state: p.state, state_message: p.message ?? '' })
    else if (method === 'server.info') this.reply(id, { components: p.components })
    else if (method === 'printer.objects.list') this.reply(id, { objects: Object.keys(p.objects) })
    else if (method === 'printer.objects.subscribe') {
        if (p.state !== 'ready') return this.refuse(id, 'Klippy Host not connected')
        this.reply(id, { status: Object.fromEntries(Object.keys(params.objects).map((o) => [o, p.objects[o] ?? {}])) })
    } else if (p[method]) this.reply(id, p[method])
}
async function connect(printer = {}, { storage = store() } = {}) {
    const link = createLink('http://one', { storage })
    links.push(link)
    link.start()
    const socket = sockets.at(-1)
    socket.answer = answers(printer)
    socket.open()
    await settle()
    frame()
    return { link, socket, storage, printer }
}

test('matches: a name, or a kind with a star', () => {
    assert.ok(matches('fan', 'fan'))
    assert.ok(!matches('fan', 'fan_generic x'))
    assert.ok(matches('fan_generic *', 'fan_generic x'))
    assert.ok(!matches('fan_generic *', 'fan_generic'))
    assert.ok(!matches('fan*', 'fan_generic x'))
})

test('errorText: the message out of Klipper\'s dict, else the text itself', () => {
    assert.equal(errorText(`{'error': 'WebRequestError', 'message': 'Must home\\nfirst'}`), 'Must home\nfirst')
    assert.equal(errorText(`{"message": "it's cold", "x": 1}`), "it's cold")
    assert.equal(errorText('Timeout'), 'Timeout')
    assert.equal(errorText(undefined), 'undefined')
})

test('it connects next to the page, over wss for https', () => {
    links.push(createLink('https://p.example', { storage: store() }).start())
    assert.equal(sockets[0].url, 'wss://p.example/websocket')
})

test('ready: the state, the objects, and who listens hears it', async () => {
    const link = createLink('http://one', { storage: store() }), heard = []
    links.push(link)
    link.on('state', (s) => heard.push(s))
    link.on('objects', (o) => heard.push(o))
    link.start()
    sockets[0].answer = answers({ objects: { fan: {} }, components: ['history'] })
    sockets[0].open()
    await settle()
    assert.deepEqual(heard, [['fan'], 'ready'])
    assert.ok(link.has('fan') && link.has('history') && !link.has('mmu'))
})

test('a printer that is down says why, and is asked again until it is up', async () => {
    const { link, socket, printer } = await connect({ state: 'startup', message: 'Lost the MCU' })
    assert.deepEqual([link.state, link.message], ['startup', 'Lost the MCU'])
    printer.state = 'ready'
    mock.timers.tick(2999)
    await settle()
    assert.equal(link.state, 'startup')
    socket.answer = answers(printer)
    mock.timers.tick(1)
    await settle()
    assert.deepEqual([link.state, link.message], ['ready', ''])
})

test('watch: one subscription for all, and only what was asked for', async () => {
    const { link, socket } = await connect({ objects: { toolhead: { position: [1] }, 'fan_generic a': { speed: 1 }, 'fan_generic b': { speed: 0 }, other: {} } })
    socket.asked.length = 0
    link.watch({ toolhead: ['position'] }, () => {})
    link.watch({ toolhead: ['homed_axes', 'position'], 'fan_generic *': null }, () => {})
    await settle()
    const [first, ...more] = socket.subscribed()
    assert.deepEqual(more, [])
    assert.deepEqual(first, { toolhead: ['position', 'homed_axes'], 'fan_generic a': null, 'fan_generic b': null })
})

test('watch: all fields of an object win over a list of some', async () => {
    const { link, socket } = await connect({ objects: { fan: {} } })
    link.watch({ fan: null }, () => {})
    link.watch({ fan: ['speed'] }, () => {})
    await settle()
    assert.equal(socket.subscribed().at(-1).fan, null)
})

test('watch: changes come once a frame, to those who asked', async () => {
    const { link, socket } = await connect({ objects: { fan: { speed: 0 }, heater_bed: { temperature: 20 } } }), fan = [], bed = []
    link.watch(['fan'], (s) => fan.push(s.fan.speed))
    link.watch(['heater_bed'], (s) => bed.push(s.heater_bed.temperature))
    await settle()
    frame()
    fan.length = bed.length = 0
    socket.tell('notify_status_update', { fan: { speed: 0.5 } }, 1)
    socket.tell('notify_status_update', { fan: { rpm: 900 } }, 2)
    socket.tell('notify_status_update', { fan: { speed: 1 } }, 3)
    assert.deepEqual(fan, [])
    frame()
    assert.deepEqual(fan, [1])
    assert.deepEqual(bed, [])
    assert.deepEqual(link.status.fan, { speed: 1, rpm: 900 }, 'what did not change stays')
})

test('watch: one that comes later is told what is known, one that left hears nothing', async () => {
    const { link, socket } = await connect({ objects: { fan: { speed: 0.3 } } }), end = new AbortController(), heard = []
    link.watch(['fan'], () => {})
    await settle()
    frame()
    link.watch(['fan'], (s) => heard.push(s.fan.speed), { signal: end.signal })
    await settle()
    assert.deepEqual(heard, [0.3])
    end.abort()
    socket.tell('notify_status_update', { fan: { speed: 1 } }, 1)
    frame()
    assert.deepEqual(heard, [0.3])
    link.watch(['fan'], () => assert.fail('it was over before it began'), { signal: end.signal })
    await settle()
})

test('watch: a watcher that breaks is dropped and told, the others go on', async () => {
    const { link, socket } = await connect({ objects: { fan: { speed: 0 } } }), failed = [], heard = []
    link.watch(['fan'], () => { throw new Error('broken') }, { failed: (e) => failed.push(e.message) })
    link.watch(['fan'], (s) => heard.push(s.fan.speed))
    await settle()
    frame()
    socket.tell('notify_status_update', { fan: { speed: 1 } }, 1)
    frame()
    assert.deepEqual(failed, ['broken'])
    assert.equal(heard.at(-1), 1)
})

test('what is not read any more is not asked for any more, after a while', async () => {
    const { link, socket } = await connect({ objects: { fan: { speed: 1 }, heater_bed: {} } }), end = new AbortController()
    link.watch(['fan'], () => {}, { signal: end.signal })
    await settle()
    frame()
    assert.ok('fan' in link.status)
    end.abort()
    link.watch(['heater_bed'], () => {})
    await settle()
    mock.timers.tick(3000)
    await settle()
    assert.deepEqual(Object.keys(socket.subscribed().at(-1)), ['heater_bed'])
    assert.ok(!('fan' in link.status))
})

test('the next visit asks at once for what the last one read', async () => {
    const storage = store(), printer = { objects: { fan: { speed: 1 } } }, one = await connect(printer, { storage })
    one.link.watch({ fan: ['speed'] }, () => {})
    await settle()
    mock.timers.tick(3000)
    await settle()
    const link = createLink('http://one', { storage })
    links.push(link)
    assert.deepEqual(link.objects, ['fan'])
    link.start()
    sockets.at(-1).answer = answers(printer)
    sockets.at(-1).open()
    await settle()
    assert.deepEqual(sockets.at(-1).subscribed()[0].fan, ['speed'])
})

test('storage that is full or broken does not matter', async () => {
    const storage = { getItem: () => '{broken', setItem() { throw new Error('full') } }
    assert.equal((await connect({ objects: { fan: {} } }, { storage: /** @type {any} */ (storage) })).link.state, 'ready')
})

test('objects that the printer does not have are left out of the status', async () => {
    const { link } = await connect({ objects: { fan: { speed: 1 } } })
    link.watch(['fan', 'mmu'], () => {})
    await settle()
    frame()
    assert.deepEqual(Object.keys(link.status), ['fan'])
})

test('requests: an answer, an error in plain words, and none without a connection', async () => {
    const { link, socket } = await connect({ 'server.x': { a: 1 } })
    assert.deepEqual(await link.call('server.x'), { a: 1 })
    const bad = link.run('G1 X10')
    assert.deepEqual(socket.asked.at(-1), { jsonrpc: '2.0', method: 'printer.gcode.script', params: { script: 'G1 X10' }, id: socket.asked.at(-1).id })
    socket.refuse(socket.asked.at(-1).id, `{'message': 'Must home axis first'}`)
    await assert.rejects(bad, /^Error: Must home axis first$/)
    socket.readyState = 0
    await assert.rejects(link.call('server.x'), /Not connected/)
})

test('run tells the page about the command, for the console', async () => {
    const { link } = await connect(), heard = []
    link.on('command', (c) => heard.push(c))
    link.run('G28').catch(() => {})
    assert.deepEqual(heard, ['G28'])
})

test('the settings and the commands are fetched once, and again after an error or a restart', async () => {
    const { link, socket } = await connect({ objects: {} }), help = () => socket.methods().filter((m) => m === 'printer.gcode.help').length
    const first = link.commands()
    socket.refuse(socket.asked.at(-1).id, 'down')
    await assert.rejects(first)
    const again = link.commands()
    link.commands()
    socket.reply(socket.asked.at(-1).id, { G28: 'Home' })
    assert.deepEqual(await again, { G28: 'Home' })
    assert.equal(help(), 2)
    const config = link.config()
    socket.reply(socket.asked.at(-1).id, { status: { configfile: { settings: { printer: { max_accel: 1 } } } } })
    assert.deepEqual(await config, { printer: { max_accel: 1 } })
    assert.equal(link.config(), config)
    socket.tell('notify_klippy_ready')
    await settle()
    link.commands().catch(() => {})
    const fresh = link.config()
    fresh.catch(() => {})
    assert.notEqual(fresh, config)
    assert.equal(help(), 3)
})

test('events: every listener hears it, one that breaks does not stop the next, one that left is gone', async () => {
    const { link, socket } = await connect(), heard = [], end = new AbortController()
    const errors = mock.method(console, 'error', () => {})
    link.on('notify_gcode_response', () => { throw new Error('broken') })
    link.on('notify_gcode_response', (t) => heard.push(t))
    link.on('notify_gcode_response', () => heard.push('left'), end.signal)
    end.abort()
    link.on('notify_gcode_response', () => heard.push('never'), end.signal)
    socket.tell('notify_gcode_response', '// ok')
    assert.deepEqual(heard, ['// ok'])
    assert.equal(errors.mock.callCount(), 1)
    errors.mock.restore()
})

test('printing: it is told when a print starts and ends, and a pause is still a print', async () => {
    const { link, socket } = await connect({ objects: { print_stats: { state: 'standby', filename: '' } } }), heard = []
    link.on('printing', (p) => heard.push(p))
    for (const state of ['printing', 'paused', 'printing', 'complete']) { socket.tell('notify_status_update', { print_stats: { state } }, 1); frame() }
    assert.deepEqual(heard, [true, false])
})

test('klipper goes away and comes back', async () => {
    const { link, socket } = await connect({ objects: { fan: {} } })
    socket.tell('notify_klippy_disconnected')
    assert.equal(link.state, 'disconnected')
    const before = socket.subscribed().length
    link.watch(['fan'], () => {})
    socket.tell('notify_klippy_ready')
    await settle()
    assert.equal(link.state, 'ready')
    assert.ok(socket.subscribed().length > before, 'it subscribes again')
})

test('a lost connection: what waits fails, and it tries again, slower each time', async () => {
    const { link, socket } = await connect(), wait = link.call('server.slow')
    socket.lose()
    await assert.rejects(wait, /connection was lost/)
    assert.equal(link.state, 'connecting')
    for (const ms of [500, 1000, 2000, 4000, 5000, 5000]) {
        const n = sockets.length
        mock.timers.tick(ms - 1)
        assert.equal(sockets.length, n, `not before ${ms} ms`)
        mock.timers.tick(1)
        assert.equal(sockets.length, n + 1)
        sockets.at(-1).lose()
    }
    mock.timers.tick(5000)
    sockets.at(-1).answer = answers({})
    sockets.at(-1).open()
    await settle()
    assert.equal(link.state, 'ready')
    sockets.at(-1).lose()
    const n = sockets.length
    mock.timers.tick(500)
    assert.equal(sockets.length, n + 1, 'after a success it starts quick again')
})

test('close: nothing waits any longer, and it does not come back', async () => {
    const { link, socket } = await connect(), wait = link.call('server.slow')
    link.close()
    await assert.rejects(wait, /Closed/)
    assert.equal(socket.readyState, 3)
    socket.onclose()
    mock.timers.tick(60000)
    assert.equal(sockets.length, 1)
})

test('stop: over the socket, and over HTTP when there is none', async () => {
    const { link, socket } = await connect()
    link.stop().catch(() => {})
    assert.equal(socket.methods().at(-1), 'printer.emergency_stop')
    socket.lose()
    const asked = [], real = globalThis.fetch
    let ok = true
    globalThis.fetch = /** @type {any} */ (async (url, { method }) => { asked.push([method, url]); return { ok, status: 502 } })
    try {
        await link.stop()
        assert.deepEqual(asked, [['POST', 'http://one/printer/emergency_stop']])
        ok = false
        await assert.rejects(link.stop(), /502/, 'a stop that failed is never silent')
    } finally { globalThis.fetch = real }
})

test('hold: on a first visit it waits for the modules, but not for ever', async () => {
    const link = createLink('http://one', { storage: store() })
    links.push(link)
    link.start()
    let ready
    link.hold(new Promise((r) => { ready = r }))
    const socket = sockets.at(-1)
    socket.answer = answers({ objects: { fan: {} } })
    socket.open()
    await settle()
    assert.deepEqual(socket.subscribed(), [])
    link.watch(['fan'], () => {})
    ready()
    await settle()
    assert.equal(socket.subscribed().length, 1)
    assert.ok('fan' in socket.subscribed()[0])
})

test('hold: modules that never come stop nothing', async () => {
    const link = createLink('http://one', { storage: store() })
    links.push(link)
    link.start()
    link.hold(new Promise(() => {}))
    const socket = sockets.at(-1)
    socket.answer = answers({ objects: { fan: {} } })
    socket.open()
    link.watch(['fan'], () => {})
    await settle()
    assert.deepEqual(socket.subscribed(), [])
    mock.timers.tick(1000)
    await settle()
    assert.deepEqual(socket.subscribed(), [{ fan: null }])
})

test('a phone that slept: a silent socket is replaced, one that answers stays', async () => {
    const doc = globalThis.document, listeners = {}
    globalThis.document = /** @type {any} */ ({ hidden: false, addEventListener: (n, fn) => { listeners[n] = fn }, removeEventListener: (n) => { delete listeners[n] } })
    try {
        const { link, socket } = await connect(), wake = () => listeners.visibilitychange(), asked = () => socket.asked.length
        let before = asked()
        mock.timers.tick(3999)
        wake()
        assert.equal(asked(), before, 'it was heard a moment ago')
        mock.timers.tick(1)
        document.hidden = true
        wake()
        assert.equal(asked(), before, 'nobody looks')
        document.hidden = false
        wake()
        assert.equal(asked(), ++before)
        mock.timers.tick(2000)
        assert.equal(link.state, 'ready', 'it answered')
        socket.answer = undefined
        mock.timers.tick(5000)
        wake()
        mock.timers.tick(1999)
        assert.equal(link.state, 'ready')
        mock.timers.tick(1)
        assert.deepEqual([link.state, socket.readyState], ['connecting', 3])
        wake()
        link.close()
        assert.deepEqual(listeners, {})
    } finally { globalThis.document = doc }
})

test('a socket that index.html opened is used, whatever became of it meanwhile', async () => {
    for (const [readyState, state] of [[1, 'ready'], [0, 'connecting'], [3, 'connecting']]) {
        const early = new Socket('early')
        sockets.length = 0
        early.readyState = readyState
        early.answer = answers({})
        links.push(createLink('http://one', { socket: /** @type {any} */ (early), storage: store() }).start())
        await settle()
        assert.equal(links.at(-1).state, state)
        assert.equal(sockets.length, 0)
        if (readyState === 0) { early.open(); await settle(); assert.equal(links.at(-1).state, 'ready') }
        if (readyState === 3) { mock.timers.tick(500); assert.equal(sockets.length, 1, 'it was lost, so it tries again') }
    }
})

test('subscribe: nothing is asked again that is there already', async () => {
    const { link, socket } = await connect({ objects: { fan: {}, toolhead: {} } }), n = () => socket.subscribed().length
    link.watch({ fan: ['speed', 'rpm'], toolhead: null }, () => {})
    await settle()
    mock.timers.tick(3000)
    await settle()
    const before = n()
    link.watch({ fan: ['speed'] }, () => {})
    link.watch({ toolhead: ['position'] }, () => {})
    await settle()
    assert.equal(n(), before)
    link.watch({ fan: ['speed', 'power'] }, () => {})
    await settle()
    assert.equal(n(), before + 1, 'one more field')
    link.watch({ fan: null }, () => {})
    await settle()
    assert.equal(n(), before + 2, 'all fields')
})

test('subscribe: one waits for the other, and takes along what came meanwhile', async () => {
    const { link, socket } = await connect({ objects: { a: {}, b: {}, c: {} } }), answer = socket.answer
    socket.answer = undefined
    link.watch(['a'], () => {})
    await settle()
    const before = socket.subscribed().length
    link.watch(['b'], () => {})
    await settle()
    link.watch(['c'], () => {})
    await settle()
    assert.equal(socket.subscribed().length, before)
    socket.answer = answer
    socket.reply(socket.asked.at(-1).id, { status: {} })
    await settle()
    assert.equal(socket.subscribed().length, before + 1)
    assert.deepEqual(Object.keys(socket.subscribed().at(-1)).sort(), ['a', 'b', 'c'])
})

test('the state is told only when it changes, and the objects too', async () => {
    const { link, socket, printer } = await connect({ state: 'startup', message: 'one', objects: { fan: {} }, components: ['x'] }), heard = []
    link.on('state', () => heard.push(link.message))
    link.on('objects', (o) => heard.push(o))
    const again = async (more) => { Object.assign(printer, more); socket.answer = answers(printer); mock.timers.tick(3000); await settle() }
    await again({})
    assert.deepEqual(heard, [])
    await again({ message: 'two' })
    assert.deepEqual(heard, ['two'])
    await again({ objects: { fan: {}, bed: {} } })
    await again({ objects: { fan: {}, mmu: {} } })
    await again({ components: ['x', 'y'] })
    assert.deepEqual(heard, ['two', ['fan', 'bed'], ['fan', 'mmu'], ['fan', 'mmu']])
})

test('a printer whose Moonraker answers nothing is disconnected, and keeps its objects', async () => {
    const { link, socket } = await connect({ objects: { fan: {} } })
    socket.answer = function ({ id }) { this.refuse(id, 'no') }
    socket.tell('notify_klippy_shutdown')
    await settle()
    assert.deepEqual([link.state, link.objects], ['disconnected', ['fan']])
})
