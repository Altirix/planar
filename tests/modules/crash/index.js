export function start() { if (!window.fixed) throw new Error('no start') }
export function late(el, planar) { el.textContent = 'fine'; planar.watch(['extruder'], (s) => { el.textContent = 'fine ' + s.extruder.temperature; if (s.extruder.temperature > 100 && !window.fixed) throw new Error('late') }) }
