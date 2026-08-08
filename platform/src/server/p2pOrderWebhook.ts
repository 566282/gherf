import { supabase } from '../services/supabase/client';
import { createErrorResponse, createJsonResponse } from './httpResponses';

const moduleName = 'p2p_order_webhook';

export type P2POrderWebhookEvent = {
  httpMethod?: string;
  body: string | null;
};

export async function handler(event: P2POrderWebhookEvent) {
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

  const orderCode = typeof payload.orderCode === 'string' ? payload.orderCode : '';
  const state = typeof payload.state === 'string' ? payload.state : '';

  if (!orderCode || !state) {
    return createErrorResponse({
      statusCode: 400,
      module: moduleName,
      code: 'ORDER_WEBHOOK_FIELDS_REQUIRED',
      message: 'orderCode and state are required.',
    });
  }

  try {
    const { error } = await supabase
      .from('p2p_orders')
      .update({
        current_state: state,
        updated_at: new Date().toISOString(),
        metadata: payload,
      })
      .eq('order_code', orderCode);

    if (error) throw error;

    return createJsonResponse(200, { ok: true });
  } catch (error) {
    return createErrorResponse({
      statusCode: 500,
      module: moduleName,
      code: 'P2P_ORDER_WEBHOOK_FAILED',
      message: error instanceof Error ? error.message : 'Unable to process P2P order webhook.',
      adminAction: 'Validate upstream order webhook payload and P2P order table access.',
    });
  }
}
