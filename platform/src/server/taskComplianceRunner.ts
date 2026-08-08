import { computeAndPersistComplianceRiskScore, runIdentityConsistencyCheck } from '@/services/api/complianceEnforcement';
import { listWithdrawalComplianceReviews } from '@/services/api/taskCompliance';
import { createErrorResponse, createJsonResponse } from './httpResponses';

const moduleName = 'task_compliance_runner';

export type TaskComplianceRunnerEvent = {
  httpMethod?: string;
};

export async function handler(event: TaskComplianceRunnerEvent) {
  if ((event.httpMethod ?? 'POST') !== 'POST') {
    return createErrorResponse({
      statusCode: 405,
      module: moduleName,
      code: 'METHOD_NOT_ALLOWED',
      message: 'Method not allowed.',
    });
  }

  try {
    const reviews = await listWithdrawalComplianceReviews(80);
    const impactedUsers = Array.from(new Set(reviews.map((review) => review.userId)));

    const riskOutputs: Array<Record<string, unknown>> = [];

    for (const userId of impactedUsers) {
      const risk = await computeAndPersistComplianceRiskScore(userId);
      const identity = await runIdentityConsistencyCheck(userId, {
        profileName: null,
        kycName: null,
        socialHandleName: null,
        historicalName: null,
      });

      riskOutputs.push({
        userId,
        risk,
        identity,
      });
    }

    return createJsonResponse(200, {
      ok: true,
      reviewedUsers: impactedUsers.length,
      outputs: riskOutputs,
    });
  } catch (error) {
    return createErrorResponse({
      statusCode: 500,
      module: moduleName,
      code: 'TASK_COMPLIANCE_RUN_FAILED',
      message: error instanceof Error ? error.message : 'Unable to run task compliance jobs.',
      adminAction: 'Inspect compliance risk score dependencies and identity consistency providers.',
    });
  }
}
