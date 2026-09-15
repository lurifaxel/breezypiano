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
