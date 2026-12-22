import { reloadAppAsync } from 'expo';

export async function hardRefresh(): Promise<void> {
  await reloadAppAsync('User requested a hard refresh');
}
