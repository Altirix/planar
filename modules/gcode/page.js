import { COLORS, KINDS, known, load, viewer } from './viewer.js'

// Reads the file when it is small or asked for: the printer's board has to send it, maybe during a print.
async function open(planar, box, path, ready, signal) {
    const { h, button, bytes } = planar.ui, meta = await planar.call('server.files.metadata', { filename: path }).catch(() => null)
    if (signal.aborted) return
    const say = (...x) => { box.hidden = !x.length; box.replaceChildren(...x) }
    if (!meta) return say(h('p', 'This file is not on the printer any more.'))
    const go = async () => {
        const bar = h('i'), text = h('span', 'Reading')
        say(text, h('.reads', bar))
        try {
            const m = await load(planar, path, meta.modified, (p) => { bar.style.width = p * 100 + '%' })
            if (!signal.aborted) { say(); ready(m, meta) }
        } catch (e) { if (!signal.aborted) say(h('p', e.message), button('Try again', go)) }
    }
    if (known(planar, path, meta.modified) || meta.size < planar.settings.ask * 1e6) return go()
    say(h('p', `${bytes(meta.size)} to read`), button('Read it', go, { icon: 'layers' }))
}

const printing = (planar) => (planar.printing ? planar.status.print_stats.filename : null)
const FOLLOW = { tool_filament: null, 'gcode_macro *': ['color', 'material', 'spool_id'],  print_stats: ['filename', 'state'], virtual_sdcard: ['file_position'], toolhead: ['axis_minimum', 'axis_maximum'] }

export function small(planar, el, signal) {
    const { h } = planar.ui, canvas = h('canvas', { role: 'img', ariaLabel: 'The print so far' }), note = h('.note'), root = h('.m-gcode.small', canvas, note)
    el.append(root)
    const v = viewer(planar, canvas)
    v.nozzle = true
    let file
    signal.addEventListener('abort', () => { v.end(); root.remove() })
    planar.watch(FOLLOW, (s) => {
        const now = printing(planar)
        if (now !== file) { file = now; v.model = null; if (now) open(planar, note, now, (m) => { if (file === now) { v.show(m); follow(planar.status) } }, signal); else { note.hidden = false; note.replaceChildren(h('p', 'Nothing prints')) } }
        follow(s)
    }, signal)
    function follow(s) { if (v.model && s.virtual_sdcard) { Object.assign(v, v.find(s.virtual_sdcard.file_position)); v.draw() } }
}

export async function page(planar, el) {
    const { h, icon, button, tabs, put, duration, filename } = planar.ui, signal = planar.signal
    const canvas = h('canvas', { role: 'img', ariaLabel: 'The print up to this layer' }), note = h('.note'), strip = h('canvas.strip'), pick = h('input.pick', { type: 'range', min: 1, max: 1, step: 1, ariaLabel: 'Layer' })
    const v = viewer(planar, canvas), chosen = planar.store.get('file')
    signal.addEventListener('abort', () => { v.end(); clearInterval(timer); size.disconnect() })
    let path = null, times = [], total = 0, following = false, timer
    // ---- The time in a layer
    const play = button('', () => (timer ? stop() : start()), { icon: 'play', name: 'Play the layer' }), slide = h('input', { type: 'range', min: 0, max: 1, step: 0.001, ariaLabel: 'Time in the layer' }), clock = h('output')
    const title = h('h1.ell'), follow = button('Follow', () => { following = !following; if (following) { stop(); track() } paint() }, { icon: 'nozzle', name: 'Show where the print is' }), above = button('', () => { v.reset(v.pitch < 1.5) }, { icon: 'M3 3h14v14H3zM3 10h14M10 3v14', name: 'From above, or from the side' })
    const legend = h('.legend'), facts = h('.facts'), modes = tabs('Colours', [{ id: 'line', name: 'Line' }, { id: 'tool', name: 'Tool' }, { id: 'speed', name: 'Speed' }, { id: 'flow', name: 'Flow' }], (m) => { v.mode = m; planar.store.set('mode', m); v.draw(); side() }, v.mode = planar.store.get('mode', 'line'))
    const pause = h('.card.pause', { hidden: true })
    el.append(h('.gpage', h('header', title, follow, above), h('.equip.stage', h('.strips', strip, pick), h('.pic', canvas, note), h('.time', play, h('.slide', slide), clock)), h('.side', h('.card', modes, legend), h('.card.facts1', facts), pause)))
    const sec = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

    function choose(layer, to = Infinity) {
        const fresh = layer !== v.layer || !times.length
        v.layer = layer
        if (fresh) {
            const { points: P, layers } = v.model, l = layers[layer]
            times = new Float32Array(l.to - l.from)
            for (let p = l.from + 1; p < l.to; p++) times[p - l.from] = times[p - l.from - 1] + Math.hypot(P.x[p] - P.x[p - 1], P.y[p] - P.y[p - 1]) / Math.max(1, P.speed[p])
            total = times.at(-1) ?? 0
            pick.value = layer + 1
            pick.ariaValueText = `Layer ${layer + 1} of ${layers.length}, ${l.z.toFixed(2)} mm`
            lines()
            side()
        }
        v.to = to
        show()
    }
    function show() {
        const l = v.model.layers[v.layer], i = Math.min(times.length - 1, Math.max(0, v.to - l.from)), t = times[i] ?? 0
        slide.value = total ? t / total : 1
        slide.style.setProperty('--v', slide.value * 100 + '%')
        put(clock, sec(t))
        v.nozzle = v.to < l.to
        v.draw()
    }
    const at = (t) => { let a = 0, b = times.length; while (a < b) { const q = (a + b) >> 1; if (times[q] < t) a = q + 1; else b = q } return v.model.layers[v.layer].from + a + 1 }
    const paint = () => { follow.ariaPressed = String(following); follow.hidden = !path || printing(planar) !== path }
    const free = () => { following = false; paint() }
    function stop() { clearInterval(timer); timer = 0; play.replaceChildren(icon('play')); play.ariaLabel = play.title = 'Play the layer' }
    function start() {
        if (!v.model) return
        free()
        // A long layer in ten seconds, a short one as it is.
        const speed = Math.max(1, total / 10)
        let t = slide.value >= 0.999 ? 0 : slide.value * total, was = performance.now()
        play.replaceChildren(icon('pause')); play.ariaLabel = play.title = 'Stop playing'
        timer = setInterval(() => { const now = performance.now(); t += (now - was) / 1000 * speed; was = now; if (t >= total) { v.to = Infinity; stop() } else v.to = at(t); show() }, 33)
    }
    slide.oninput = () => { if (!v.model) return; free(); stop(); v.to = slide.value >= 0.999 ? Infinity : at(slide.value * total); show() }
    pick.oninput = () => { if (!v.model) return; free(); stop(); choose(pick.value - 1) }

    // ---- The core of the print: a line for each layer, as long as it has much to print
    function lines() {
        const w = strip.clientWidth, h1 = strip.clientHeight, L = v.model?.layers
        if (!L || !w) return
        const r = devicePixelRatio || 1, c = strip.getContext('2d'), rows = Math.min(L.length, Math.floor(h1 / 3)), step = h1 / rows, most = Math.max(...L.map((l) => l.mm))
        strip.width = w * r; strip.height = h1 * r; c.scale(r, r)
        for (let i = 0; i < rows; i++) { const l = L[Math.floor(i * L.length / rows)], long = Math.max(4, (w - 8) * Math.sqrt(l.mm / most)); c.fillStyle = v.color(l.tool); c.globalAlpha = i <= v.layer / L.length * rows ? 1 : 0.25; c.fillRect(w - long, h1 - (i + 1) * step + 0.5, long, Math.max(1, step - 1)) }
        c.globalAlpha = 1; c.fillStyle = '#ecede7'; c.fillRect(0, h1 - (v.layer + 1) / L.length * h1, w, 2)
    }
    const size = new ResizeObserver(lines)
    size.observe(strip)

    // ---- What the colours mean, and the layer in numbers
    function side() {
        if (!v.model) return
        const { points: P, layers } = v.model, l = layers[v.layer], line = (color, name, part) => h('.rw', h('i.dot', { style: '--c:' + color }), h('span.ell', name), h('.hb', h('i', { style: `width:${part * 100}%;background:${color}` })), h('span.n', Math.round(part * 100) + '%'))
        const share = new Map()
        let fastest = 0, most = 0
        for (let p = l.from + 1; p < l.to; p++) {
            const dt = times[p - l.from] - times[p - l.from - 1], k = P.kind[p] === 5 || v.mode === 'line' ? P.kind[p] : 'T' + P.tool[p]
            share.set(k, (share.get(k) ?? 0) + dt)
            if (P.kind[p] !== 5) { fastest = Math.max(fastest, P.speed[p]); most = Math.max(most, P.flow[p] / 4) }
        }
        if (v.mode === 'line' || v.mode === 'tool') {
            legend.replaceChildren(...[...share].sort((a, b) => (a[0] === 5) - (b[0] === 5) || b[1] - a[1]).filter(([, t]) => t / total > 0.005).map(([k, t]) => line(typeof k === 'number' ? COLORS[k] : v.color(+k.slice(1)), typeof k === 'number' ? KINDS[k] : 'Tool ' + k.slice(1), t / total)))
        } else {
            const top = v.mode === 'speed' ? v.most.speed : v.most.flow / 4
            legend.replaceChildren(h('.ramp'), h('.ends', h('span', '0'), h('span', `${Math.round(top)} ${v.mode === 'speed' ? 'mm/s' : 'mm³/s'}`)))
        }
        const f = (i, name, value, unit = '') => h('.rw', icon(i), h('span', name), h('b', value, unit && h('small', ' ' + unit)))
        facts.replaceChildren(h('h2', `Layer ${v.layer + 1}`, h('small', ` of ${layers.length}`)), f('height', 'Height', l.z.toFixed(2), 'mm'), f('clock', 'Time, about', total < 60 ? Math.round(total) + ' s' : duration(total)), f('speed', 'Fastest', String(fastest), 'mm/s'), f('flow', 'Most flow', most.toFixed(1), 'mm³/s'))
        stops()
    }
    // Pausing after a layer, with the macros that Mainsail's config brings.
    let can = false
    planar.commands().then((c) => { can = 'SET_PAUSE_AT_LAYER' in c; stops() }, () => {})
    let drawn
    function stops() {
        const p = planar.status['gcode_macro SET_PRINT_STATS_INFO']?.pause_at_layer, now = printing(planar) === path ? planar.status.print_stats?.info?.current_layer ?? 0 : 0, key = JSON.stringify([can, p, v.layer, printing(planar) === path, now >= v.layer + 1])
        pause.hidden = !can || !v.model || printing(planar) !== path
        if (key === drawn || pause.hidden) return
        drawn = key
        const add = button(`After layer ${v.layer + 1}`, () => planar.run(`SET_PAUSE_AT_LAYER ENABLE=1 LAYER=${v.layer + 1}`), { icon: 'pause', small: true })
        add.lock(now > v.layer + 1 ? 'This layer is printed already' : null)
        pause.replaceChildren(h('.ph', h('h2', 'Pause'), add), p?.enable ? h('.rw', h('span', `Layer ${p.layer}`), button('', () => planar.run('SET_PAUSE_AT_LAYER ENABLE=0'), { icon: 'x', small: true, name: 'Don\'t pause there' })) : '')
    }

    function track() { if (following && v.model) { const f = v.find(planar.status.virtual_sdcard?.file_position ?? 0); choose(f.layer, f.to) } }
    function choosePath(p) {
        path = p
        v.model = null
        times = []
        put(title, p ? filename(p).textContent ?? p : 'G-code')
        if (!p) { note.replaceChildren(h('p', 'Pick a file, and "See the G-code" in its menu.'), button('Files', () => planar.go('files.all'), { icon: 'folder' })); return paint() }
        following = printing(planar) === p
        paint()
        open(planar, note, p, (m) => { if (path !== p) return; v.show(m); pick.max = m.layers.length; following ? track() : choose(m.layers.length - 1) }, signal)
    }
    let seen = ''
    planar.watch({ ...FOLLOW, print_stats: ['filename', 'state', 'info'], 'gcode_macro SET_PRINT_STATS_INFO': ['pause_at_layer'] }, () => {
        // The file that was asked for, else the one that prints.
        const want = path ?? chosen ?? printing(planar) ?? (planar.status.print_stats?.filename || null)
        if (want !== path || (!want && !note.firstChild)) choosePath(want)
        else { paint(); track() }
        stops()
        const colors = v.model ? v.model.layers.map((l) => v.color(l.tool)).join() : ''
        if (colors !== seen) { seen = colors; lines(); side(); v.draw() }
    })
    planar.store.set('file', null)
}
