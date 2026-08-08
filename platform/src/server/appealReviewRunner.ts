import { listComplianceAppeals } from '@/services/api/appeals';
import { notifySuperAdmins } from '@/services/api/communications';
import { createErrorResponse, createJsonResponse } from './httpResponses';

const moduleName = 'appeal_review_runner';

export type AppealReviewRunnerEvent = {
  httpMethod?: string;
};

export async function handler(event: AppealReviewRunnerEvent) {
  if ((event.httpMethod ?? 'POST') !== 'POST') {
    return createErrorResponse({
      statusCode: 405,
      module: moduleName,
      code: 'METHOD_NOT_ALLOWED',
      message: 'Method not allowed.',
    });
  }

  try {
    const appeals = await listComplianceAppeals(120);
    const dueAppeals = appeals.filter((appeal) => {
      if (!appeal.slaDueAt) return false;
      return new Date(appeal.slaDueAt).getTime() <= Date.now() && (appeal.state === 'in_review' || appeal.state === 'fee_pending');
    });

    if (dueAppeals.length) {
      await notifySuperAdmins({
        title: 'Compliance appeals SLA alert',
        message: `${dueAppeals.length} appeal(s) have reached or exceeded SLA and require reviewer action.`,
        type: 'warning',
        category: 'transactional',
        metadata: {
          dueAppealIds: dueAppeals.map((appeal) => appeal.id),
        },
      });
    }

    return createJsonResponse(200, {
      ok: true,
      totalAppeals: appeals.length,
      dueAppeals: dueAppeals.length,
    });
  } catch (error) {
    return createErrorResponse({
      statusCode: 500,
      module: moduleName,
      code: 'APPEAL_REVIEW_RUN_FAILED',
      message: error instanceof Error ? error.message : 'Unable to run appeal review jobs.',
      adminAction: 'Review appeal ingestion data and notification delivery dependencies.',
    });
  }
}
