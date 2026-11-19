export type AiRequestFailureMetadata = {
  status?: number;
  errorCode?: string;
  errorType?: string;
};

const isSafeAiFailureLabel = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 80 && /^[A-Za-z0-9_.-]+$/.test(value);

export const createAiRequestFailureMetadata = (error: unknown): AiRequestFailureMetadata => {
  if (typeof error !== 'object' || error === null) return {};
  const failure = error as Record<string, unknown>;
  const status = typeof failure.status === 'number' && Number.isInteger(failure.status) && failure.status >= 100 && failure.status <= 599
    ? failure.status
    : undefined;
  const errorCode = isSafeAiFailureLabel(failure.code) ? failure.code : undefined;
  const errorType = isSafeAiFailureLabel(failure.type) ? failure.type : undefined;
  return {
    ...(status !== undefined ? { status } : {}),
    ...(errorCode ? { errorCode } : {}),
    ...(errorType ? { errorType } : {}),
  };
};

export const createAiChatFailureDiagnostic = (
  error: unknown,
  { requestId, phase }: { requestId: string; phase: string },
) => {
  const metadata = createAiRequestFailureMetadata(error);
  const rawName = typeof error === 'object' && error !== null ? (error as Record<string, unknown>).name : undefined;
  const errorName = typeof rawName === 'string' && /^[A-Za-z][A-Za-z0-9_.-]{0,80}$/.test(rawName) ? rawName : 'Error';
  return {
    context: { feature: 'ai-coach', operation: 'chat', stage: phase, requestId, ...metadata },
    event: { requestId, phase, errorName, ...metadata },
  };
};

export type AiActionRejectionInput = {
  requestId?: string;
  responseId?: string;
  actionType: string;
  validator: string;
  violation: string;
  expectedResult: string;
  details?: Record<string, string | number | boolean | null>;
  [key: string]: unknown;
};

export type AiActionRejection = {
  event: 'ai.action.rejected';
  requestId?: string;
  responseId?: string;
  actionType: string;
  validator: string;
  violation: string;
  expectedResult: string;
  details: Record<string, string | number | boolean | null>;
};

export const createAiActionRejection = ({
  requestId,
  responseId,
  actionType,
  validator,
  violation,
  expectedResult,
  details = {},
}: AiActionRejectionInput): AiActionRejection => ({
  event: 'ai.action.rejected',
  ...(requestId ? { requestId } : {}),
  ...(responseId ? { responseId } : {}),
  actionType,
  validator,
  violation,
  expectedResult,
  details,
});
