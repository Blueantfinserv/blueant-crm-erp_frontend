import { SecureStorageService } from '../services/SecureStorageService';
import { requestWithSessionRefresh } from './authenticatedRequest';
import type { ApiResponsePageResponseLeadResponse, LeadSearchRequest } from '../types/lead';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://api.blueantfinserv.com/api';

export class LeadSearchApiError extends Error {
  code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'LeadSearchApiError';
    this.code = code;
  }
}

const getBackendMessage = (payload: unknown): string | null => {
  if (
    typeof payload === 'object'
    && payload !== null
    && 'message' in payload
    && typeof payload.message === 'string'
    && payload.message.trim()
  ) {
    return payload.message;
  }
  return null;
};

export const leadSearchApi = {
  search: async (requestBody: LeadSearchRequest, signal?: AbortSignal): Promise<ApiResponsePageResponseLeadResponse> => {
    const accessToken = await SecureStorageService.getToken();
    if (!accessToken) {
      throw new LeadSearchApiError('Authentication token is unavailable.', 'UNAUTHENTICATED');
    }

    const page = requestBody.page ?? 0;
    const size = requestBody.size ?? 100;
    let response: Response;
    try {
      response = await requestWithSessionRefresh(accessToken, (token) => fetch(`${API_BASE_URL}/v1/leads/search?page=${page}&size=${size}`, {
        signal, method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(requestBody),
      }));
    } catch (cause) {
      if (signal?.aborted || cause instanceof Error && cause.name === 'AbortError') throw Object.assign(new Error('Request cancelled.'), { name: 'AbortError' });
      throw new LeadSearchApiError(
        'Network unavailable. Please check your internet connection.',
        'NETWORK_ERROR',
      );
    }

    const payload: unknown = await response.json().catch(() => null);
    const searchResponse = payload as ApiResponsePageResponseLeadResponse | null;
    if (!response.ok || searchResponse?.success !== true) {
      throw new LeadSearchApiError(
        getBackendMessage(payload) ?? `Prospect search failed (${response.status}).`,
        String(response.status),
      );
    }
    if (!Array.isArray(searchResponse.data?.content)) {
      throw new LeadSearchApiError('Prospect search response data is unavailable.', 'INVALID_RESPONSE');
    }
    return searchResponse;
  },
};
