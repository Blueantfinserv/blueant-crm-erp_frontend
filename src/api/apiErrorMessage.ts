const labels: Record<string, string> = {
  applicationMode: 'Other Important Information', clientName: 'Client Name', mobileNumber: 'Mobile Number',
  alternateMobileNumber: 'Alternate Mobile Number', email: 'Email', panNumber: 'PAN Number',
  expectedMaxSIP: 'Expected Max SIP', investwellId: 'Investwell ID', clientCode: 'Client Code',
  meetingDate: 'Meeting Date', newMeetingDate: 'Meeting Date', nextPlanDate: 'Next Plan Date',
  nextFollowupDate: 'Next Follow-up Date', businessGenerated: 'Business/Service Request',
  aloneWith: 'Along With', residentialAddress: 'Residential Address', currentCity: 'City',
};
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const generic = (value: string) => /^(validation\s*(failed|failure|errors?)|bad request|request failed|invalid request|an error occurred|internal server error|forbidden|unauthorized)[.!]?$/i.test(value.trim());
const fieldLabel = (field: string) => field.split('.').map(part => {
  const match = part.match(/^(.+?)\[(\d+)\]$/);
  const name = match?.[1] ?? part;
  const label = labels[name] ?? name.replace(/[_-]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, char => char.toUpperCase());
  return match ? `${label} ${Number(match[2]) + 1}` : label;
}).join(' · ');

/** Read known error containers only; never dump response data or request values. */
export function getApiErrorMessage(payload: unknown, fallback: string, status?: number): string {
  const messages: string[] = [];
  const seen = new Set<unknown>();
  const add = (message: unknown, field = '') => {
    if (typeof message !== 'string' || !message.trim() || generic(message)) return;
    const text = field ? `${fieldLabel(field)}: ${message.trim()}` : message.trim();
    if (!messages.includes(text)) messages.push(text);
  };
  const read = (value: unknown, field = '', depth = 0) => {
    if (depth > 6 || value == null) return;
    if (typeof value === 'string') { add(value, field); return; }
    if (typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    if (Array.isArray(value)) { value.forEach(item => read(item, field, depth + 1)); return; }
    if (!isRecord(value)) return;
    const namedField = [value.field, value.fieldName, value.propertyPath, value.property].find(item => typeof item === 'string') as string | undefined;
    const message = value.defaultMessage ?? value.errorMessage ?? value.message ?? value.reason ?? value.messages;
    if (typeof message === 'string') add(message, namedField ?? field);
    else if (Array.isArray(message)) message.forEach(item => add(item, namedField ?? field));
    else if (isRecord(message)) read(message, namedField ?? field, depth + 1);
    const containers = ['fieldErrors', 'validationErrors', 'errors', 'violations', 'details'];
    for (const key of containers) if (value[key] != null) read(value[key], field, depth + 1);
    if (message === undefined && !containers.some(key => value[key] != null)) {
      for (const [key, item] of Object.entries(value)) {
        if (['field', 'fieldName', 'propertyPath', 'property', 'code', 'objectName', 'rejectedValue', 'value', 'timestamp', 'path', 'status', 'trace', 'stackTrace', 'stack', 'exception', 'requestId'].includes(key)) continue;
        read(item, field ? `${field}.${key}` : key, depth + 1);
      }
    }
  };
  if (isRecord(payload)) {
    for (const key of ['fieldErrors', 'validationErrors', 'errors', 'violations', 'details']) read(payload[key]);
    if (isRecord(payload.message) || Array.isArray(payload.message)) read(payload.message);
    if (isRecord(payload.error)) read(payload.error);
    if (isRecord(payload.data)) {
      for (const key of ['fieldErrors', 'validationErrors', 'errors', 'violations', 'details']) read(payload.data[key]);
    }
    if (messages.length) return messages.join('\n');
    for (const value of [payload.message, payload.errorMessage, payload.detail, payload.error, payload.title]) add(value);
    if (messages.length) return messages.join('\n');
    if (typeof payload.message === 'string' && /validation/i.test(payload.message)) return 'Some submitted values are invalid. The server did not specify which field. Check the required fields and formats, then try again.';
  } else add(payload);
  if (messages.length) return messages.join('\n');
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return 'You do not have permission to perform this action.';
  if (status === 413) return 'The uploaded file is too large. Choose a smaller file.';
  if (status === 429) return 'Too many requests. Please wait a moment and try again.';
  if (status === 400 || status === 422) return 'Some submitted values are invalid. Please check the required fields and formats.';
  if (status !== undefined && status >= 500) return 'The server could not complete this request. Please try again.';
  return fallback;
}
