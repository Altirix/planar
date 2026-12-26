// The bed from above: the parts, where the nozzle is, and faintly how high the bed is.
export function bedMap(planar, open) {
    const { svg } = planar.ui
    const back = svg('g'), parts = svg('g'), cross = svg('path', { class: 'cross' }), dot = svg('circle', { class: 'dot' })
    const map = svg('svg', { class: 'map', role: 'img', 'aria-label': 'The bed from above' }, back, parts, cross, dot)
    let area, mesh, drawn
    const end = new AbortController()
    planar.watch({ toolhead: ['axis_minimum', 'axis_maximum', 'homed_axes'], motion_report: ['live_position'], exclude_object: null, bed_mesh: ['mesh_matrix', 'mesh_min', 'mesh_max'] }, (s) => {
        if (!s.toolhead?.axis_maximum) return
        const [x0, y0] = s.toolhead.axis_minimum, [x1, y1] = s.toolhead.axis_maximum, w = x1 - x0, h = y1 - y0, u = w / 100
        // SVG counts down, a bed counts away from the front.
        const Y = (y) => y1 - y
        if (area !== [x0, y0, x1, y1].join()) {
            area = [x0, y0, x1, y1].join()
            mesh = drawn = null
            map.setAttribute('viewBox', `${x0 - u} ${-u} ${w + 2 * u} ${h + 2 * u}`)
            dot.setAttribute('r', 2.6 * u)
        }
        const m = s.bed_mesh?.mesh_matrix
        if (m !== mesh) {
            mesh = m
            const cells = [svg('rect', { class: 'plate', x: x0, y: 0, width: w, height: h })]
            if (m?.[0]?.length > 1) {
                const [a, b] = s.bed_mesh.mesh_min, [c, d] = s.bed_mesh.mesh_max, n = 8, cw = (c - a) / n, ch = (d - b) / n
                const all = m.flat(), mid = all.reduce((p, q) => p + q) / all.length, most = Math.max(0.05, ...all.map((v) => Math.abs(v - mid)))
                for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
                    const v = m[Math.round((j + 0.5) / n * (m.length - 1))][Math.round((i + 0.5) / n * (m[0].length - 1))] - mid
                    cells.push(svg('rect', { x: a + i * cw, y: Y(b + (j + 1) * ch), width: cw + 0.3, height: ch + 0.3, fill: v > 0 ? '#e76624' : '#338ced', opacity: (0.3 * Math.abs(v) / most).toFixed(2) }))
                }
            }
            back.replaceChildren(...cells)
        }
        const o = s.exclude_object
        if (o !== drawn) {
            drawn = o
            parts.replaceChildren(...shapes(planar, o, Y, u, open))
        }
        const p = s.motion_report?.live_position, homed = /x.*y|y.*x/.test(s.toolhead.homed_axes ?? '')
        dot.style.display = cross.style.display = p && homed ? '' : 'none'
        if (p) {
            dot.setAttribute('cx', p[0])
            dot.setAttribute('cy', Y(p[1]))
            cross.setAttribute('d', `M${x0} ${Y(p[1])}H${x1}M${p[0]} 0V${h}`)
        }
    }, end.signal)
    return { el: map, end: () => end.abort() }
}

export function shapes(planar, o, Y, u, open) {
    const { svg } = planar.ui, { objects = [], excluded_objects: gone = [], current_object: now } = o ?? {}
    return objects.filter((k) => k.polygon || k.center).map((k) => {
        const at = k.polygon ? svg('polygon', { points: k.polygon.map(([x, y]) => `${x},${Y(y)}`).join(' ') }) : svg('circle', { cx: k.center[0], cy: Y(k.center[1]), r: 4 * u })
        at.setAttribute('class', 'part ' + (gone.includes(k.name) ? 'gone' : k.name === now ? 'now' : ''))
        at.append(svg('title', {}, k.name + (gone.includes(k.name) ? ', skipped' : '')))
        at.onclick = () => open(k.name)
        return at
    })
}
