// Saved calibration on its way to git, and giving this host its key. klipper-config does the work, this shows it.
const read = async (planar, path) => {
    const r = await fetch(planar.url + path, { cache: 'no-store', signal: AbortSignal.any([planar.signal, AbortSignal.timeout(8000)]) })
    if (r.status === 404) return null
    if (!r.ok) throw new Error(`The host answered ${r.status}`)
    // A web server without this file may answer with its start page.
    return r.json().catch(() => null)
}
// { saves, error, next_try, incoming }, or null without the sync or before its first run.
export const status = (planar) => read(planar, '/server/files/config/calibration/status.json').catch(() => null)

// The key comes from this address and never from Moonraker's files: anyone on the network can write those,
// and could put their own key in front of the user. What does not look right is not shown.
async function connection(planar) {
    const c = await read(planar, '/calibration/connection.json')
    if (!c || c.version !== 1) return null
    const { title, public: line, fingerprint } = c.key ?? {}
    const ok = /^(ssh-ed25519|ecdsa-sha2-\S+|ssh-rsa) [A-Za-z0-9+/=]+( [\w@.:+-]+)?$/.test(line ?? '') && /^[\w@.:+() -]{1,100}$/.test(title ?? '')
    return { ...c, repo: /^[\w.-]+\/[\w.-]+$/.test(c.repo ?? '') ? c.repo : null, key: ok ? { title, line, fingerprint } : null }
}
export const push = async (planar) => {
    const body = new FormData()
    body.append('root', 'config')
    body.append('file', new File([], 'calibration-push'))
    const r = await fetch(planar.url + '/server/files/upload', { method: 'POST', body, signal: AbortSignal.timeout(10000) })
    if (!r.ok) throw new Error((await r.json().catch(() => null))?.error?.message ?? `Moonraker answered ${r.status}`)
}

const STATES = {
    connected: ['ok', 'ok', 'Connected', 'Saved values go to git by themselves.'],
    not_added: ['warn', 'warn', 'GitHub does not know this key yet', 'Add it once, with write access.'],
    read_only: ['warn', 'warn', 'The key may only read', 'Delete it on GitHub and add it again, with write access.'],
    offline: ['warn', 'warn', 'GitHub can\'t be reached', 'Is the printer\'s host online?'],
    error: ['bad', 'warn', 'It does not work', ''],
    unknown: ['muted', 'clock', 'Not tested yet', ''],
}
const later = (ms, signal) => new Promise((r, no) => { const t = setTimeout(r, ms); signal.addEventListener('abort', () => { clearTimeout(t); no(new Error('Closed')) }, { once: true }) })

export function connect(planar, changed = () => {}) {
    const { h, icon, button, dialog, toast, day, clock } = planar.ui
    const body = h('.connect'), test = button('Test connection', () => check(), { icon: 'git', kind: 'primary' })
    const d = dialog('Connect to git', body, [test, button('Close', () => d.close())], { icon: 'git', width: 640 })
    let now = null
    const say = (text) => body.replaceChildren(h('p', text))
    // The whole box is the button.
    const line = (what, text) => {
        const code = h('code', text), mark = h('span', icon('copy'))
        let back
        const b = h('button.copy', { type: 'button', title: 'Click to copy', ariaLabel: `Copy ${what.toLowerCase()}` }, code, mark)
        b.onclick = async () => {
            try { await copyText(text) } catch {
                getSelection().selectAllChildren(code)
                return toast('The browser did not allow it. It is selected, press Ctrl+C.', 'bad')
            }
            toast(`${what} copied`)
            mark.replaceChildren(icon('ok'))
            clearTimeout(back)
            back = setTimeout(() => mark.replaceChildren(icon('copy')), 2000)
        }
        return b
    }
    function draw(c) {
        now = c
        test.hidden = !c
        if (!c) return say('This printer\'s host does not send saved values to git. That is switched on in its Nix config, with klipper-config\'s calibrationSync.')
        const [kind, i, name, text] = STATES[c.state] ?? STATES.unknown, when = c.checked && new Date(c.checked * 1000)
        const url = c.repo && `https://github.com/${c.repo}/settings/keys`
        const steps = !c.key ? [h('p.bad', 'The host gave no key that can be shown safely. Look at its service first.')]
            : [h('h2', `The key of ${c.host ?? planar.printer}`), line('The key', c.key.line), h('small.fp', c.key.fingerprint ?? ''),
                c.repo ? h('ol', h('li', h('a.btn', { href: url + '/new', target: '_blank', rel: 'noopener' }, 'Open the deploy keys on GitHub')), h('li', `Title: ${c.key.title}. Paste the key.`), h('li', h('b', 'Tick "Allow write access".'), ' Then test the connection here.'))
                    : h('p', 'This repo is not on GitHub. Add the key there, with write access.'),
                c.repo && h('details', h('summary', 'Or with one command'), line('The command', `gh api -X POST repos/${c.repo}/keys -f title="${c.key.title}" -f key="${c.key.line}" -F read_only=false`)),
                h('p.muted', 'The private half never leaves the host. The key opens this whole repo and nothing else, so look at the changes before you deploy.')]
        body.replaceChildren(h('.state', h(`span.${kind}`, icon(i)), h('div', h('b', name), h('small', [c.state === 'error' || c.state === 'offline' ? c.message || text : text, when && `Tested ${day(c.checked)} ${clock(when)}`].filter(Boolean).join(' ')))),
            ...(c.state === 'connected' ? [h('p.muted', [c.repo, c.file].filter(Boolean).join(', ')), h('details', h('summary', 'The key'), ...steps.slice(1, 3))] : steps))
    }
    async function check() {
        const before = now?.checked
        await push(planar)
        for (const end = Date.now() + 40000; Date.now() < end;) {
            await later(1000, d.signal).catch(() => {})
            if (d.signal.aborted) return
            const c = await connection(planar).catch(() => null)
            if (c && c.checked !== before) { draw(c); return changed() }
        }
        throw new Error('The host gave no answer to the test')
    }
    say('Asking the host…')
    test.hidden = true
    async function first() {
        // Right after a boot the host has not written it yet.
        for (let i = 0; i < 12 && !d.signal.aborted; i++) {
            const c = await connection(planar)
            if (d.signal.aborted) return
            draw(c)
            if (c && c.state !== 'unknown') return
            await later(6000, d.signal).catch(() => {})
        }
    }
    first().catch(() => say('The host did not answer. From here that also happens when its key may only be read on its own page: open this printer at its own address.'))
}

// The clipboard needs HTTPS, and printers have none. The old way still works there.
async function copyText(text) {
    if (navigator.clipboard) return navigator.clipboard.writeText(text)
    const t = Object.assign(document.createElement('textarea'), { value: text, readOnly: true })
    t.style.cssText = 'position:fixed;opacity:0'
    const box = document.querySelector('.dlg') ?? document.body // what is outside of a dialog can't get the focus
    box.append(t)
    t.select()
    const ok = document.execCommand('copy')
    t.remove()
    if (!ok) throw new Error('Copying is not allowed')
}

export function saves(planar, load) {
    const { h, icon, button, dialog, toast, day, clock } = planar.ui
    const body = h('.saves'), go = button('Push now', async () => { await push(planar); toast('Pushing'); for (const ms of [2000, 5000, 10000]) { await later(ms, d.signal).catch(() => {}); if (d.signal.aborted) return; await draw() } }, { icon: 'up', kind: 'primary' })
    const d = dialog('Saved values in git', body, [go, button('Connection…', () => { d.close(); connect(planar, load) }, { icon: 'git' })], { icon: 'git', width: 560 })
    async function draw() {
        const s = await load()
        if (d.signal.aborted) return
        const list = s?.saves ?? []
        go.hidden = !s
        body.replaceChildren(...[
            s?.error && h('p.alarm', icon('warn'), h('span', s.error.message, s.next_try > Date.now() / 1000 && ` Next try ${clock(s.next_try * 1000)}.`)),
            s?.incoming?.length > 0 && h('.incoming', h('b', 'Changed in git by hand'), ...s.incoming.map((t) => h('small', t)), button('Use these', async () => { await planar.run('TAKE_CALIBRATION'); toast('Taken from git'); await draw() }, { icon: 'load', idle: true, name: 'Use the values from git' })),
            ...list.map((v) => h('.rw', h('span.' + (v.commit ? 'ok' : 'warn'), icon(v.commit ? 'ok' : 'clock')), h('div', h('b', v.text.join(', ') || 'Saved'), h('small', `${day(v.time)} ${clock(v.time * 1000)}`)), h('span.muted', v.commit ? v.commit.slice(0, 7) : 'waiting'))),
            !list.length && h('p.muted', s ? 'Nothing was saved yet.' : 'Not connected to git. Saved values stay on the printer.'),
        ].filter(Boolean))
    }
    draw()
}
