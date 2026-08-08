import { runP2PComplianceJob } from '../services/api/p2pCompliance';
import { createErrorResponse, createJsonResponse } from './httpResponses';

const moduleName = 'p2p_compliance_runner';

export type P2PComplianceRunnerEvent = {
  httpMethod?: string;
};

export async function handler(event: P2PComplianceRunnerEvent) {
  if ((event.httpMethod ?? 'POST') !== 'POST') {
    return createErrorResponse({
      statusCode: 405,
      module: moduleName,
      code: 'METHOD_NOT_ALLOWED',
      message: 'Method not allowed.',
    });
  }

  try {
    const compliance = await runP2PComplianceJob();
    return createJsonResponse(200, { ok: true, compliance });
  } catch (error) {
    return createErrorResponse({
      statusCode: 500,
      module: moduleName,
      code: 'P2P_COMPLIANCE_RUN_FAILED',
      message: error instanceof Error ? error.message : 'Unable to run P2P compliance jobs.',
      adminAction: 'Inspect P2P compliance metrics dependencies and merchant risk job inputs.',
    });
  }
}
