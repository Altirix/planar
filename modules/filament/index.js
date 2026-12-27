// Feeding and pulling filament by hand, with the nozzle in use. Off while a print runs, but not in a pause.
export function main(el, planar) {
    const { button, h, put } = planar.ui, { lengths, speed } = planar.settings
    const nozzle = () => planar.status.toolhead?.extruder || 'extruder'
    let config = {}, length = planar.store.get('length', 10)
    if (!lengths.includes(length)) length = lengths[0]
    planar.config().then((c) => { config = c }).catch(() => {})
    const title = h('h2', 'Filament')
    const size = h('select.field.len', { ariaLabel: 'Length', onchange: () => { length = +size.value; planar.store.set('length', length) } }, lengths.map((l) => h('option', { value: l }, l + ' mm')))
    size.value = length
    const go = (sign) => {
        // Klipper refuses a longer move than this, 50 mm unless the config says otherwise.
        const most = config[nozzle()]?.max_extrude_only_distance ?? 50, moves = []
        for (let left = length; left > 1e-6; left -= most) moves.push(`G1 E${sign * +Math.min(left, most).toFixed(3)} F${speed * 60}`)
        return planar.run(['SAVE_GCODE_STATE NAME=_planar_feed', 'M83', ...moves, 'RESTORE_GCODE_STATE NAME=_planar_feed'].join('\n'))
    }
    const feed = button('Feed', () => go(1), { icon: 'load', idle: 'pause' }), pull = button('Pull', () => go(-1), { icon: 'up', idle: 'pause' })
    el.append(h('.card.mid', h('.ph', title, size), h('.in.even', feed, pull)))
    const nozzles = planar.objects.filter((o) => /^extruder\d*$/.test(o))
    planar.watch({ toolhead: ['extruder'], toolchanger: ['tool_number'], ...Object.fromEntries(nozzles.map((o) => [o, ['can_extrude']])) }, (s) => {
        const tool = s.toolchanger?.tool_number, none = tool === -1
        put(title, tool >= 0 ? 'Filament, tool ' + tool : 'Filament')
        const why = none ? 'No tool is picked up' : s[nozzle()]?.can_extrude === false ? 'The nozzle is too cold' : null
        for (const b of [feed, pull]) b.lock(why, 'cold')
    })
}
