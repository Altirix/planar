export function main(el, planar) {
    const text = document.createElement('p'), extra = document.createElement('p')
    text.id = 'heat'; extra.id = 'extra'
    el.append(text, extra)
    planar.watch({ 'heater_generic *': ['temperature'], extruder: ['temperature'] }, (s) => {
        text.textContent = Object.keys(s).filter((n) => /^(extruder|heater_generic )/.test(n)).sort().map((n) => n + ' ' + s[n].temperature?.toFixed(planar.settings.digits)).join(', ')
    })
    planar.slot('extra').then((all) => { extra.textContent = all.map((f) => f.value).join() })
    planar.onClose(() => { window.ended = (window.ended ?? 0) + 1 })
}
