/**
 * Copy text to the clipboard.
 *
 * Prefers the async Clipboard API (available on HTTPS and localhost). On
 * non-secure origins `navigator.clipboard` is undefined, so fall back to a
 * hidden textarea + execCommand, which still works in every current browser.
 */
export async function copyText(text: string): Promise<boolean> {
    if (!text) return false

    try {
        if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text)
            return true
        }
    } catch {
        // Permission denied or insecure context: try the legacy path below.
    }

    try {
        const textarea = document.createElement('textarea')
        textarea.value = text
        textarea.setAttribute('readonly', '')
        textarea.style.position = 'fixed'
        textarea.style.top = '0'
        textarea.style.left = '0'
        textarea.style.opacity = '0'
        textarea.style.pointerEvents = 'none'
        document.body.appendChild(textarea)
        textarea.focus()
        textarea.select()
        textarea.setSelectionRange(0, textarea.value.length)
        const copied = document.execCommand('copy')
        document.body.removeChild(textarea)
        return copied
    } catch {
        return false
    }
}
