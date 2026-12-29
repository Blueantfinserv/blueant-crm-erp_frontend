import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { SecureStorageService } from '../../services/SecureStorageService';
import { clientHistoryService } from '../../services/ClientHistoryService';
import {
  businessGeneratedCache,
  businessGeneratedScope,
  loadBusinessGeneratedRecords,
} from '../dashboard/useBusinessGenerated';
import { businessDateKey, businessEntries } from '../dashboard/businessGenerated';
import type { SalesHierarchyMember } from '../../api/meeting';
import type { TargetRole } from '../dashboard/dashboardTargets';
import { buildRmTeamBusinessGenerated, type RmTlBusinessMemberEntries } from './rmTeamBusinessGenerated';

type MemberScope = { member: SalesHierarchyMember; code: string; role: TargetRole };
type State = {
  identity: string;
  groups: RmTlBusinessMemberEntries[];
  loading: boolean;
  ready: boolean;
  error: string | null;
};

const pendingState = (identity: string, loading = false): State => ({
  identity, groups: [], loading, ready: false, error: null,
});

function scopedMembers(members: readonly SalesHierarchyMember[], selectedId?: number): { members: MemberScope[]; error: string | null } {
  const selected = selectedId === undefined
    ? members
    : members.filter(member => member.employeeId === selectedId);
  if (selectedId !== undefined && selected.length !== 1) {
    return { members: [], error: 'Selected team member is unavailable. Please select Entire Team again.' };
  }

  const result: MemberScope[] = [];
  const codes = new Set<string>();
  for (const member of selected) {
    const code = member.employeeCode?.trim();
    const role = member.roleCode === 'RELATIONSHIP_MANAGER' || member.roleCode === 'SALES_COORDINATOR'
      ? member.roleCode
      : undefined;
    if (!code || !role) {
      return { members: [], error: 'Mapped team is missing a reportee employee code or role.' };
    }
    if (codes.has(code)) return { members: [], error: 'Mapped team contains duplicate reportee employee codes.' };
    codes.add(code);
    result.push({ member, code, role });
  }
  return { members: result, error: null };
}

function cachedGroups(
  userId: string | number,
  members: readonly MemberScope[],
  today: string,
): RmTlBusinessMemberEntries[] | null {
  const groups: RmTlBusinessMemberEntries[] = [];
  for (const { code, role } of members) {
    const scope = businessGeneratedScope(userId, code);
    const records = businessGeneratedCache.peek(scope);
    if (!records || !businessGeneratedCache.fresh(scope, today)) return null;
    groups.push({ role, entries: businessEntries(records, code, today) });
  }
  return groups;
}

export function useRmTeamBusinessGenerated(
  userId: string | number,
  members: readonly SalesHierarchyMember[],
  selectedId: number | undefined,
  enabled: boolean,
  rosterLoading: boolean,
  rosterError: string | null,
) {
  const [today, setToday] = useState(() => businessDateKey(new Date()));
  const [revision, setRevision] = useState(0);
  const selection = useMemo(() => scopedMembers(members, selectedId), [members, selectedId]);
  const identity = `${SecureStorageService.getSessionScope()}:${userId}:${selectedId ?? 'all'}:${today}:${selection.members.map(({ member, code, role }) => `${member.employeeId}:${code}:${role}`).join('|')}`;
  const cached = useMemo(() => selection.error || (rosterLoading && selection.members.length === 0)
    ? null
    : cachedGroups(userId, selection.members, today), [identity, revision, rosterLoading, selection, today, userId]);
  const [state, setState] = useState<State>(() => cached
    ? { identity, groups: cached, loading: false, ready: true, error: null }
    : pendingState(identity, enabled));

  const retry = useCallback(() => {
    selection.members.forEach(({ code }) => businessGeneratedCache.invalidate(businessGeneratedScope(userId, code)));
    setRevision(value => value + 1);
  }, [selection.members, userId]);

  useEffect(() => {
    if (!enabled) return;
    const update = () => {
      setToday(businessDateKey(new Date()));
      retry();
    };
    const subscription = AppState.addEventListener('change', next => { if (next === 'active') update(); });
    const timer = setInterval(() => setToday(businessDateKey(new Date())), 60_000);
    const unsubscribe = clientHistoryService.subscribeClientChange(update);
    return () => { subscription.remove(); clearInterval(timer); unsubscribe(); };
  }, [enabled, retry]);

  useEffect(() => {
    if (!enabled) {
      setState(pendingState(identity));
      return;
    }
    if (rosterLoading) {
      setState(cached
        ? { identity, groups: cached, loading: false, ready: true, error: null }
        : pendingState(identity, true));
      return;
    }
    if (rosterError || selection.error) {
      setState({ identity, groups: [], loading: false, ready: false, error: rosterError ?? selection.error });
      return;
    }
    if (cached) {
      setState({ identity, groups: cached, loading: false, ready: true, error: null });
      return;
    }
    if (selection.members.length === 0) {
      setState({ identity, groups: [], loading: false, ready: true, error: null });
      return;
    }

    const controller = new AbortController();
    setState(current => ({
      identity,
      groups: current.identity === identity ? current.groups : [],
      loading: true,
      ready: current.identity === identity && current.ready,
      error: null,
    }));
    void Promise.all(selection.members.map(async ({ code, role }) => {
      const records = await loadBusinessGeneratedRecords(userId, code, today);
      return { role, entries: businessEntries(records, code, today) };
    })).then(groups => {
      if (!controller.signal.aborted) setState({ identity, groups, loading: false, ready: true, error: null });
    }).catch(error => {
      if (!controller.signal.aborted) setState(current => ({
        identity,
        groups: current.identity === identity ? current.groups : [],
        loading: false,
        ready: current.identity === identity && current.ready,
        error: error instanceof Error ? error.message : 'Business data could not be loaded.',
      }));
    });
    return () => controller.abort();
  }, [identity, enabled, rosterLoading, rosterError, revision, selection, cached, userId, today]);

  const visibleState = !enabled
    ? pendingState(identity)
    : rosterError || selection.error
      ? { identity, groups: [], loading: false, ready: false, error: rosterError ?? selection.error }
      : cached
        ? { identity, groups: cached, loading: false, ready: true, error: null }
        : state.identity === identity
          ? state
          : pendingState(identity, rosterLoading || selection.members.length > 0);

  const model = buildRmTeamBusinessGenerated(
    visibleState.groups,
    visibleState.ready,
    visibleState.loading,
    visibleState.error,
    retry,
    today,
  );
  return model;
}
