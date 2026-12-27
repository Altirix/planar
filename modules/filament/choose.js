// Saying what is in a tool: a spool from Spoolman, or a material and a colour. klipper-config's tool_filament keeps it.
export async function choose(planar, tool) {
    const { h, button, dialog, quote, toast } = planar.ui, { materials, colors } = planar.settings
    const has = planar.holds(tool), many = planar.has('toolchanger')
    const spools = planar.has('spoolman') ? (await planar.slot('spool')).find((x) => x.value)?.value : null
    if (planar.signal.aborted) return
    const send = async (o) => {
        const said = Object.entries(o).filter(([, v]) => v != null && v !== '').map(([k, v]) => ` ${k}=${quote(String(v))}`).join('')
        await planar.run(`SET_TOOL_FILAMENT T=${tool}${said}`)
        d.close()
        toast('Saved')
    }
    const hex = (c) => c?.replace('#', '').toLowerCase()
    const chips = (list, now, make, pick) => { const row = h('.chips'), mark = () => [...row.children].forEach((b, i) => { b.ariaPressed = String(list[i].toLowerCase() === now().toLowerCase()) }); row.append(...list.map((v) => { const b = make(v); b.type = 'button'; b.onclick = () => { pick(v); mark() }; return b })); mark(); return { row, mark } }
    const material = h('input.field', { value: has.material, ariaLabel: 'Material', autocomplete: 'off', placeholder: 'Material', oninput: () => names.mark() })
    const color = h('input.field.pickc', { type: 'color', value: has.color ?? '#ffffff', ariaLabel: 'Another colour', oninput: () => { chosen = color.value; dots.mark() } })
    let chosen = has.color ?? ''
    const names = chips(materials, () => material.value.trim(), (v) => h('button.chip', v), (v) => { material.value = v })
    const dots = chips(Object.values(colors), () => chosen, (v) => h('button.swatch', { style: '--c:' + v, ariaLabel: Object.keys(colors).find((k) => colors[k] === v) }), (v) => { chosen = color.value = v })
    const save = button('Save', () => { if (!material.value.trim()) throw new Error('Which material is it?'); return send({ MATERIAL: material.value.trim(), COLOR: hex(chosen) }) }, { icon: 'save', kind: 'primary' })
    const spool = spools && button('Spool…', async () => {
        const s = await spools(many ? `Spool in tool ${tool}` : 'Spool', has.spool)
        if (s === 'none') return send({})
        if (s) await send({ MATERIAL: s.material, COLOR: hex(s.color), SPOOL: s.id })
    }, { icon: 'spool' })
    const none = (has.material || has.color || has.spool != null) && button('Empty', () => send({}), { name: 'Nothing is in it' })
    const d = dialog(many ? `Filament in tool ${tool}` : 'Filament', h('form.choose', { onsubmit: (e) => { e.preventDefault(); save.click() } }, material, names.row, h('.colors', dots.row, color)), [save, spool, none].filter(Boolean), { icon: 'spool', width: 460 })
}
