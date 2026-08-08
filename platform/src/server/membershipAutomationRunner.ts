import { runMembershipAutomationJobs } from '../services/api/membershipAdmin';
import { createErrorResponse, createJsonResponse } from './httpResponses';

const moduleName = 'membership_automation_runner';

export type MembershipAutomationEvent = {
  httpMethod?: string;
};

export async function handler(event: MembershipAutomationEvent) {
  if ((event.httpMethod ?? 'POST') !== 'POST') {
    return createErrorResponse({
      statusCode: 405,
      module: moduleName,
      code: 'METHOD_NOT_ALLOWED',
      message: 'Method not allowed.',
    });
  }

  try {
    await runMembershipAutomationJobs();
    return createJsonResponse(200, { ok: true });
  } catch (error) {
    return createErrorResponse({
      statusCode: 500,
      module: moduleName,
      code: 'AUTOMATION_RUN_FAILED',
      message: error instanceof Error ? error.message : 'Unable to run membership automation jobs.',
      adminAction: 'Check membership automation runbook state and queued plan update records.',
    });
  }
}
