// The boards, the host, its services, and what is wrong with any of them.
import { warnings } from './warnings.js'

export async function all(el, planar) {
    const { show } = await import('./page.js')
    if (!planar.signal.aborted) show(el, planar)
}
// The number in the menu, on every page.
export const watch = (planar) => { warnings(planar, (list) => planar.badge('all', list.length, list.length === 1 ? '1 warning' : `${list.length} warnings`)) }
