import type { ClientMeetingResponse, ClientWorkFollowResponse } from '../../types/crm';

export type ClientDashboardSnapshot = {
  clients: ClientWorkFollowResponse[];
  meetings: ClientMeetingResponse[];
  clientsReady: boolean;
  meetingsReady: boolean;
  loading: boolean;
  clientError: string | null;
  meetingError: string | null;
};
type Entry = { snapshot: ClientDashboardSnapshot; flight?: Promise<void>; controller?: AbortController; completedAt: number; refreshAfterFlight?: boolean };
type Dependencies = {
  scope: () => number;
  directory: (valid: () => boolean, publish: (clients: ClientWorkFollowResponse[]) => void, force: boolean) => Promise<void>;
  meetings: (employeeCode: string, signal: AbortSignal) => Promise<ClientMeetingResponse[]>;
  now?: () => number;
};
const empty = (): ClientDashboardSnapshot => ({ clients: [], meetings: [], clientsReady: false, meetingsReady: false, loading: false, clientError: null, meetingError: null });
const message = (error: unknown) => error instanceof Error ? error.message : 'Dashboard data could not be loaded.';

// One request set shared by task cards, meeting counts, status and trends.
export class ClientDashboardStore {
  private entries = new Map<string, Entry>();
  private listeners = new Set<() => void>();
  constructor(private reads: Dependencies) {}
  private entry(employeeCode: string) {
    const key = `${this.reads.scope()}:${employeeCode}`;
    let entry = this.entries.get(key);
    if (!entry) { entry = { snapshot: empty(), completedAt: 0 }; this.entries.set(key, entry); }
    return entry;
  }
  getSnapshot = (employeeCode: string) => this.entry(employeeCode).snapshot;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private publish(entry: Entry, patch: Partial<ClientDashboardSnapshot>) {
    entry.snapshot = { ...entry.snapshot, ...patch };
    this.listeners.forEach(listener => listener());
  }
  clear = () => {
    this.entries.forEach(entry => entry.controller?.abort());
    this.entries.clear();
    this.listeners.forEach(listener => listener());
  };
  ensure(employeeCode: string, force = false): Promise<void> {
    if (!employeeCode || this.reads.scope() < 0) return Promise.resolve();
    const entry = this.entry(employeeCode), scope = this.reads.scope();
    if (entry.flight) { if (force) entry.refreshAfterFlight = true; return entry.flight; }
    const now = this.reads.now ?? Date.now;
    if (!force && entry.snapshot.clientsReady && entry.snapshot.meetingsReady) return Promise.resolve();
    const controller = new AbortController();
    entry.controller = controller;
    const valid = () => !controller.signal.aborted && this.reads.scope() === scope;
    let latestClients = entry.snapshot.clients;
    this.publish(entry, { loading: true, clientError: null, meetingError: null });
    entry.flight = Promise.all([
      this.reads.directory(valid, clients => {
        latestClients = clients;
        if (valid() && !entry.snapshot.clientsReady) this.publish(entry, { clients });
      }, force)
        .then(() => { if (valid()) this.publish(entry, { clients: latestClients, clientsReady: true }); })
        .catch(error => { if (valid()) this.publish(entry, { clientError: message(error) }); }),
      this.reads.meetings(employeeCode, controller.signal)
        .then(meetings => { if (valid()) this.publish(entry, { meetings, meetingsReady: true }); })
        .catch(error => { if (valid()) this.publish(entry, { meetingError: message(error) }); }),
    ]).then(() => {
      if (valid()) { entry.completedAt = now(); this.publish(entry, { loading: false }); }
    }).finally(() => {
      entry.flight = undefined;
      if (valid() && entry.refreshAfterFlight) {
        entry.refreshAfterFlight = false;
        void this.ensure(employeeCode, true);
      }
    });
    return entry.flight;
  }
  refreshActive = () => {
    if (!this.listeners.size) return;
    const prefix = `${this.reads.scope()}:`;
    for (const key of this.entries.keys()) if (key.startsWith(prefix)) void this.ensure(key.slice(prefix.length), true);
  };
}
