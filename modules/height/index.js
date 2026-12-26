// The live height of the nozzle, and saving it. With live_calibration in Klipper that needs no restart.
export function main(el, planar) {
    const { ask, button, h, put, toast } = planar.ui
    const value = h('b')
    const move = () => (planar.status.toolhead?.homed_axes?.includes('z') ? ' MOVE=1' : '')
    const save = button('Save', async () => {
        const all = await planar.commands(), apply = ['Z_OFFSET_APPLY_PROBE', 'Z_OFFSET_APPLY_ENDSTOP'].find((c) => c in all)
        if (!apply) throw new Error('This printer has neither a probe nor a Z endstop to save it for')
        if ('SAVE_CALIBRATION' in all) {
            await planar.run(apply + '\nSAVE_CALIBRATION')
            return toast('Saved')
        }
        if (planar.printing) throw new Error('This printer can only save it with a restart, so not during a print')
        if (await ask('Save with a restart?', { text: 'This Klipper can only save by restarting. Homing, levelling and the temperatures are lost.', ok: 'Save and restart' })) await planar.run(apply + '\nSAVE_CONFIG')
    }, { icon: 'save', small: true, name: 'Save this height' })
    const back = button('', () => planar.run('SET_GCODE_OFFSET Z=0' + move()), { icon: 'past', small: true, name: 'Back to the saved height' })
    const text = (v) => (v < 0 ? '−' : '+') + String(Math.abs(v)).replace(/^0/, '')
    el.append(h('.card.mid', h('.ph', h('h2', 'Nozzle height'), back, save, value), h('.in.even', planar.settings.steps.map((v) => button(text(v), () => planar.run(`SET_GCODE_OFFSET Z_ADJUST=${v}${move()}`), { name: v < 0 ? `${-v} mm closer to the bed` : `${v} mm further from the bed` })))))
    planar.watch({ gcode_move: ['homing_origin'], toolhead: ['homed_axes'] }, ({ gcode_move: m }) => {
        const z = m?.homing_origin?.[2]
        if (z == null) return
        const none = Math.abs(z) < 0.0005
        put(value, none ? '0 mm' : (z < 0 ? '−' : '+') + Math.abs(z).toFixed(3) + ' mm')
        save.hidden = back.hidden = none
    })
}
