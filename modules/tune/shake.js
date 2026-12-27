// What Shake&Tune measured, drawn here instead of its pictures. It writes a .json next to each .png (klipper-config).
import { homed } from './run.js'
import { chart, heat } from './chart.js'

const real = async (planar, name) => { const c = await planar.commands(); return name in c ? name : '_' + name }

// The results of one kind, newest first, and the one that is open.
function results(planar, type, folder, show) {
    const { h, day, clock, fail } = planar.ui
    const card = h('.card.past', { hidden: true }, h('.ph', h('h2', 'Earlier')), h('.list')), list = card.lastChild, cache = new Map()
    let files = [], on
    const get = (f) => { const k = f.path + f.modified; if (!cache.has(k)) cache.set(k, fetch(`${planar.url}/server/files/config/${f.path.split('/').map(encodeURIComponent).join('/')}?${f.modified}`, { signal: planar.signal }).then((r) => { if (!r.ok) throw new Error(`The result could not be read (${r.status})`); return r.json() }).catch((e) => { cache.delete(k); throw e })); return cache.get(k) }
    async function open(f) {
        on = f
        mark()
        const r = await get(f)
        if (on !== f || planar.signal.aborted) return
        if (r.format !== 1 || r.type !== type) throw new Error(`This result is not one Planar can read: ${r.type}, format ${r.format}`)
        show(r.data, f, r)
    }
    const mark = () => { for (const b of list.children) b.ariaPressed = String(b.dataset.path === on?.path) }
    let filter = () => true, newest
    function draw() {
        const l = files.filter(filter)
        card.hidden = l.length < 2
        list.replaceChildren(...l.map((f) => h('button.rw', { type: 'button', data: { path: f.path }, onclick: () => open(f).catch(fail) }, h('b', `${day(f.modified)} ${clock(f.modified * 1000)}`), h('span.r.muted', (/_([A-Z]{1,2})\.json$/i.exec(f.path)?.[1] ?? '').toUpperCase()))))
        // A new one opens by itself, else what is open stays open.
        if (l[0]?.path !== newest || !l.some((f) => f.path === on?.path)) { newest = l[0]?.path; l[0] ? open(l[0]).catch(fail) : (on = null, show(null)) }
        else mark()
    }
    async function load() {
        const all = await planar.call('server.files.list', { root: 'config' })
        files = all.filter((f) => /shaketune/i.test(f.path) && f.path.includes(`/${folder}/`) && f.path.endsWith('.json')).sort((a, b) => b.modified - a.modified)
        draw()
    }
    let timer
    planar.on('notify_filelist_changed', (e) => { if (e?.item?.root !== 'config') return; clearTimeout(timer); timer = setTimeout(() => load().catch(fail), 700) })
    planar.on('state', (s) => s === 'ready' && load().catch(fail))
    planar.onClose(() => clearTimeout(timer))
    return { card, load: () => load().catch(fail), filter(fn) { filter = fn; newest = null; draw() } }
}
const frame = (h, bar, left, ...side) => h('.two', h('.acts.bar', bar), left, h('.side', side))
const empty = (h, text) => h('.empty', text)

export function shapers(el, planar) {
    const { h, icon, button, put, quote, toast } = planar.ui
    let axis = planar.store.get('axis', 'X'), data, pick
    const pad = chart(planar, { unit: 'Hz' }), spec = h('canvas.spec', { role: 'img', ariaLabel: 'How strong each frequency was while the test went through all of them' }), left = h('.equip.graph', pad.el, spec), none = h('.equip.graph', { hidden: true }, empty(h, 'Nothing measured yet'))
    const name = h('b'), freq = h('span.muted'), accel = h('b'), rest = h('b'), rows = h('.list')
    const head = h('.card.in.head', h('.huge', name, freq), h('.facts', h('span', { title: 'The most acceleration that stays sharp' }, icon('speed'), accel, 'mm/s²'), h('span', { title: 'Vibration that is left' }, icon('wave'), rest, 'left')))
    const go = button('Measure', async () => homed(planar, `${await real(planar, 'AXES_SHAPER_CALIBRATION')} AXIS=${axis}`), { icon: 'wave', kind: 'primary', idle: true })
    const save = button('Use and save', async () => {
        const s = data.shapers[pick], all = await planar.commands()
        const set = `SET_INPUT_SHAPER SHAPER_TYPE_${axis}=${quote(s.name.toLowerCase())} SHAPER_FREQ_${axis}=${s.freq}` + (data.zeta ? ` DAMPING_RATIO_${axis}=${data.zeta.toFixed(4)}` : '')
        if ('KEEP_INPUT_SHAPER' in all) { if (await planar.save(set + '\nKEEP_INPUT_SHAPER')) toast('Saved') } else { await planar.run(set); toast('In use until Klipper restarts') }
    }, { icon: 'save', idle: true })
    const choose = h('span.acts', ['X', 'Y'].map((a) => button(a, () => { axis = a; planar.store.set('axis', a); sides(); r.filter(mine) }, { name: `Axis ${a}` })))
    const sides = () => { for (const b of choose.children) b.ariaPressed = String(b.textContent === axis); go.lastChild.data = `Measure ${axis}` }
    const table = h('.card', rows)
    const r = results(planar, 'input shaper', 'input_shaper', (d) => {
        data = d
        left.hidden = head.hidden = table.hidden = !d
        none.hidden = !!d
        save.lock(d ? null : 'Measure first')
        if (!d) return
        const best = d.shaper_choices?.[0]?.toLowerCase()
        pick = Math.max(0, d.shapers.findIndex((s) => s.name.toLowerCase() === best))
        spec.hidden = !d.pdata?.length
        if (d.pdata?.length) heat(spec, d.pdata.map((row) => row.filter((_, i) => d.bins[i] <= d.max_freq)))
        draw()
    })
    // Its file names end in the axis. One without is shown for both.
    const mine = (f) => { const m = /_([XY])\.json$/i.exec(f.path); return !m || m[1].toUpperCase() === axis }
    function draw() {
        const { psd_sum: psd, freq_bins: bins } = data.calibration_data, s = data.shapers[pick], top = Math.max(...psd) * 1.08
        const val = (f) => { const step = s.freq_bins[1] - s.freq_bins[0], i = Math.round((f - s.freq_bins[0]) / step); return s.vals[Math.max(0, Math.min(s.vals.length - 1, i))] }
        put(name, s.name.toUpperCase().replace('_EI', '')); put(freq, `${s.freq.toFixed(1)} Hz`); put(accel, Math.round(s.max_accel / 100) * 100); put(rest, (100 * s.vibrs).toFixed(1) + '%')
        const peak = data.peaks_freqs?.length ? data.peaks_freqs.reduce((a, b, i) => (psd[data.peaks[i]] > psd[data.peaks[a]] ? i : a), 0) : -1
        pad.set({ lines: [{ name: 'measured', x: bins, y: psd, color: '--s1', fill: true }, { name: `with ${s.name.toUpperCase()}`, x: bins, y: psd.map((v, i) => v * val(bins[i])), color: '--s2' }], x: [0, data.max_freq], y: [0, top], mark: peak < 0 ? null : { x: data.peaks_freqs[peak], text: `${data.peaks_freqs[peak].toFixed(1)} Hz` } })
        rows.replaceChildren(...data.shapers.map((x, i) => h('button.rw.five', { type: 'button', ariaPressed: String(i === pick), onclick: () => { pick = i; draw() } }, h('b', x.name.toUpperCase().replace('_EI', '')), h('span.muted', `${x.freq.toFixed(1)} Hz`), h('span.r', (100 * x.vibrs).toFixed(1) + '%'), h('span.r.muted', (x.max_accel / 1000).toFixed(1) + 'k'))))
    }
    el.append(frame(h, [go, choose, h('span.push', save)], h('.both1', left, none), head, table, r.card))
    sides()
    r.filter(mine)
    r.load()
}

export function belts(el, planar) {
    const { h, button, put } = planar.ui
    const pad = chart(planar, { unit: 'Hz' }), left = h('.equip.graph', pad.el), none = h('.equip.graph', { hidden: true }, empty(h, 'Nothing measured yet')), same = h('b'), say = h('p'), health = h('p.muted'), peaks = h('.list')
    const head = h('.card.in.head', h('.huge', same, h('span.muted', 'the same')), say, health), table = h('.card', h('.ph', h('h2', 'Peaks'), h('span.muted', 'A, B')), peaks)
    const r = results(planar, 'belts comparison', 'belts', (d) => {
        left.hidden = head.hidden = !d
        none.hidden = !!d
        table.hidden = !d?.signal1.paired_peaks?.length
        if (!d) return
        put(same, Math.round(d.similarity_factor) + '%')
        put(health, d.mhi ?? '')
        const pairs = [...(d.signal1.paired_peaks ?? [])].sort((a, b) => a[0][1] - b[0][1])
        // The tighter a belt, the higher it rings.
        const off = pairs.length ? pairs.reduce((s, [a, b]) => s + (a[1] - b[1]) / a[1], 0) / pairs.length : 0
        put(say, !pairs.length ? 'No peak is in both. Check the belts and the pulleys.' : Math.abs(off) < 0.02 ? 'Both are as tight.' : `${off > 0 ? 'B' : 'A'} is looser: tighten it a little.`)
        say.className = pairs.length && Math.abs(off) < 0.02 ? 'ok' : 'warn'
        peaks.replaceChildren(...pairs.map(([a, b], i) => h('.rw.three', h('span.muted', String(i + 1)), h('b', `${a[1].toFixed(1)} Hz`), h('b', `${b[1].toFixed(1)} Hz`))))
        const top = Math.max(...d.signal1.psd, ...d.signal2.psd) * 1.08
        pad.set({ lines: [{ name: 'belt A', x: d.signal1.freqs, y: d.signal1.psd, color: '--s1' }, { name: 'belt B', x: d.signal2.freqs, y: d.signal2.psd, color: '--s2' }], x: [0, d.max_freq], y: [0, top] })
    })
    el.append(frame(h, [button('Compare belts', async () => homed(planar, await real(planar, 'COMPARE_BELTS_RESPONSES')), { icon: 'wave', kind: 'primary', idle: true })], h('.both1', left, none), head, table, r.card))
    r.load()
}

export function speeds(el, planar) {
    const { h, button, put } = planar.ui
    const pad = chart(planar, { unit: 'mm/s' }), left = h('.equip.graph', pad.el), none = h('.equip.graph', { hidden: true }, empty(h, 'Nothing measured yet')), even = h('b'), ring = h('p.muted'), quiet = h('.list'), angles = h('.list')
    const head = h('.card.in.head', h('.huge', even, h('span.muted', 'even left and right')), ring), one = h('.card', h('.ph', h('h2', 'Quiet speeds'), h('span.muted', 'mm/s')), quiet), two = h('.card', h('.ph', h('h2', 'Quiet angles')), angles)
    const r = results(planar, 'vibrations profile', 'vibrations', (d) => {
        left.hidden = head.hidden = one.hidden = two.hidden = !d
        none.hidden = !!d
        if (!d) return
        const v = d.vibration_metric ?? d.sp_max_energy, x = d.all_speeds, low = Math.min(...v), high = Math.max(...v), at = v.indexOf(high), range = ([a, b], l) => [l[Math.min(a, l.length - 1)], l[Math.min(b, l.length - 1)]]
        const good = d.good_speeds.map((g) => range(g, x)).sort((a, b) => a[0] - b[0])
        put(even, Math.round(d.symmetry_factor) + '%')
        put(ring, d.motor_fr ? `The motors ring at ${Math.round(d.motor_fr)} Hz.` : '')
        quiet.replaceChildren(...good.map(([a, b]) => h('.rw', h('b', `${Math.round(a)} to ${Math.round(b)}`), '')))
        angles.replaceChildren(...d.good_angles.map((g) => range(g, d.all_angles)).sort((a, b) => a[0] - b[0]).map(([a, b]) => h('.rw', h('b', `${Math.round(a)}° to ${Math.round(b)}°`), '')))
        two.hidden = !d.good_angles.length
        one.hidden = !good.length
        pad.set({ lines: [{ name: 'vibration', x, y: v, color: '--s1', fill: true }], x: [x[0], x.at(-1)], y: [Math.min(0, low), high * 1.1], bands: good, bandName: 'quiet speeds', mark: { x: x[at], text: `loudest: ${Math.round(x[at])}` } })
    })
    el.append(frame(h, [button('Measure speeds', async () => homed(planar, await real(planar, 'CREATE_VIBRATIONS_PROFILE')), { icon: 'wave', kind: 'primary', idle: true })], h('.both1', left, none), head, one, two, r.card))
    r.load()
}
