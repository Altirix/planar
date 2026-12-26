// What SAVE_CONFIG would write. The config is in git, so the values are shown as text to commit.
import { P, ask, button, config, dialog, gcode, h, toast } from './core.js'

export function asText(items) {
    return Object.entries(items ?? {}).map(([section, options]) => options == null
        ? `# Klipper removes [${section}]`
        : `[${section}]\n` + Object.entries(options).map(([k, v]) => {
            const value = String(v).replace(/^\n+/, '')
            return value.includes('\n') || String(v).startsWith('\n') ? `${k}:\n${value.split('\n').map((l) => '  ' + l.trim()).join('\n')}` : `${k}: ${value}`
        }).join('\n')).join('\n\n') + '\n'
}

export function copyBox(text) {
    const area = h('textarea.code', { readOnly: true, rows: Math.min(16, text.split('\n').length), value: text, ariaLabel: 'Config' })
    const copy = button('Copy', async () => {
        // The clipboard API needs HTTPS, which a printer on the LAN does not have.
        area.select()
        if (navigator.clipboard) await navigator.clipboard.writeText(text)
        else document.execCommand('copy')
        toast('Copied')
    }, { kind: 'primary' })
    return { area, copy }
}

export function show() {
    const { area, copy } = copyBox(asText(P.configfile.save_config_pending_items))
    const d = dialog('New calibration values', [
        h('p', 'They work until Klipper restarts. To keep them, commit them to the config repo.'), area,
        config.calibration && h('p', h('a', { href: config.calibration, target: '_blank', rel: 'noreferrer' }, 'Open the calibration file on GitHub')),
        h('p.note', 'A printer that has started before reads its own saved values first. So save them on the printer too, or the old ones win.'),
    ], [
        h('button.quiet', { value: '' }, 'Close'),
        button('Save on the printer', async () => {
            const { print_stats } = P
            if (['printing', 'paused'].includes(print_stats?.state)) throw new Error('Klipper restarts to save. Wait for the print to end.')
            if (await ask('Save and restart Klipper?', { text: 'SAVE_CONFIG writes the values to printer.cfg on the printer.', ok: 'Save and restart' })) { d.close(); await gcode('SAVE_CONFIG') }
        }), copy,
    ], { className: 'wide' })
}
