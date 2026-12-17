import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/DesignSystem';
import { useAuth } from '@/app/providers/AuthProvider';
import {
  listLearningCareerRoadmaps,
  listLearningSkillPaths,
  listRecommendedLearningSteps,
  type LearningStepStatus,
} from '@/services/api/classroom';

const statusLabels: Record<LearningStepStatus, string> = {
  completed: 'Completed',
  in_progress: 'In progress',
  not_started: 'Not started',
};

export function CareerRoadmapPage(): JSX.Element {
  const { profile } = useAuth();
  const userId = profile?.id;

  const pathsQuery = useQuery({
    queryKey: ['classroom-skill-paths'],
    queryFn: listLearningSkillPaths,
  });

  const roadmapsQuery = useQuery({
    queryKey: ['classroom-career-roadmaps', userId],
    queryFn: () => listLearningCareerRoadmaps(userId),
    enabled: Boolean(userId),
  });

  const recommendedQuery = useQuery({
    queryKey: ['classroom-recommended-steps', userId],
    queryFn: () => listRecommendedLearningSteps(userId ?? '', 3),
    enabled: Boolean(userId),
  });

  const isLoading = pathsQuery.isLoading || roadmapsQuery.isLoading;
  const error = pathsQuery.error ?? roadmapsQuery.error;

  if (isLoading) {
    return <LoadingState label="Loading skill tree and career roadmaps..." />;
  }

  if (error) {
    return (
      <ErrorState
        message="Unable to load the skill tree and career roadmaps."
        onRetry={() => {
          void pathsQuery.refetch();
          void roadmapsQuery.refetch();
        }}
      />
    );
  }

  const paths = pathsQuery.data ?? [];
  const roadmaps = roadmapsQuery.data ?? [];
  const recommended = recommendedQuery.data ?? [];

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-muted">Classroom roadmaps</p>
        <h1 className="text-3xl font-semibold text-foreground">Skill tree and career roadmaps</h1>
        <p className="text-sm text-muted">Follow a role track and see the next milestone based on your completed courses.</p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link to="/app/classroom" className="text-sm font-medium text-accent">
            Back to classroom
          </Link>
          <Link to="/app/classroom/my-learning" className="text-sm font-medium text-accent">
            View my learning
          </Link>
        </div>
      </header>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">Recommended next steps</h2>
        {recommended.length ? (
          <div className="grid gap-3 md:grid-cols-3">
            {recommended.map((step) => (
              <Card key={step.stepId} className="space-y-2 p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-muted">{step.roadmapTitle}</p>
                <h3 className="text-lg font-semibold text-foreground">{step.title}</h3>
                <p className="text-xs text-muted">
                  {statusLabels[step.status]} • {step.estimatedWeeks} week(s)
                </p>
                {step.courseId ? (
                  <Link to={`/app/classroom/courses/${step.courseId}`} className="text-sm font-medium text-accent">
                    Open course
                  </Link>
                ) : (
                  <p className="text-xs text-muted">Find a matching course in the classroom catalog.</p>
                )}
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState title="No pending roadmap steps." description="Pick a roadmap below to start a learning track." />
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">Skill tree</h2>
        {paths.length ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {paths.map((skillPath) => (
              <Card key={skillPath.id} className="space-y-3 p-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-muted">{skillPath.domain}</p>
                  <h3 className="text-lg font-semibold text-foreground">{skillPath.name}</h3>
                  <p className="text-sm text-muted">{skillPath.description}</p>
                </div>
                <ol className="space-y-2">
                  {skillPath.nodes.map((node) => {
                    const prerequisite = node.prerequisiteNodeId
                      ? skillPath.nodes.find((candidate) => candidate.id === node.prerequisiteNodeId)
                      : undefined;

                    return (
                      <li key={node.id} className="rounded-xl border border-border/70 bg-surface-elevated p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-medium text-foreground">
                            Level {node.level}: {node.title}
                          </p>
                          {node.courseId ? (
                            <Link to={`/app/classroom/courses/${node.courseId}`} className="text-xs font-medium text-accent">
                              Linked course
                            </Link>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs text-muted">{node.description}</p>
                        {prerequisite ? (
                          <p className="mt-1 text-xs text-muted">Requires: {prerequisite.title}</p>
                        ) : null}
                      </li>
                    );
                  })}
                </ol>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState title="No skill paths yet." description="Skill paths will appear after classroom seeding is applied." />
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">Career roadmaps</h2>
        {roadmaps.length ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {roadmaps.map((roadmap) => (
              <Card key={roadmap.id} className="space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.2em] text-muted">{roadmap.targetRole}</p>
                    <h3 className="text-lg font-semibold text-foreground">{roadmap.title}</h3>
                    <p className="text-sm text-muted">{roadmap.description}</p>
                  </div>
                  <p className="text-2xl font-semibold text-foreground">{roadmap.progressPercent}%</p>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-surface-elevated">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${Math.max(0, Math.min(100, roadmap.progressPercent))}%` }}
                  />
                </div>
                <ol className="space-y-2">
                  {roadmap.steps.map((step) => (
                    <li key={step.id} className="rounded-xl border border-border/70 bg-surface-elevated p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium text-foreground">
                          {step.stepOrder}. {step.title}
                        </p>
                        <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted">
                          {statusLabels[step.status]}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted">{step.description}</p>
                      <p className="mt-1 text-xs text-muted">
                        {step.estimatedWeeks} week(s) • Reward projection {step.rewardProjection}
                        {step.courseTitle ? ` • ${step.courseTitle}` : ''}
                      </p>
                      {step.courseId ? (
                        <Link to={`/app/classroom/courses/${step.courseId}`} className="mt-1 inline-block text-xs font-medium text-accent">
                          Open course
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ol>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState title="No career roadmaps yet." description="Roadmap templates will appear after classroom seeding is applied." />
        )}
      </section>
    </div>
  );
}
