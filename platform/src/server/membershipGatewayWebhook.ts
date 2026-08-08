import { ingestMembershipGatewayWebhook } from '../services/api/membershipGateway';
import { createErrorResponse, createJsonResponse } from './httpResponses';

const moduleName = 'membership_gateway_webhook';

export type MembershipGatewayWebhookEvent = {
  httpMethod?: string;
  body: string | null;
  headers: Record<string, string | undefined>;
};

export async function handler(event: MembershipGatewayWebhookEvent) {
  if ((event.httpMethod ?? 'POST') !== 'POST') {
    return createErrorResponse({
      statusCode: 405,
      module: moduleName,
      code: 'METHOD_NOT_ALLOWED',
      message: 'Method not allowed.',
    });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(event.body ?? '{}') as Record<string, unknown>;
  } catch {
    return createErrorResponse({
      statusCode: 400,
      module: moduleName,
      code: 'INVALID_JSON_PAYLOAD',
      message: 'Invalid JSON payload.',
    });
  }

  const providerKey = typeof payload.providerKey === 'string' ? payload.providerKey.trim() : '';
  const eventType = typeof payload.eventType === 'string' ? payload.eventType.trim() : '';
  const paymentReference = typeof payload.paymentReference === 'string' ? payload.paymentReference.trim() : '';
  const webhookPayload = (payload.payload as Record<string, unknown>) ?? payload;

  if (!providerKey || !eventType || !paymentReference) {
    return createErrorResponse({
      statusCode: 400,
      module: moduleName,
      code: 'WEBHOOK_FIELDS_REQUIRED',
      message: 'providerKey, eventType, and paymentReference are required.',
    });
  }

  try {
    await ingestMembershipGatewayWebhook({
      providerKey,
      eventType,
      paymentReference,
      payload: webhookPayload,
    });

    return createJsonResponse(200, { ok: true });
  } catch (error) {
    return createErrorResponse({
      statusCode: 500,
      module: moduleName,
      code: 'WEBHOOK_PROCESSING_FAILED',
      message: error instanceof Error ? error.message : 'Unable to process webhook.',
      adminAction: 'Verify provider payload shape and inspect membership gateway ingestion logs.',
    });
  }
}
