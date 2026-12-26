// One picture of a filament unit, whoever drives it. Happy Hare calls a lane a gate and counts from 0, AFC gives them names.
// `share`: two tools may use one lane.
//   { name, units: [{ name, lanes, dry }], lanes: [lane], active, reach, sensors, action, changes, problem, on }
//   lane: { id, name, color, material, weight, full, spool, state: 'ready' | 'empty' | 'unknown', tools, partner }
// `reach` is how far the filament is, from 0 at its lane to 1 at the nozzle.
const hex = (c) => { const v = Array.isArray(c) ? c.map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('') : String(c ?? ''); return /^#?[0-9a-f]{6}/i.test(v) ? '#' + v.replace('#', '').slice(0, 6) : null }
const positive = (v) => (v > 0 ? v : null)

export const WANT = { mmu: null, mmu_machine: null, AFC: null, 'AFC_stepper *': null, 'AFC_lane *': null, 'AFC_hub *': ['state', 'lanes'], 'AFC_extruder *': ['tool_start_status', 'tool_end_status', 'lane_loaded', 'on_shuttle'] }
export const read = (s) => (s.mmu?.num_gates != null ? happyHare(s) : s.AFC?.lanes ? afc(s) : null)

const REACH = { '-1': 0.4, 0: 0, 1: 0.25, 2: 0.3, 3: 0.55, 4: 0.8, 5: 0.84, 6: 0.86, 7: 0.88, 8: 0.92, 9: 0.96, 10: 1 }
const DOING = { Loading: 'Loading', Unloading: 'Unloading', 'Loading Ext': 'Loading', 'Exiting Ext': 'Unloading', 'Forming Tip': 'Shaping the tip', 'Cutting Tip': 'Cutting', 'Cutting Filament': 'Cutting', Heating: 'Heating', Checking: 'Checking', Homing: 'Homing', Selecting: 'Selecting', Purging: 'Purging', Preload: 'Loading the lane' }
function happyHare({ mmu: m, mmu_machine: machine }) {
    const lanes = Array.from({ length: m.num_gates }, (_, g) => ({
        id: g, name: `Gate ${g}`, color: hex(m.gate_color?.[g]) ?? (m.gate_color?.[g] ? hex(m.gate_color_rgb?.[g]) : null), material: m.gate_material?.[g] ?? '',
        weight: positive(m.gate_remaining_weight?.[g]), full: positive(m.gate_initial_weight?.[g]), spool: positive(m.gate_spool_id?.[g]),
        state: m.gate_status?.[g] > 0 ? 'ready' : m.gate_status?.[g] === 0 ? 'empty' : 'unknown',
        tools: (m.ttg_map ?? []).flatMap((x, t) => (x === g ? [t] : [])),
        // Lanes of one group take over from each other, the next one first.
        partner: null,
    }))
    const groups = m.endless_spool_groups ?? []
    if (m.endless_spool_enabled) for (const l of lanes) for (let i = 1; i < lanes.length; i++) { const o = (l.id + i) % lanes.length; if (groups[o] === groups[l.id]) { l.partner = o; break } }
    const units = Object.entries(machine ?? {}).filter(([k, u]) => /^unit_\d+$/.test(k) && u?.num_gates).map(([, u], i) => ({
        id: i, name: u.display_name || u.name || `Unit ${i + 1}`, lanes: lanes.slice(u.first_gate, u.first_gate + u.num_gates),
        dry: u.filament_heater || u.filament_heaters ? { on: m.drying?.[i] ?? null, heater: u.filament_heater } : null, air: u.environment_sensor ?? null,
    }))
    const loaded = m.filament_pos > 0 || m.filament_pos === -1, total = m.slicer_tool_map?.total_toolchanges, near = (re) => { const k = Object.keys(m.sensors ?? {}).find((n) => re.test(n) && m.sensors[n] != null); return k ? m.sensors[k] : null }
    return {
        name: 'Happy Hare', on: m.enabled !== false, lanes, units: units.length ? units : [{ id: 0, name: 'Unit', lanes }], active: m.gate >= 0 ? m.gate : null, bypass: m.gate === -2, share: true,
        reach: m.filament_pos === 3 && m.bowden_progress >= 0 ? 0.3 + 0.005 * m.bowden_progress : REACH[m.filament_pos] ?? 0, loaded, sensors: [near(/shared|mmu_gate$/), near(/^toolhead$/) ?? near(/^extruder$/)],
        action: DOING[m.action] ?? '', changes: total > 0 ? [m.num_toolchanges ?? 0, total] : null, problem: m.is_paused ? m.reason_for_pause || 'It waits for you' : '', hint: m.pause_hint || '',
        load: (id) => (loaded ? 'MMU_UNLOAD\n' : '') + `MMU_SELECT GATE=${id}\nMMU_LOAD`, unload: () => 'MMU_UNLOAD', eject: (id) => `MMU_EJECT GATE=${id}`, check: (id) => (id == null ? 'MMU_CHECK_GATE ALL=1' : `MMU_CHECK_GATE GATE=${id}`), pass: () => 'MMU_SELECT BYPASS=1',
        setTool: (id, t) => `MMU_TTG_MAP TOOL=${t} GATE=${id}`,
        setPartner(id, other) { const g = lanes.map((l) => groups[l.id] ?? l.id); g[id] = other == null ? Math.max(...g) + 1 : g[other]; return `MMU_ENDLESS_SPOOL ENABLE=1 GROUPS=${g.join()}` },
        setSpool: (id, s) => (s === 'none' ? `MMU_GATE_MAP GATE=${id} SPOOLID=-1 MATERIAL= COLOR= AVAILABLE=0` : `MMU_GATE_MAP GATE=${id} SPOOLID=${s.id}`),
        setFilament: (id, f, q) => `MMU_GATE_MAP GATE=${id} MATERIAL=${q(f.material)} COLOR=${f.color.replace('#', '')}` + (f.weight ? ` WEIGHT=${f.weight}` : '') + ' AVAILABLE=1',
        fixes: [['Look where it is', 'MMU_RECOVER', 'It reads the sensors again'], ['Unload', 'MMU_UNLOAD', 'Pull the filament back into its lane'], ['It is loaded', 'MMU_RECOVER LOADED=1', 'You pushed it to the nozzle by hand'], ['It is out', 'MMU_RECOVER LOADED=0', 'You pulled it back by hand']],
        dry: (u, temp, minutes) => `MMU_HEATER UNIT=${u} DRY=1 TEMP=${temp} TIMER=${minutes}`, dryStop: (u) => `MMU_HEATER UNIT=${u} STOP=1`,
    }
}

const STATES = { Loading: 'Loading', Unloading: 'Unloading', ToolSwap: 'Changing', ToolDock: 'Putting the tool away', ToolPickup: 'Taking the tool', Ejecting: 'Ejecting', Moving: 'Moving', Restoring: 'Going back' }
function afc(s) {
    const a = s.AFC, find = (kind, name) => s[`${kind} ${name}`], own = (n) => find('AFC_stepper', n) ?? find('AFC_lane', n) ?? {}
    const lanes = a.lanes.map((n) => {
        const l = own(n), maps = [l.map ?? []].flat()
        return { id: n, name: n[0].toUpperCase() + n.slice(1).replace(/_/g, ' ').replace(/([a-z])(\d)/i, '$1 $2'), color: hex(l.color), material: l.material ?? '', weight: positive(l.weight), full: positive(l.initial_weight), spool: positive(l.spool_id), unit: l.unit, hub: l.hub,
            state: l.load || l.prep || l.tool_loaded ? 'ready' : 'empty', tools: maps.map((m) => +/^T(\d+)$/i.exec(m)?.[1]).filter((t) => t >= 0), partner: a.lanes.includes(l.runout_lane) ? l.runout_lane : null }
    })
    const byUnit = new Map()
    for (const l of lanes) byUnit.set(l.unit, [...byUnit.get(l.unit) ?? [], l])
    const active = a.current_load || a.current_lane || null, l = active ? own(active) : {}, hub = find('AFC_hub', l.hub)?.state ?? null, tool = find('AFC_extruder', l.extruder), head = tool ? !!(tool.tool_start_status || tool.tool_end_status) : null
    const text = a.message?.message ?? ''
    return {
        name: 'AFC', on: true, lanes, units: [...byUnit].map(([n, list], id) => ({ id, name: String(n ?? 'Unit').replace(/_/g, ' '), lanes: list })), active, bypass: !!a.bypass_state, share: !!a.multiple_tool_mapping,
        reach: l.tool_loaded ? 1 : head ? 0.9 : hub ? 0.55 : active ? 0.2 : 0, loaded: !!a.current_load, sensors: [hub, head],
        action: STATES[a.current_state] ?? '', changes: a.number_of_toolchanges > 0 ? [a.current_toolchange, a.number_of_toolchanges] : null, problem: a.error_state ? text || 'It needs you' : a.message?.type === 'error' ? text : '', hint: '',
        load: (id) => (a.current_load ? 'TOOL_UNLOAD\n' : '') + `TOOL_LOAD LANE=${id}`, unload: () => 'TOOL_UNLOAD', eject: (id) => `LANE_UNLOAD LANE=${id}`, check: null, pass: null,
        setTool: (id, t) => `SET_MAP LANE=${id} MAP=T${t}`, setPartner: (id, other) => `SET_RUNOUT LANE=${id} RUNOUT=${other ?? 'NONE'}`,
        setSpool: (id, v) => `SET_SPOOL_ID LANE=${id} SPOOL_ID=${v === 'none' ? '' : v.id}`,
        setFilament: (id, f, q) => [`SET_MATERIAL LANE=${id} MATERIAL=${q(f.material)}`, `SET_COLOR LANE=${id} COLOR=${f.color.replace('#', '')}`, f.weight && `SET_WEIGHT LANE=${id} WEIGHT=${f.weight}`].filter(Boolean).join('\n'),
        fixes: [['Unload', 'TOOL_UNLOAD', 'Pull the filament back into its lane'], ['It is out', 'UNSET_LANE_LOADED', 'You pulled it back by hand'], ['Clear the error', 'RESET_FAILURE\nAFC_CLEAR_MESSAGE', 'It is solved']],
    }
}
