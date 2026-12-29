import { useEffect, useState } from 'react';
import { meetingApi, type TeamProspect } from '../../api/meeting';
import { SecureStorageService } from '../../services/SecureStorageService';
import type { MeetingSummary, PageResponse } from '../../types/meeting';
import { getWeeklyTrendRange } from '../../modules/salesManager/dashboard/meetingTrends';
import { getTeamMeetingPerformance, type TeamMeetingPerformance } from './teamMeetingPerformance';
import { teamProspectScope } from './teamProspectStore';
import { TEAM_DASHBOARD_PAGE_SIZE } from './dashboardRequestConfig';

const DEFAULT_HISTORY_START = '2000-01-01';
const emptyCounts = () => Array<number | null>(10).fill(null);
const performanceCache = new Map<string, TeamMeetingPerformance>();
SecureStorageService.subscribeSessionChanges(() => performanceCache.clear());

type Snapshot = {
  identity: string;
  loading: boolean;
  error: string | null;
  performance: TeamMeetingPerformance | null;
};

const dateOnly = (value: string | null | undefined) => value?.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null;
const dateForDay = (day: string) => {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date, 12);
};

const historyStartDate = (prospects: readonly TeamProspect[]) => {
  const dates = prospects
    .map(prospect => dateOnly(prospect.assignmentDate ?? prospect.assignedAt))
    .filter((date): date is string => date !== null)
    .sort();
  return dates[0] ?? DEFAULT_HISTORY_START;
};

const validatePage = (page: PageResponse<MeetingSummary> | undefined, requestedPage: number, expected?: PageResponse<MeetingSummary>) => {
  if (!Array.isArray(page?.content)
    || page.pageNumber !== requestedPage
    || !Number.isSafeInteger(page.totalElements) || page.totalElements! < 0
    || !Number.isSafeInteger(page.totalPages) || page.totalPages! < 0
    || !Number.isSafeInteger(page.pageSize) || page.pageSize! <= 0) {
    throw new Error('Team meeting history pagination is incomplete.');
  }
  if (expected && (page.totalElements !== expected.totalElements
    || page.totalPages !== expected.totalPages
    || page.pageSize !== expected.pageSize)) {
    throw new Error('Team meeting history changed while loading. Please retry.');
  }
  return page;
};

export function useTeamMeetingPerformance(userId: string | number | undefined, day: string, prospects: readonly TeamProspect[] | null) {
  const prospectIdentity = prospects?.map(prospect => `${prospect.leadId ?? ''}:${prospect.leadCode ?? ''}:${prospect.leadStatus ?? ''}:${prospect.assignmentDate ?? prospect.assignedAt ?? ''}`).join('|') ?? 'unloaded';
  const identity = `${teamProspectScope(userId)}:${day}:${prospectIdentity}`;
  const [retryCount, setRetryCount] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot>({
    identity: '',
    loading: true,
    error: null,
    performance: null,
  });

  useEffect(() => {
    if (!prospects) {
      setSnapshot({ identity, loading: false, error: null, performance: null });
      return;
    }
    const cached = performanceCache.get(identity);
    if (cached) {
      setSnapshot({ identity, loading: false, error: null, performance: cached });
      return;
    }
    const controller = new AbortController();
    const current = () => !controller.signal.aborted;
    setSnapshot({ identity, loading: true, error: null, performance: null });

    void (async () => {
      try {
        const trendStartDate = getWeeklyTrendRange(dateForDay(day)).fromDate;
        const prospectStartDate = prospects.length ? historyStartDate(prospects) : trendStartDate;
        const startDate = prospectStartDate < trendStartDate ? prospectStartDate : trendStartDate;
        const filter = { fromDate: startDate > day ? day : startDate, toDate: day, verificationStatuses: ['PENDING', 'VERIFIED'] };
        const first = validatePage(
          (await meetingApi.getTeamConductedMeetings(filter, 0, TEAM_DASHBOARD_PAGE_SIZE, controller.signal)).data,
          0,
        );
        const pages: MeetingSummary[][] = [first.content ?? []];
        let nextPage = 1;
        await Promise.all(Array.from({ length: Math.min(3, Math.max(0, first.totalPages! - 1)) }, async () => {
          while (current() && nextPage < first.totalPages!) {
            const pageNumber = nextPage++;
            const page = validatePage(
              (await meetingApi.getTeamConductedMeetings(filter, pageNumber, first.pageSize, controller.signal)).data,
              pageNumber,
              first,
            );
            if (!current()) return;
            pages[pageNumber] = page.content ?? [];
          }
        }));
        if (!current()) return;
        const meetings = pages.flat();
        if (meetings.length !== first.totalElements) {
          throw new Error('The complete team meeting history could not be loaded. Please retry.');
        }
        const performance = getTeamMeetingPerformance(meetings, prospects);
        performanceCache.set(identity, performance);
        setSnapshot({
          identity,
          loading: false,
          error: null,
          performance,
        });
      } catch (error) {
        if (!current()) return;
        controller.abort();
        setSnapshot({
          identity,
          loading: false,
          error: error instanceof Error ? error.message : 'Team meeting history could not load.',
          performance: null,
        });
      }
    })();

    return () => controller.abort();
  }, [day, identity, prospects, retryCount]);

  const isCurrent = snapshot.identity === identity;
  return {
    periodMeetings: isCurrent ? snapshot.performance?.periodMeetings ?? null : null,
    exactMeetingCounts: isCurrent ? snapshot.performance?.exactMeetingCounts ?? emptyCounts() : emptyCounts(),
    exactMeetingsByCount: isCurrent ? snapshot.performance?.exactMeetingsByCount ?? null : null,
    meetingCounts: isCurrent ? snapshot.performance?.meetingCounts ?? emptyCounts() : emptyCounts(),
    outsideMeetingCounts: isCurrent ? snapshot.performance?.outsideMeetingCounts ?? emptyCounts() : emptyCounts(),
    totalMeetingCount: isCurrent ? snapshot.performance?.totalMeetingCount ?? null : null,
    conductedMeetings: isCurrent ? snapshot.performance?.conductedMeetings ?? null : null,
    meetingsByCount: isCurrent ? snapshot.performance?.meetingsByCount ?? null : null,
    loading: !prospects || !isCurrent || snapshot.loading,
    error: isCurrent ? snapshot.error : null,
    retry: () => setRetryCount(count => count + 1),
  };
}

export type TeamMeetingPerformanceState = ReturnType<typeof useTeamMeetingPerformance>;
