import type { ClientMeetingVerificationResponse } from '../../types/crm';
type Entry = { records?: ClientMeetingVerificationResponse[]; date?: string; dirty: boolean; controller?: AbortController; flight?: Promise<ClientMeetingVerificationResponse[]> };

// Requests belong to the account, not the lifetime of the dashboard component.
export class BusinessGeneratedCache {
  private entries = new Map<string, Entry>();
  peek(scope: string) { return this.entries.get(scope)?.records; }
  fresh(scope: string, date: string) { const entry = this.entries.get(scope); return Boolean(entry?.records && entry.date === date && !entry.dirty); }
  invalidate(scope: string) {
    const entry = this.entries.get(scope);
    if (entry) { entry.dirty = true; entry.controller?.abort(); entry.flight = undefined; }
  }
  clear = () => { this.entries.forEach(entry => entry.controller?.abort()); this.entries.clear(); };
  load(scope: string, date: string, read: (signal: AbortSignal) => Promise<ClientMeetingVerificationResponse[]>) {
    let entry = this.entries.get(scope);
    if (!entry) { entry = { dirty: true }; this.entries.set(scope, entry); }
    if (this.fresh(scope, date)) return Promise.resolve(entry.records!);
    if (entry.flight && entry.date === date) return entry.flight;
    entry.controller?.abort();
    const controller = new AbortController(), current = entry;
    entry.controller = controller; entry.date = date; entry.dirty = true;
    const flight = read(controller.signal).then(records => {
      if (controller.signal.aborted || this.entries.get(scope) !== current) throw new Error('Business request cancelled.');
      current.records = records; current.dirty = false;
      return records;
    }).finally(() => { if (current.flight === flight) current.flight = undefined; });
    entry.flight = flight;
    return flight;
  }
}
