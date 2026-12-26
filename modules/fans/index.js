// Everything that can be dimmed or switched: fans, pins, lights. As many as fit, the rest behind a button.
const LIGHT = /^(led|neopixel|dotstar|pca9533|pca9632) /, PIN = /^(output_pin|pwm_tool|pwm_cycle_time) /, AUTO = /^(heater_fan|controller_fan|temperature_fan) /
const WANT = { fan: ['speed'], 'fan_generic *': ['speed', 'rpm'], 'output_pin *': ['value'], 'pwm_tool *': ['value'], 'pwm_cycle_time *': ['value'], 'led *': ['color_data'], 'neopixel *': ['color_data'], 'dotstar *': ['color_data'], 'pca9533 *': ['color_data'], 'pca9632 *': ['color_data'], 'heater_fan *': ['speed', 'rpm'], 'controller_fan *': ['speed', 'rpm'], 'temperature_fan *': ['speed', 'rpm'], toolchanger: ['tool_number'] }

export function main(el, planar) {
    const { button, dialog, h, icon, slider, title, quote, put } = planar.ui, { first, hidden, names, colors } = planar.settings
    const box = h('.card.fans'), list = h('div'), rest = button('', () => all(), { icon: 'dots', small: true, name: 'All fans and lights' })
    el.append(box)
    box.append(list, rest)
    let config = {}, room = 3, key
    const rows = new Map()
    const plain = (o) => o.slice(o.indexOf(' ') + 1)
    const name = (o) => names[plain(o)] ?? (/^T\d+_/i.test(plain(o)) && !AUTO.test(o) ? 'Part fan' : title(o))
    // A toolchanger has a part fan for each tool. Only that of the tool in use is worth a line.
    const mine = (o, s) => { const t = /^T(\d+)_/i.exec(plain(o)); return !t || !s.toolchanger || +t[1] === s.toolchanger.tool_number }
    const known = (s) => Object.keys(s).filter((o) => o !== 'toolchanger' && /^(fan$|fan_generic )/.test(o) | LIGHT.test(o) | PIN.test(o) && !/ _/.test(o) && !hidden.includes(plain(o)))
    const rank = (o) => { const i = first.indexOf(plain(o)); return i >= 0 ? i - 100 : o === 'fan' || /part/i.test(o) ? 0 : /^fan/.test(o) ? 1 : LIGHT.test(o) || /light|led|lamp/i.test(o) ? 2 : 3 }
    const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
    const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255)

    const symbol = (o) => (/light|led|lamp/i.test(o) || LIGHT.test(o) ? 'light' : /part/i.test(o) || o === 'fan' ? 'fan' : /^fan/.test(o) ? 'air' : 'power')

    function row(o) {
        const q = quote(plain(o)), i = symbol(o)
        if (LIGHT.test(o)) {
            let color = planar.store.get('color.' + o, '#ffffff')
            const set = (v) => { const [r, g, b] = rgb(color).map((x) => +(x * v).toFixed(3)); return planar.run(`SET_LED LED=${q} RED=${r} GREEN=${g} BLUE=${b}`) }
            const s = slider(name(o), set, { icon: i }), pick = h('button.swatch', { type: 'button', ariaLabel: 'Colour of ' + name(o), title: 'Colour', onclick: (e) => {
                e.preventDefault()
                const d = dialog(name(o), h('.colors', colors.map((c) => h('button.swatch', { type: 'button', ariaLabel: c, ariaPressed: String(c === color), style: `--c:${c}`, onclick: () => { color = c; planar.store.set('color.' + o, c); paint(); d.close(); set(+s.input.value || 1).catch(planar.ui.fail) } }))), [], { icon: 'light', width: 360 })
            } })
            const paint = () => pick.style.setProperty('--c', color)
            paint()
            return { e: h('.withcolor', s, pick), set: (v) => { const c = v.color_data?.[0]; if (!c) return; const most = Math.max(...c); s.set(most); if (most > 0.02) { const full = hex(c.map((x) => x / most)); if (full !== color) { color = full; paint() } } } }
        }
        if (PIN.test(o)) {
            const c = config[o.toLowerCase()] ?? {}, scale = c.scale ?? 1
            if (o.startsWith('output_pin') && !c.pwm) {
                const b = h('input', { type: 'checkbox', role: 'switch', ariaLabel: name(o), onchange: () => planar.run(`SET_PIN PIN=${q} VALUE=${+b.checked}`).catch((e) => { b.checked = !b.checked; planar.ui.fail(e) }) })
                return { e: h('label.switch', { title: name(o) }, icon(i), h('span.ell', name(o)), b), set: (v) => { b.checked = v.value > 0 } }
            }
            const s = slider(name(o), (v) => planar.run(`SET_PIN PIN=${q} VALUE=${+(v * scale).toFixed(4)}`), { icon: i })
            return { e: s, set: (v) => s.set(v.value) }
        }
        const s = slider(name(o), (v) => planar.run(o === 'fan' ? `M106 S${Math.round(v * 255)}` : `SET_FAN_SPEED FAN=${q} SPEED=${v}`), { icon: i })
        return { e: s, set: (v) => s.set(v.speed ?? 0) }
    }
    function draw(s) {
        const list1 = known(s).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)), pick = list1.filter((o) => mine(o, s)).slice(0, room), now = pick.join()
        if (now !== key) {
            key = now
            for (const o of pick) if (!rows.has(o)) rows.set(o, row(o))
            list.replaceChildren(...pick.map((o) => rows.get(o).e))
            if (!pick.length) list.replaceChildren(h('p.muted', 'Nothing to switch'))
            // Two lights look the same as icons, so then they get their names.
            const icons = pick.map(symbol)
            list.classList.toggle('named', new Set(icons).size < icons.length)
            rest.hidden = list1.length <= pick.length && !Object.keys(s).some((o) => AUTO.test(o))
        }
        for (const o of pick) rows.get(o).set(s[o])
    }
    planar.watch(WANT, draw)
    const again = () => planar.config().then((c) => { config = c; key = null; rows.clear(); draw(planar.status) }).catch(() => {})
    if (planar.state === 'ready') again()
    planar.on('state', (s) => s === 'ready' && again())
    const size = new ResizeObserver(() => { const n = Math.max(1, Math.floor((box.clientHeight - 12) / 30)); if (n !== room) { room = n; draw(planar.status) } })
    size.observe(box)
    planar.onClose(() => size.disconnect())

    function all() {
        const s = planar.status, mineRows = known(s).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)).map((o) => ({ o, r: row(o) }))
        const auto = Object.keys(s).filter((o) => AUTO.test(o)).map((o) => ({ o, v: h('b') }))
        const d = dialog('Fans and lights', [h('.allrows', mineRows.map(({ o, r }) => h('.one', h('small', plain(o) === 'fan' ? 'Part fan' : names[plain(o)] ?? title(o)), r.e))), auto.length > 0 && h('div', h('h2', 'Klipper runs these'), h('.autos', auto.map(({ o, v }) => h('.rw', h('span.ell', title(o)), v))))], [], { icon: 'fan', width: 680 })
        planar.watch(WANT, (n) => { mineRows.forEach(({ o, r }) => n[o] && r.set(n[o])); auto.forEach(({ o, v }) => put(v, Math.round((n[o]?.speed ?? 0) * 100) + '%' + (n[o]?.rpm ? ` ${Math.round(n[o].rpm)} rpm` : ''))) }, d.signal)
    }
}
