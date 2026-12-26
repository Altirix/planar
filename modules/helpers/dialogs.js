const sign = (v) => (v > 0 ? '+' : '−') + String(Math.abs(v)).replace(/^0/, '')

export function probe(planar) {
    const { h, button, dialog, put } = planar.ui
    const z = h('b'), low = h('span'), high = h('span'), run = (g) => () => planar.run(g)
    const step = (v) => button(sign(v), run(`TESTZ Z=${v}`), { name: v < 0 ? `${-v} mm down` : `${v} mm up` })
    const d = dialog('Nozzle height: paper test', [
        h('p.zed', low, h('span', z, ' mm'), high), h('.steps', [-1, -0.1, -0.01, 0.01, 0.1, 1].map(step)),
        h('.even', button('Halfway down', run('TESTZ Z=-')), button('Halfway up', run('TESTZ Z=+'))), h('p.muted', 'Lower it until a sheet of paper just drags.'),
    ], [button('Accept', run('ACCEPT'), { icon: 'ok', kind: 'primary' }), button('Abort', run('ABORT'))], { width: 480, stay: true })
    const at = (v, mark) => (v == null ? '' : `${mark} ${v.toFixed(3)}`)
    planar.watch({ manual_probe: null }, ({ manual_probe: p }) => {
        put(z, p?.z_position == null ? '–' : p.z_position.toFixed(3))
        // The heights tried right below and above this one.
        put(low, at(p?.z_position_lower, '↓')); put(high, at(p?.z_position_upper, '↑'))
    }, d.signal)
    return d
}

export function screws(planar) {
    const { h, svg, button, dialog, put } = planar.ui
    const map = svg('svg', { role: 'img' }), text = h('p.say'), run = (g) => () => planar.run(g)
    const d = dialog('Bed screws', [h('.equip.bed', map), text], [
        button('It was right', run('ACCEPT'), { icon: 'ok', kind: 'primary', name: 'Nothing was turned, go to the next screw' }),
        button('I turned it', run('ADJUSTED'), { name: 'One screw moves the others, so all are checked again' }), button('Stop levelling', run('ABORT')),
    ], { width: 460, stay: true })
    let list = []
    const draw = () => {
        const s = planar.status.bed_screws ?? {}, one = list[s.current_screw], left = Math.max(1, list.length - (s.accepted_screws ?? 0))
        put(text, one ? `${s.state === 'fine' ? 'Fine: the' : 'The'} ${one.name}. Turn it until paper just drags. ${left} more in a row must be right.` : 'Turn the screw under the nozzle until paper just drags.')
        map.replaceChildren(...marks(s))
    }
    function marks(s) {
        const t = planar.status.toolhead, [x0, y0] = t?.axis_minimum ?? [0, 0], [x1, y1] = t?.axis_maximum ?? [200, 200], w = x1 - x0, l = y1 - y0, r = Math.max(w, l) / 16
        map.setAttribute('viewBox', `${-r} ${-r} ${w + 2 * r} ${l + 2 * r}`)
        return [svg('rect', { width: w, height: l, class: 'edge' }), ...list.map((o, i) => svg('g', { transform: `translate(${o.x - x0} ${y1 - o.y})`, class: i === s.current_screw ? 'on' : '' }, svg('circle', { r }), svg('text', { 'font-size': r, y: r * 0.35 }, String(i + 1))))]
    }
    planar.config().then((c) => {
        const b = c.bed_screws ?? {}
        list = Object.keys(b).filter((k) => /^screw\d+$/.test(k)).sort((p, q) => p.slice(5) - q.slice(5)).map((k) => { const [x, y] = [b[k]].flat(2).join().split(',').map(Number); return { x, y, name: b[k + '_name'] ? String(b[k + '_name']).replace(/ ?screw$/i, '') + ' screw' : `screw ${k.slice(5)}` } })
        if (!d.signal.aborted) draw()
    }).catch(() => {})
    planar.watch({ bed_screws: null, toolhead: ['axis_minimum', 'axis_maximum'] }, draw, d.signal)
    return d
}

export function prompt(planar, { title, lines }) {
    const { h, button, dialog } = planar.ui, body = [], foot = []
    let group = null
    for (const [action, rest] of lines) {
        if (action === 'text') body.push(h('p.ask', rest))
        if (action === 'button_group_start') body.push(group = h('.acts'))
        if (action === 'button_group_end') group = null
        if (action !== 'button' && action !== 'footer_button') continue
        const [label, script, look] = rest.split('|')
        const b = button(label, () => planar.run(script || label), { kind: { primary: 'primary', error: 'bad' }[look] ?? '' })
        if (action === 'footer_button') foot.push(b)
        else (group ?? body[body.push(h('.acts')) - 1]).append(b)
    }
    return dialog(title, body, foot, { width: 480 })
}
