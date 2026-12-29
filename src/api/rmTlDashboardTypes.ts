// Existing fields are OpenAPI-verified.
// uniqueClientMeetingMonthlyTrend is the required additive backend field.
import type { ClientMeetingResponse, ClientProfileResponse } from '../types/crm';

export type RmTlBusinessCategoryMetric = {
  amount?: number | null;
  itemCount?: number;
  missingAmountCount?: number;
  isComplete?: boolean;
  amountsComplete?: boolean;
  historicalCoverageStatus?: string;
  dataStatus?: string;
};
export type RmTlBusinessPeriodCategories = {
  dataPeriodStarted?: boolean;
  sipStart?: RmTlBusinessCategoryMetric;
  sipStop?: RmTlBusinessCategoryMetric;
  lumpsum?: RmTlBusinessCategoryMetric;
  changeOfBroker?: RmTlBusinessCategoryMetric;
  redeem?: RmTlBusinessCategoryMetric;
};
export type RmTlSipTrendMonthlyPoint = {
  month?: string;
  label?: string;
  sipStart?: RmTlBusinessCategoryMetric;
  sipStop?: RmTlBusinessCategoryMetric;
  isFuture?: boolean;
};
export type RmTlBusinessTrendMonthlyPoint = {
  month?: string;
  label?: string;
  lumpsum?: RmTlBusinessCategoryMetric;
  changeOfBroker?: RmTlBusinessCategoryMetric;
  redeem?: RmTlBusinessCategoryMetric;
  isFuture?: boolean;
};

export type RmTlClientAnalytics = {
  fromDate?: string;
  toDate?: string;
  granularity?: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  buckets?: RmTlAnalyticsBucket[];
  scope?: { calendarYear?: number; anchorDate?: string; fromDate?: string; toDate?: string; granularity?: 'DAILY' | 'WEEKLY' | 'MONTHLY' };
  convertedLeads?: { thisWeek?: number | null; thisMonth?: number | null; lastMonth?: number | null };
  clientTrendMonthly?: Array<{ month?: string; distinctConvertedLeads?: number | null; isFuture?: boolean }>;
  businessGenerated?: { wtd?: RmTlBusinessPeriodCategories; ytd?: RmTlBusinessPeriodCategories };
  sipTrendMonthly?: RmTlSipTrendMonthlyPoint[];
  businessTrendMonthly?: RmTlBusinessTrendMonthlyPoint[];
  meetingConductedTrendMonthly?: Array<{
    month?: string;
    distinctClientMeetings?: number | null;
    distinctLeadMeetings?: number | null;
    distinctCombinedMeetings?: number | null;
    isFuture?: boolean;
  }>;
};

export type RmTlAnalyticsBucket = {
  bucketKey?: string;
  label?: string;
  startDate?: string;
  endDate?: string;
  clientCreated?: { count?: number | null; isComplete?: boolean; missingOwnershipCount?: number; dataStatus?: string };
  convertedLeads?: { count?: number | null };
  meetingsConducted?: { clientMeetingsConducted?: number | null; leadMeetingsConducted?: number | null; combinedMeetingsConducted?: number | null };
  sipStart?: RmTlBusinessCategoryMetric;
  sipStop?: RmTlBusinessCategoryMetric;
  lumpsum?: RmTlBusinessCategoryMetric;
  changeOfBroker?: RmTlBusinessCategoryMetric;
  redeem?: RmTlBusinessCategoryMetric;
  businessGeneratedTotal?: RmTlBusinessCategoryMetric;
  isPartial?: boolean;
  isFuture?: boolean;
};

export type RmTlClient360Response = {
  client?: ClientProfileResponse & { clientId?: number };
  assignment?: {
    currentOwnerEmployeeCode?: string;
    currentOwnerName?: string;
    currentOwnerRole?: string;
    assignmentDate?: string;
    assignedAt?: string;
  };
  meetings?: Array<ClientMeetingResponse & { currentVerificationStatus?: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'CLARIFICATION'; nextFollowupDate?: string }>;
};
export type RmTlExecutiveSummary = {
  totalClients?: number;
  crmAssignedClients?: number;
  totalLeads?: number;
  totalBusinessGenerated?: number;
  businessGeneratedThisWeek?: number;
};

export type MonthlyTrendPoint = { month?: string; label?: string; count?: number };
export type MonthlyAmountTrendPoint = { month?: string; label?: string; amount?: number };
export type WeeklyTrendPoint = { weekStart?: string; weekEnd?: string; label?: string; count?: number };
export type ClientContactRecencyMetrics = {
  notMetWeeks?: number;
  fromDate?: string;
  toDate?: string;
  eligibleContactClients?: number;
  clientsNotMet?: number;
  clientsMet?: number;
  lastWeekFromDate?: string;
  lastWeekToDate?: string;
  clientsMetLastWeek?: number;
  last2MonthsFromDate?: string;
  last2MonthsToDate?: string;
  clientsMetLast2Months?: number;
  clientsNotMetLast2Months?: number;
  last2MonthsMeetingStatus?: {
    totalMeetings?: number;
    completedConducted?: number;
    scheduledOrRescheduled?: number;
    notConductedOrCancelledOrNoShow?: number;
  };
};
export type ClientPortfolioMetrics = {
  completedClientMeetings?: number;
  contactRecency?: ClientContactRecencyMetrics;
  totalBusinessGenerated?: number;
  businessGeneratedThisWeek?: number;
  completedClientMeetingsToday?: number;
  completedClientMeetingsThisWeek?: number;
  completedClientMeetingsThisMonth?: number;
  clientMeetingMonthlyTrend?: MonthlyTrendPoint[];
  uniqueClientMeetingMonthlyTrend?: MonthlyTrendPoint[];
  businessGeneratedMonthlyTrend?: MonthlyAmountTrendPoint[];
};
export type SalesScopeDashboardMetrics = {
  weeklyConductedProspectTrend?: WeeklyTrendPoint[];
  conversions?: {
    thisWeek?: number;
    thisMonth?: number;
    lastMonth?: number;
    monthlyTrend?: MonthlyTrendPoint[];
  };
};

export type WeeklyMeetingProspectDrilldownRequest = {
  weekStart: string;
  rmEmployeeId?: number;
  rmEmployeeIds?: number[];
  scEmployeeId?: number;
  scEmployeeIds?: number[];
};

export type WeeklyMeetingProspectItemResponse = {
  leadId?: number;
  meetingId?: number;
  meetingCode?: string;
};

export type RmTlClientDrilldownRequest = {
  page?: number;
  size?: number;
  search?: string;
  rmId?: number;
  scId?: number;
  clientStatus?: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  contactFilter?: 'ALL' | 'NOT_MET' | 'MET_LAST_WEEK' | 'MET_LAST_2M' | 'NOT_MET_LAST_2M';
  notMetWeeks?: number;
  sortBy?: string;
  sortDirection?: string;
};

export type RmTlClientDrilldownItemResponse = {
  clientId?: number;
  clientCode?: string;
  clientName?: string;
  clientStatus?: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  clientOrigin?: string;
  clientSince?: string;
  lastConductedMeetingDate?: string;
  nextFollowupDate?: string;
  neverMet?: boolean;
  verifiedBusinessAmount?: number;
  currentRmId?: number;
  currentRmName?: string;
  currentScId?: number;
  currentScName?: string;
  assignmentDate?: string;
};
