export type LocalTime = { hour?: number; minute?: number; second?: number; nano?: number };
export type MeetingMode = 'PHYSICAL' | 'VIRTUAL/ONLINE' | 'PHONE';
export type MeetingType = 'INTRO' | 'FOLLOW_UP';
export type MeetingStatus = 'SCHEDULED' | 'COMPLETED' | 'RESCHEDULED' | 'CANCELLED' | 'NO_SHOW' | 'NOT_CONDUCTED';
export type MeetingLeadStatus = 'ALREADY_CLIENT' | 'CONVERTED_CLIENT' | 'CLIENT_REMOVED' | 'CLIENT_NOT_INTERESTED' | 'WORK_IN_PROGRESS';
export type AloneWith = 'SELF' | 'SOMEONE';

export type MeetingSummary = {
  verification?: {
    verificationStatus?: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'CLARIFICATION';
    rejectionReason?: string | null;
    verifiedBy?: string;
    verifiedAt?: string;
  } | null;
  rejectionReason?: string | null;
  id?: number; meetingCode?: string; meetingNumber?: number; meetingType?: MeetingType;
  meetingTitle?: string; meetingStatus?: MeetingStatus; meetingDate?: string; meetingTime?: LocalTime;
  nextMeetingDate?: string; nextMeetingTime?: LocalTime; aloneWith?: string; personName?: string;
  position?: string; clientName?: string; leadId?: number; leadCode?: string;
  assignedEmployeeId?: number; assignedEmployeeName?: string; location?: string; createdAt?: string; updatedAt?: string;
  assignedEmployeeFullName?: string; employeeCode?: string; employeeRole?: string; mobileNumber?: string;
  meetingMode?: MeetingMode; meetingConducted?: 'CONDUCTED' | 'NOT_CONDUCTED';
  verificationStatus?: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'CLARIFICATION';
  verifiedBy?: string; verifiedAt?: string; verificationRemarks?: string; meetingRemarks?: string;
};

export type MeetingResponse = MeetingSummary & {
  clientId?: number;
  nextFollowupDate?: string;
  clientCode?: string;
  businessItems?: { businessType: string; displayName?: string; amount: number | null }[];
  panNumber?: string;
  currentCity?: string;
  residentialAddress?: string;
  mobileNumber?: string; employeeCode?: string; employeeName?: string; meetingMode?: MeetingMode;
  employeeRole?: string; assignedEmployeeRole?: string;
  meetingLocation?: string; status?: string; address?: string; discussion?: string;
  remarks?: string; meetingConducted?: 'CONDUCTED' | 'NOT_CONDUCTED'; businessGenerated?: string;
  blueantAppUsed?: string; investmentType?: string; businessTypes?: string[]; investmentAmount?: number;
  meetingRemarks?: string;
  leadStatus?: MeetingLeadStatus; latitude?: number; longitude?: number; locationAccuracy?: number;
  lastModifiedDate?: string; createdDate?: string; workflowUpdatedAt?: string; googleMapsUrl?: string;
  verificationStatus?: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'CLARIFICATION';
  meetingVerificationDate?: string; verifiedBy?: string; verificationRemarks?: string;
  /** PC-entered client verification date, separate from the RM/SC meeting date. */
  verificationMeetingDate?: string | null;
  meetingTiming?: string; ageGroup?: string; existingSip?: string; profession?: string;
  professionDetail?: string; bestTimeForMeeting?: string; meetingWith?: string;
  clinicAddress?: string; speciality?: string; email?: string; alternateMobileNumber?: string;
  /** Identifies records loaded from the separate Client Meeting Verification API. */
  isClientMeeting?: boolean;
  /** Frontend-only Assigned To selections confirmed by an employee-code search. */
  assignedToMatches?: string[];
};

export type MeetingDetail = MeetingResponse & { leadId?: number; assignedEmployeeId?: number; agenda?: string };
export type ActiveMeetingResponse = { meetingCode?: string };
export type MeetingUpdate = Record<string, unknown> & { meetingCode?: string; updateNumber?: number };
export type MeetingDropdown = { id?: number; meetingCode?: string; displayName?: string; meetingStatus?: MeetingStatus };

export type ApiResponse<T> = { success?: boolean; status?: number; message?: string; timestamp?: string; path?: string; data?: T };
export type PageResponse<T> = { content?: T[]; pageNumber?: number; pageSize?: number; totalElements?: number; totalPages?: number };

export type ScheduleMeetingRequest = {
  leadId: string; meetingMode: MeetingMode; meetingDate: string; meetingTime: LocalTime; meetingLocation: string;
};
export type CreateMeetingRequest = Omit<ScheduleMeetingRequest, 'meetingTime'> & {
  meetingRemarks?: string;
  nextMeetingDate?: string;
  meetingStatus?: MeetingStatus;
};
export type MeetingWorkflowRequest = {
  leadStatus?: MeetingLeadStatus; aloneWith?: AloneWith; meetingDate?: string; meetingMode?: MeetingMode;
  meetingConducted?: 'CONDUCTED' | 'NOT_CONDUCTED';
  remarks?: string; meetingRemarks?: string; nextPlanDate?: string; latitude?: number; longitude?: number; address?: string; accuracy?: number;
  visitingCard?: string;
};
export type MeetingVerificationRequest = {
  aloneWith?: AloneWith;
  meetingDate?: string;
  meetingTiming?: string;
  ageGroup?: string;
  existingSip?: string;
  profession?: string;
  professionDetail?: string;
  bestTimeForMeeting?: string;
  meetingWith?: string;
  personName?: string;
  position?: string;
};
export type MeetingSearchRequest = {
  keyword?: string; verificationStatus?: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'CLARIFICATION'; salesPersonId?: number; salesPersonName?: string;
  employeeCodes?: string[]; employeeRoles?: string[]; meetingTypes?: MeetingType[]; meetingTitles?: string[]; meetingTitle?: string;
  fromDate?: string; toDate?: string; verifiedFromDate?: string; verifiedToDate?: string;
  nextPlanDate?: string; nextPlanFromDate?: string; nextPlanToDate?: string;
  aloneWith?: string[]; meetingConducted?: string[]; verificationStatuses?: string[];
};
export type RescheduleMeetingRequest = { meetingCode: string; meetingDate: string; meetingTime: LocalTime; meetingLocation: string; rescheduleReason: string };
export type CancelMeetingRequest = { meetingId: number; cancellationReason: string };

export type MeetingFormSubmission = {
  leadId?: string; meetingCode?: string; meetingMode?: 'Physical' | 'Virtual'; meetingDate?: string;
  meetingConducted: 'CONDUCTED' | 'NOT_CONDUCTED';
  leadStatus?: 'Work In Progress' | 'Converted as Client' | 'Client Not Interested' | 'Remove This Client' | 'Already Blueant Client';
  aloneWith?: AloneWith; nextPlanDate: string; remarks: string;
  latitude?: number; longitude?: number; address?: string; accuracy?: number | null;
  visitingCard?: string;
};

export type MeetingQueueState = { meetings: MeetingResponse[]; timestamp: string | null; isLoading: boolean; error: string | null };
