import { useEffect, useState } from 'react';
import { Button } from '../components/ui/Button';
import { meetingApi } from '../api/meeting';
import { SalesManagerLeadDetailScreen } from '../modules/salesManager/tasks/SalesManagerLeadDetailScreen';
import type { SalesTask } from '../modules/salesManager/tasks/types/tasks';
import type { ClientMeetingResponse, ClientProfileResponse } from '../types/crm';

export function RmTeamClientDetailScreen({ client, onBack }: { client: SalesTask; onBack: () => void }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ profile: ClientProfileResponse | null; history?: ClientMeetingResponse[]; loading: boolean; error: string | null }>({ profile: null, loading: true, error: null });
  useEffect(() => {
    const controller = new AbortController();
    setState({ profile: null, loading: true, error: null });
    void (async () => {
      const response = await meetingApi.getRmTlClient360(client.clientId ?? NaN, controller.signal);
      const data = response.data;
      if (!data?.client || data.client.clientId !== client.clientId || (client.clientCode && data.client.clientCode !== client.clientCode)) throw new Error('Client 360 returned a different or incomplete client profile.');
      if (!Array.isArray(data.meetings)) throw new Error('Client meeting history is incomplete. Please retry.');
      if (!controller.signal.aborted) setState({
        profile: { ...data.client, id: data.client.clientId,
          assignedSalesPersonCode: data.assignment?.currentOwnerEmployeeCode,
          assignedSalesPersonName: data.assignment?.currentOwnerName,
          assignedSalesPersonRole: data.assignment?.currentOwnerRole,
          assignmentDate: data.assignment?.assignmentDate, assignedAt: data.assignment?.assignedAt,
        },
        history: data.meetings.map(meeting => ({ ...meeting, clientCode: data.client!.clientCode,
          verificationStatus: meeting.currentVerificationStatus === 'CLARIFICATION' ? undefined : meeting.currentVerificationStatus,
          nextPlanDate: meeting.nextPlanDate ?? meeting.nextFollowupDate,
        })), loading: false, error: null,
      });
    })().catch(error => { if (!controller.signal.aborted) setState({ profile: null, loading: false, error: error instanceof Error ? error.message : 'Client details could not load.' }); });
    return () => controller.abort();
  }, [client.clientId, client.clientCode, attempt]);
  return <SalesManagerLeadDetailScreen lead={{ ...client, name: state.profile?.clientName ?? client.name, phone: state.profile?.mobileNumber ?? client.phone, email: state.profile?.email ?? client.email }} onBack={onBack}
    headerAction={state.error ? <Button label="Retry details" onPress={() => setAttempt(value => value + 1)} /> : undefined}
    clientDetails={{ profile: state.profile, profileLoading: state.loading, profileError: state.error,
      history: { history: state.history, loading: state.loading, error: state.error, stale: state.loading || Boolean(state.error) },
    }} />;
}
