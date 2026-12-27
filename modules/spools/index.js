// Picking a spool from Spoolman. Resolves with { id, name, vendor, material, color, weight, full }, 'none', or null when closed.
export const pick = (planar) => (title, current) => new Promise((resolve) => {
    const { h, button, dialog, color, fail } = planar.ui
    const search = h('input.field', { type: 'search', placeholder: 'Material, colour name, maker or number', ariaLabel: 'Find a spool' }), grid = h('.spools', { role: 'group' })
    let answer = null, all = []
    const done = (v) => { answer = v; d.close() }
    const d = dialog(title, [search, grid], [current != null && button('Empty', () => done('none'), { name: 'No spool here' }), button('Back', () => d.close())].filter(Boolean), { icon: 'spool', width: 640, onClose: () => resolve(answer) })
    const draw = () => {
        const words = search.value.toLowerCase().split(/\s+/).filter(Boolean)
        const l = all.filter((s) => words.every((w) => `${s.id} ${s.vendor} ${s.name} ${s.material}`.toLowerCase().includes(w)))
        grid.replaceChildren(...l.map((s) => h('button.spool', { type: 'button', ariaPressed: String(s.id === current), title: [s.vendor, s.name].filter(Boolean).join(' '), onclick: () => done(s) },
            h('i.ring', { style: `--c:${s.color ?? 'var(--muted)'};--p:${s.full ? Math.max(0, Math.min(1, s.weight / s.full)) * 100 : 100}%` }), h('b.ell', s.material || '?'), h('span.ell', s.name), h('small', [s.weight != null && Math.round(s.weight) + ' g', '#' + s.id].filter(Boolean).join(' ')))))
        if (!l.length) grid.replaceChildren(h('p.muted', all.length ? 'No spool like that.' : 'Spoolman has no spools.'))
    }
    search.oninput = draw
    planar.call('server.spoolman.proxy', { use_v2_response: true, request_method: 'GET', path: '/v1/spool' }).then((r) => {
        if (r.error) throw new Error(r.error.message ?? 'Spoolman does not answer')
        all = (r.response ?? r).filter((s) => !s.archived).map((s) => ({ id: s.id, name: s.filament?.name ?? '', vendor: s.filament?.vendor?.name ?? '', material: s.filament?.material ?? '', color: color(s.filament?.color_hex), weight: s.remaining_weight ?? null, full: s.initial_weight ?? s.filament?.weight ?? null })).sort((a, b) => a.material.localeCompare(b.material) || a.id - b.id)
        if (!d.signal.aborted) draw()
    }).catch((e) => { d.close(); fail(e) })
})
