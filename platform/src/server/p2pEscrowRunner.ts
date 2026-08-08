import { processP2PNotificationEvents, runP2PLiquidityHealthJob, runP2PMerchantAnalyticsJob } from '../services/api/p2pCompliance';
import { runP2PAssignmentOrchestrator } from '../services/api/p2pAssignmentOrchestrator';
import { createErrorResponse, createJsonResponse } from './httpResponses';

const moduleName = 'p2p_escrow_runner';

export type P2PEscrowRunnerEvent = {
  httpMethod?: string;
};

export async function handler(event: P2PEscrowRunnerEvent) {
  if ((event.httpMethod ?? 'POST') !== 'POST') {
    return createErrorResponse({
      statusCode: 405,
      module: moduleName,
      code: 'METHOD_NOT_ALLOWED',
      message: 'Method not allowed.',
    });
  }

  try {
    const [liquidity, analytics, notificationsSent, assignment] = await Promise.all([
      runP2PLiquidityHealthJob(),
      runP2PMerchantAnalyticsJob(),
      processP2PNotificationEvents(50),
      runP2PAssignmentOrchestrator(40),
    ]);
    return createJsonResponse(200, { ok: true, liquidity, analytics, notificationsSent, assignment });
  } catch (error) {
    return createErrorResponse({
      statusCode: 500,
      module: moduleName,
      code: 'P2P_ESCROW_RUN_FAILED',
      message: error instanceof Error ? error.message : 'Unable to run P2P escrow jobs.',
      adminAction: 'Inspect escrow orchestration, liquidity job, and notification queue dependencies.',
    });
  }
}
