/** Web-only, scoped to marked PC assignment text fields. Never reads clipboard contents. */
export function installAssignmentPasteGuard(root: HTMLElement): () => void {
  const isEntry = (event: Event) => {
    const target = event.target as HTMLElement | null;
    return Boolean(target?.matches?.('input[id^="pc-assignment-entry-"], textarea[id^="pc-assignment-entry-"]'));
  };
  const prevent = (event: Event) => { if (isEntry(event)) event.preventDefault(); };
  const beforeInput = (event: Event) => {
    const inputType = (event as InputEvent).inputType;
    if (inputType?.startsWith('insertFromPaste') || inputType === 'insertFromDrop') prevent(event);
  };
  const keyDown = (event: Event) => {
    const key = event as KeyboardEvent;
    if ((key.ctrlKey || key.metaKey) && key.key.toLowerCase() === 'v' || key.shiftKey && key.key === 'Insert') prevent(event);
  };
  const listeners: readonly [string, EventListener][] = [
    ['paste', prevent], ['drop', prevent], ['beforeinput', beforeInput], ['keydown', keyDown],
  ];
  listeners.forEach(([type, listener]) => root.addEventListener(type, listener, true));
  return () => listeners.forEach(([type, listener]) => root.removeEventListener(type, listener, true));
}
