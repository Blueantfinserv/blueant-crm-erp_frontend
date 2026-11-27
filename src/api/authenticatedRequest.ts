import { authService } from '../services/AuthService';
import { SecureStorageService } from '../services/SecureStorageService';

type AuthenticatedRequest = (accessToken: string) => Promise<Response>;

export const requestWithSessionRefresh = async (
  accessToken: string,
  request: AuthenticatedRequest,
): Promise<Response> => {
  const scope = SecureStorageService.getSessionScope?.();
  const response = await request(accessToken);
  if (response.status !== 401) return response;

  if (scope !== SecureStorageService.getSessionScope?.()) return response;
  const currentAccessToken = await SecureStorageService.getToken();
  // Another concurrent 401 may already have completed the shared refresh.
  if (currentAccessToken && currentAccessToken !== accessToken) return request(currentAccessToken);
  await authService.refreshSession();
  const refreshedAccessToken = await SecureStorageService.getToken();
  return refreshedAccessToken && scope === SecureStorageService.getSessionScope?.() ? request(refreshedAccessToken) : response;
};
