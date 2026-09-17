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

export const localAiActionRejectionContext = (
  diagnostic: Pick<AiActionRejection, 'requestId' | 'responseId' | 'actionType' | 'violation' | 'expectedResult' | 'details'>,
  local: { prompt?: string; arguments?: unknown } = {},
) => ({
  ...(diagnostic.requestId ? { requestId: diagnostic.requestId } : {}),
  ...(diagnostic.responseId ? { responseId: diagnostic.responseId } : {}),
  actionType: diagnostic.actionType,
  violation: diagnostic.violation,
  expectedResult: diagnostic.expectedResult,
  ...diagnostic.details,
  ...(local.prompt ? { userPrompt: local.prompt } : {}),
  ...(local.arguments === undefined ? {} : { arguments: local.arguments }),
});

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
