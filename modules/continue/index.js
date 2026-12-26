// Going on with a print that a crash or a power cut ended. klipper-config's print_progress knows where it was and does the
// work. The button is there from the restart until the next print.
export function offer(planar, el) {
    const { button } = planar.ui
    const b = button('Continue…', async () => (await import('./steps.js')).steps(planar), { icon: 'play', kind: 'primary' })
    b.hidden = true
    el.prepend(b)
    let can = false
    const draw = () => { const i = planar.status.print_progress?.interrupted; b.hidden = !(can && i && !planar.printing && planar.state === 'ready'); if (i) b.title = `Go on with ${i.file}` }
    // An older klipper-config remembers the print, but can't go on with it.
    const ask = () => planar.commands().then((c) => { can = 'CONTINUE_PRINT' in c; draw() }, () => {})
    planar.watch({ print_progress: ['interrupted'] }, draw)
    planar.on('printing', draw)
    planar.on('state', () => { draw(); if (planar.state === 'ready') ask() })
    ask()
}
