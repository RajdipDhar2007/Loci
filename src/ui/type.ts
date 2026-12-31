/** The formula box that was used last, so the on-screen keys know where to write. */
let last: HTMLInputElement | null = null;
export const remember = (el: HTMLInputElement | null) => { last = el; };
export function press(text: string, back = 0) {
  if (!last?.isConnected) return false; if (document.activeElement !== last) last.focus();
  if (text === '\b') document.execCommand('delete'); else document.execCommand('insertText', false, text); if (back) { const p = (last.selectionStart ?? 0) - back; last.setSelectionRange(p, p); } return true;
}
export const nudge = (d: number) => { if (!last?.isConnected) return; last.focus(); const p = Math.max(0, (last.selectionStart ?? 0) + d); last.setSelectionRange(p, p); };
export const enter = () => last?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
