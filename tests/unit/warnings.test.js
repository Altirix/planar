// Everything that needs a person, modules/machine/warnings.js.
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { warnings } from '../../modules/machine/warnings.js'

// `git` is what the host serves as status.json, `answers` are Moonraker's.
async function start({ answers = {}, git = null, has = [], state = 'ready' } = {}) {
    const lists = [], end = new AbortController(), on = {}, closers = [], asked = []
    const real = globalThis.fetch
    globalThis.fetch = /** @type {any} */ (async () => ({ ok: !!git, status: git ? 200 : 404, json: async () => git }))
    let look
    const planar = {
        url: 'http://one', state, signal: end.signal, has: (n) => has.includes(n), on: (n, fn) => { on[n] = fn }, onClose: (fn) => closers.push(fn),
        watch: (_, fn) => { look = fn }, call: async (m, p) => { asked.push([m, p]); if (!(m in answers)) throw new Error('unknown'); return answers[m] },
    }
    const load = warnings(planar, (l) => lists.push(l))
    await load()
    return { lists, last: () => lists.at(-1), load, look, on, asked, answers, end, close: () => { closers.forEach((f) => f()); globalThis.fetch = real } }
}
const run = (name, options, check) => test(name, async () => { mock.timers.enable({ apis: ['setTimeout', 'setInterval'] }); const w = await start(options); try { await check(w) } finally { w.close(); mock.timers.reset() } })

run('nothing wrong: an empty list, once', {}, (w) => assert.deepEqual(w.lists, [[]]))

run('Klipper\'s warnings, as plain text', {}, (w) => {
    w.look({ configfile: { warnings: [{ message: 'Option <b>x</b> is<br/>old', section: 'fan', option: 'x' }, { message: 'Something' }] } })
    assert.deepEqual(w.last(), [{ icon: 'term', text: 'Option x is old', sub: '[fan] x' }, { icon: 'term', text: 'Something', sub: '' }])
    const told = w.lists.length
    w.look({ configfile: { warnings: [{ message: 'Option <b>x</b> is<br/>old', section: 'fan', option: 'x' }, { message: 'Something' }] } })
    assert.equal(w.lists.length, told, 'the same is not told twice')
    w.look({})
    assert.deepEqual(w.last(), [])
})

run('a saved value that is wrong stops prints, and can be solved', {}, (w) => {
    w.look({ live_calibration: { problems: ['Two heights'] } })
    assert.deepEqual(w.last(), [{ icon: 'warn', text: 'Two heights', sub: 'No print starts until this is solved', solve: true }])
})

run('Moonraker\'s failed parts and warnings', { answers: { 'server.info': { failed_components: ['spoolman'], warnings: ['Old <i>option</i>'] } } }, (w) => assert.deepEqual(w.last(), [
    { icon: 'chip', text: 'Moonraker could not start spoolman', sub: '' }, { icon: 'chip', text: 'Old option', sub: 'Moonraker' }]))

run('saved values that do not reach git', { git: { error: { message: 'No key' } } }, (w) => assert.deepEqual(w.last(), [{ icon: 'git', text: 'Saved values are not in git yet', sub: 'No key' }]))
run('saved values that did reach git', { git: { error: null } }, (w) => assert.deepEqual(w.last(), []))

run('power: what counts now, not what was', { answers: { 'machine.proc_stats': { throttled_state: { flags: ['Under-Voltage Detected', '?'] } } } }, (w) => {
    assert.deepEqual(w.last(), [{ icon: 'power', text: 'Under-Voltage Detected', sub: 'The host' }])
    w.on.notify_cpu_throttled({ flags: [] })
    assert.deepEqual(w.last(), [])
})

const NEWS = { 'server.announcements.list': { entries: [{ entry_id: 1, title: '<b>New</b>', description: 'text', url: 'https://x.example', dismissed: false }, { entry_id: 2, title: 'Old', description: '', url: '', dismissed: true }, { entry_id: 3, title: 'Bad', description: '', url: 'javascript:alert(1)', dismissed: false }] }, 'server.announcements.dismiss': {} }
run('news: with a link only when it is a web address, and they can be put away', { answers: NEWS, has: ['announcements'] }, async (w) => {
    assert.deepEqual(w.last().map(({ text, sub, link }) => ({ text, sub, link })), [{ text: 'New', sub: 'text', link: 'https://x.example' }, { text: 'Bad', sub: '', link: null }])
    w.answers['server.announcements.list'] = { entries: [] }
    await w.last()[0].dismiss()
    assert.deepEqual(w.asked.find(([m]) => m.endsWith('dismiss'))[1], { entry_id: 1 })
    assert.deepEqual(w.last(), [])
})
run('news: not asked for when Moonraker has none', { answers: NEWS }, (w) => assert.ok(!w.asked.some(([m]) => m.includes('announcements'))))

run('it asks nothing without a connection', { state: 'connecting' }, async (w) => {
    assert.deepEqual(w.asked, [])
})
run('it looks again every five minutes, until it is closed', {}, async (w) => {
    const n = () => w.asked.filter(([m]) => m === 'server.info').length
    assert.equal(n(), 1)
    mock.timers.tick(1500)
    assert.equal(n(), 2)
    w.on.state('ready')
    mock.timers.tick(1499)
    assert.equal(n(), 2)
    mock.timers.tick(1)
    assert.equal(n(), 3)
    w.on.state('shutdown')
    mock.timers.tick(297000)
    assert.equal(n(), 4)
})

run('after the page is gone nothing is told', {}, (w) => {
    w.end.abort()
    w.look({ configfile: { warnings: [{ message: 'late' }] } })
    assert.deepEqual(w.lists, [[]])
})
