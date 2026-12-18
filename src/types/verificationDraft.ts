export type VerificationDraft<T> = {
  workflowType?: 'LEAD_MEETING' | 'CLIENT_MEETING';
  meetingCode?: string;
  verificationAttemptNumber?: number;
  verificationStatus?: string;
  hasDraft?: boolean;
  draftState?: 'ACTIVE' | 'FINALIZED_VERIFIED' | 'FINALIZED_REJECTED' | 'SUPERSEDED';
  savedBy?: string;
  savedAt?: string;
  rejectionReason?: string;
  draftData?: Partial<T>;
};
