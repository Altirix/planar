import { WANT, read } from './model.js'

// While filament is being printed nothing here may move it. A paused print needs exactly these buttons.
const lockAll = (planar, list, signal) => { const set = () => { for (const b of list) b?.lock(planar.status.print_stats?.state === 'printing' ? 'Pause the print first' : null, 'lanes') }; planar.watch({ print_stats: ['state'] }, set, signal); set() }

export function lane(planar, id) {
    const { h, button, dialog, ask, quote, tabs, toast } = planar.ui, now = () => read(planar.status), one = () => now().lanes.find((l) => l.id === id), run = planar.run
    const first = one(), body = h('.onelane'), others = now().lanes.filter((l) => l.id !== id)
    const load = button('Load', async () => { await run(now().load(id)); d.close() }, { icon: 'load', kind: 'primary', name: 'Bring it to the nozzle' }), unload = button('Unload', async () => { await run(now().unload()); d.close() }, { icon: 'up', kind: 'primary' })
    const eject = button('Eject', () => run(now().eject(id)), { name: 'Out of the lane, to take the spool away' }), check = now().check && button('Check', () => run(now().check(id)), { name: 'Look if there is filament' })
    const spool = button('Spool…', async () => {
        const f = (await planar.slot('spool')).find((x) => x.value)?.value
        if (!f) return
        const s = await f(`Spool on ${first.name}`, one().spool)
        if (s) await run(now().setSpool(id, s))
    }, { icon: 'spool' })
    spool.hidden = !planar.has('spoolman')
    const edit = button('Edit…', async () => {
        const l = one(), v = await ask(`Filament in ${l.name}`, { ok: 'Save', icon: 'edit', fields: [{ name: 'material', label: 'Material', value: l.material, required: true }, { name: 'color', label: 'Colour', type: 'color', value: l.color ?? '#ffffff' }, { name: 'weight', label: 'Left on the spool, g', type: 'number', value: l.weight ? Math.round(l.weight) : '' }] })
        if (v) { await run(now().setFilament(id, { material: v.material.trim(), color: v.color, weight: +v.weight || null }, quote)); toast('Saved') }
    }, { icon: 'edit' })
    const d = dialog(first.name, body, [load, unload, eject, check].filter(Boolean), { icon: 'lanes', width: 480 })
    lockAll(planar, [load, unload, eject, check], d.signal)
    let was
    const draw = () => {
        const m = now(), l = one()
        if (!l) return
        load.hidden = m.loaded && m.active === id; unload.hidden = !load.hidden
        load.lock(l.state === 'empty' ? 'This lane is empty' : null)
        const key = JSON.stringify(l)
        if (key === was) return
        was = key
        const tools = Array.from({ length: m.lanes.length }, (_, t) => t), choose = (list, on, pick) => h('.picks', list.map(([v, name, title]) => { const b = button(name, () => pick(v), { small: true, name: title }); b.ariaPressed = String(on(v)); return b }))
        const what = h('i.big1', { style: `--c:${l.state === 'empty' ? 'var(--field)' : l.color ?? 'var(--muted)'};--p:${l.weight && l.full ? Math.min(100, l.weight / l.full * 100) : 100}%` })
        body.replaceChildren(h('.what', what, h('div', h('b', l.state === 'empty' ? 'Empty' : l.material || 'Filament'), h('small', l.weight ? `${Math.round(l.weight)} g` : '')), h('.acts', edit, spool)),
            h('.q', h('span', 'Prints as tool'), choose(tools.map((t) => [t, String(t), `A file that asks for tool ${t} gets this lane`]), (t) => l.tools.includes(t), (t) => run(m.setTool(id, t)))),
            others.length ? h('.q', h('span', 'When it runs out'), choose([[null, 'Pause'], ...others.map((o) => [o.id, o.name, `Go on with ${o.name}`])], (v) => l.partner === v, (v) => run(m.setPartner(id, v)))) : '')
    }
    planar.watch(WANT, draw, d.signal)
    draw()
}

export function unit(planar) {
    const { h, icon, button, dialog, ask, duration } = planar.ui, m = read(planar.status), run = planar.run, list = h('.boxes')
    const unload = button('Unload', () => run(read(planar.status).unload()), { icon: 'up' }), all = m.check && button('Check all lanes', () => run(m.check()), { icon: 'ok', kind: 'primary' }), pass = m.pass && button('Bypass', () => run(m.pass()), { icon: 'spool', name: 'Print from a spool beside the unit' })
    const d = dialog(m.name, list, [all, unload, pass].filter(Boolean), { icon: 'lanes', width: 520 })
    lockAll(planar, [all, unload, pass], d.signal)
    const draw = (s) => {
        const now = read(s)
        list.replaceChildren(...now.units.map((u) => {
            const a = u.air && s[u.air], on = u.dry?.on, set = planar.settings.dry
            return h('.rw.box', h('div', h('b.ell', u.name), h('small', `${u.lanes.filter((l) => l.state === 'ready').length} of ${u.lanes.length} lanes filled`)), h('span', a?.humidity != null && [icon('flow'), Math.round(a.humidity) + '%']), h('span', a?.temperature != null && [icon('heat'), Math.round(a.temperature) + '°']),
                u.dry ? button(on ? 'Stop drying' : 'Dry…', async () => {
                    if (on) return run(now.dryStop(u.id))
                    const v = await ask(`Dry in ${u.name}`, { ok: 'Dry', icon: 'heat', fields: [{ name: 't', label: 'Temperature, °C', type: 'number', value: set.temperature, required: true }, { name: 'h', label: 'Hours', type: 'number', value: set.hours, required: true }] })
                    if (v) await run(now.dry(u.id, +v.t, Math.round(v.h * 60)))
                }, { small: true, icon: 'heat', name: on?.time ? `Drying for ${duration(on.time * 60)} at ${Math.round(on.temp)}°` : '' }) : h('span'))
        }))
    }
    let was
    planar.watch({ ...WANT, 'temperature_sensor *': null }, (s) => { const u = read(s), k = JSON.stringify([u.units, u.units.map((x) => x.air && [Math.round(s[x.air]?.temperature), Math.round(s[x.air]?.humidity)])]); if (k !== was) { was = k; draw(s) } }, d.signal)
    draw(planar.status)
}

export function problem(planar) {
    const { h, button, dialog } = planar.ui, m = read(planar.status)
    const say = m.reach >= 1 ? 'The filament is at the nozzle.' : m.sensors[0] === false ? 'It did not reach the hub.' : m.sensors[0] && m.sensors[1] === false ? 'It passed the hub, but not the sensor at the nozzle.' : ''
    const d = dialog(m.lanes.find((l) => l.id === m.active)?.name ?? m.name, [h('p.why', m.problem), (m.hint || say) && h('p.muted', m.hint || say),
        h('.fixes', m.fixes.map(([name, code, why]) => h('.rw.fix', h('span', why), button(name, async () => { await planar.run(code) }, { small: true })))), h('p.muted', 'Then resume the print.')],
    [button('Resume the print', async () => { await planar.call('printer.print.resume'); d.close() }, { icon: 'play', kind: 'primary' }), button('Close', () => d.close())], { icon: 'warn', width: 480 })
}
