import { DashboardListScreen } from '../../modules/salesManager/dashboard/components/DashboardListScreen';
import { otherMeetingListCard } from '../../modules/salesManager/dashboard/mock/dashboardListsData';
import { useOtherMeetings } from './useOtherMeetings';

export function OtherMeetingsListScreen({ employeeCode, fullName, onBack }: { employeeCode?: string; fullName?: string; onBack: () => void }) {
  const other = useOtherMeetings(true, employeeCode, fullName);
  return <DashboardListScreen list={{ ...otherMeetingListCard, items: other.items }} onBack={onBack}
    externalState={{ loading: !other.ready && !other.error, error: other.error }} />;
}
