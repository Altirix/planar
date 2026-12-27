export function line() { if (window.badFiller) throw new Error('filler'); return 'from the filler' }
export function page(el, planar) { const b = document.createElement('button'); b.textContent = 'Home'; b.onclick = () => planar.run('G28'); el.append(b) }
