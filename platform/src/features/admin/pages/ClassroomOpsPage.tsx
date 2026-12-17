import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { LoadingState } from '@/components/ui/DesignSystem';
import { Button } from '@/components/ui/Button';
import {
  getClassroomObservabilityPolicy,
  getClassroomRolloutSettings,
  getClassroomTutorPolicy,
  updateClassroomObservabilityPolicy,
  updateClassroomRolloutSettings,
  updateClassroomTutorPolicy,
  type ClassroomObservabilityPolicy,
  type ClassroomRolloutCohort,
  type ClassroomTutorPolicy,
} from '@/services/api/classroomContracts';

export function ClassroomOpsPage(): JSX.Element {
  const queryClient = useQueryClient();
  const { data: settings, isLoading } = useQuery({
    queryKey: ['classroom-rollout-settings-admin'],
    queryFn: getClassroomRolloutSettings,
  });

  const { data: tutorPolicy, isLoading: tutorPolicyLoading } = useQuery({
    queryKey: ['classroom-tutor-policy-admin'],
    queryFn: getClassroomTutorPolicy,
  });

  const { data: observabilityPolicy, isLoading: observabilityPolicyLoading } = useQuery({
    queryKey: ['classroom-observability-policy-admin'],
    queryFn: getClassroomObservabilityPolicy,
  });

  const [cohort, setCohort] = useState<ClassroomRolloutCohort>('internal');
  const [tutorDraft, setTutorDraft] = useState<ClassroomTutorPolicy | null>(null);
  const [observabilityDraft, setObservabilityDraft] = useState<ClassroomObservabilityPolicy | null>(null);

  useEffect(() => {
    if (tutorPolicy) setTutorDraft(tutorPolicy);
  }, [tutorPolicy]);

  useEffect(() => {
    if (observabilityPolicy) setObservabilityDraft(observabilityPolicy);
  }, [observabilityPolicy]);

  const updateMutation = useMutation({
    mutationFn: updateClassroomRolloutSettings,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['classroom-rollout-settings-admin'] });
      await queryClient.invalidateQueries({ queryKey: ['classroom-rollout-settings'] });
    },
  });

  const tutorMutation = useMutation({
    mutationFn: updateClassroomTutorPolicy,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['classroom-tutor-policy-admin'] });
    },
  });

  const observabilityMutation = useMutation({
    mutationFn: updateClassroomObservabilityPolicy,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['classroom-observability-policy-admin'] });
    },
  });

  const updateTutorDraft = (patch: Partial<ClassroomTutorPolicy>) => {
    setTutorDraft((current) => (current ? { ...current, ...patch } : current));
  };

  const updateObservabilityDraft = (patch: Partial<ClassroomObservabilityPolicy>) => {
    setObservabilityDraft((current) => (current ? { ...current, ...patch } : current));
  };

  if (isLoading || !settings) {
    return <LoadingState label="Loading classroom rollout controls..." />;
  }

  const save = (patch: Partial<typeof settings>) => {
    updateMutation.mutate({ ...patch, cohort });
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-muted">Classroom operations</p>
        <h1 className="text-3xl font-semibold text-foreground">Rollout flags and schema controls</h1>
      </header>

      <Card className="space-y-4 p-4">
        <label className="block space-y-2">
          <span className="text-sm text-muted">Rollout cohort</span>
          <select
            className="input-base w-full"
            value={cohort}
            onChange={(event) => setCohort(event.target.value as ClassroomRolloutCohort)}
          >
            <option value="internal">Internal</option>
            <option value="beta">Beta</option>
            <option value="production">Production</option>
          </select>
        </label>

        <div className="grid gap-2 md:grid-cols-2">
          <Button onClick={() => save({ enabled: !settings.enabled })}>{settings.enabled ? 'Disable classroom' : 'Enable classroom'}</Button>
          <Button onClick={() => save({ allowLearnerRoutes: !settings.allowLearnerRoutes })}>
            {settings.allowLearnerRoutes ? 'Disable learner routes' : 'Enable learner routes'}
          </Button>
          <Button onClick={() => save({ allowAdminRoutes: !settings.allowAdminRoutes })}>
            {settings.allowAdminRoutes ? 'Disable admin routes' : 'Enable admin routes'}
          </Button>
          <Button onClick={() => save({ allowRewardPayouts: !settings.allowRewardPayouts })}>
            {settings.allowRewardPayouts ? 'Disable reward payouts' : 'Enable reward payouts'}
          </Button>
          <Button onClick={() => save({ allowWalletTransfers: !settings.allowWalletTransfers })}>
            {settings.allowWalletTransfers ? 'Disable wallet transfers' : 'Enable wallet transfers'}
          </Button>
          <Button onClick={() => save({ allowTutor: !settings.allowTutor })}>{settings.allowTutor ? 'Disable tutor' : 'Enable tutor'}</Button>
        </div>

        {updateMutation.error ? <p className="text-sm text-danger">{(updateMutation.error as Error).message}</p> : null}
        {updateMutation.isSuccess ? <p className="text-sm text-success">Classroom rollout settings updated.</p> : null}
      </Card>

      <Card className="space-y-4 p-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-muted">AI tutor policy</p>
          <h2 className="mt-1 text-xl font-semibold text-foreground">Model and usage controls</h2>
          <p className="mt-1 text-sm text-muted">
            Provider credentials stay in server secrets. These settings control the model and limits.
          </p>
        </div>

        {tutorPolicyLoading ? <p className="text-sm text-muted">Loading tutor policy...</p> : null}
        {!tutorPolicyLoading && !tutorDraft ? (
          <p className="text-sm text-danger">Unable to load the tutor policy.</p>
        ) : null}

        {tutorDraft ? (
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={tutorDraft.enabled}
                onChange={(event) => updateTutorDraft({ enabled: event.target.checked })}
              />
              Tutor provider policy enabled
            </label>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block space-y-2">
                <span className="text-sm text-muted">Model name</span>
                <input
                  className="input-base w-full"
                  value={tutorDraft.model}
                  onChange={(event) => updateTutorDraft({ model: event.target.value })}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm text-muted">Daily message limit</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  className="input-base w-full"
                  value={tutorDraft.dailyMessageLimit}
                  onChange={(event) => updateTutorDraft({ dailyMessageLimit: Number(event.target.value) })}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm text-muted">Max prompt characters</span>
                <input
                  type="number"
                  min={50}
                  max={8000}
                  className="input-base w-full"
                  value={tutorDraft.maxPromptCharacters}
                  onChange={(event) => updateTutorDraft({ maxPromptCharacters: Number(event.target.value) })}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm text-muted">Max output tokens</span>
                <input
                  type="number"
                  min={32}
                  max={4000}
                  className="input-base w-full"
                  value={tutorDraft.maxOutputTokens}
                  onChange={(event) => updateTutorDraft({ maxOutputTokens: Number(event.target.value) })}
                />
              </label>
            </div>

            <label className="block space-y-2">
              <span className="text-sm text-muted">System instructions</span>
              <textarea
                className="input-base min-h-24 w-full"
                value={tutorDraft.systemPrompt}
                onChange={(event) => updateTutorDraft({ systemPrompt: event.target.value })}
              />
            </label>

            <Button onClick={() => tutorMutation.mutate(tutorDraft)} disabled={tutorMutation.isPending}>
              {tutorMutation.isPending ? 'Saving tutor policy...' : 'Save tutor policy'}
            </Button>
            {tutorMutation.error ? <p className="text-sm text-danger">{(tutorMutation.error as Error).message}</p> : null}
            {tutorMutation.isSuccess ? <p className="text-sm text-success">Tutor policy updated.</p> : null}
          </div>
        ) : null}
      </Card>

      <Card className="space-y-4 p-4">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-muted">Observability alerts</p>
          <h2 className="mt-1 text-xl font-semibold text-foreground">Classroom operations alert policy</h2>
          <p className="mt-1 text-sm text-muted">
            Controls review queues, blocked sessions, held rewards, and blocked tutor message alerts.
          </p>
        </div>

        {observabilityPolicyLoading ? <p className="text-sm text-muted">Loading observability policy...</p> : null}
        {!observabilityPolicyLoading && !observabilityDraft ? (
          <p className="text-sm text-danger">Unable to load the observability policy.</p>
        ) : null}

        {observabilityDraft ? (
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={observabilityDraft.enabled}
                onChange={(event) => updateObservabilityDraft({ enabled: event.target.checked })}
              />
              Observability alerts enabled
            </label>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="block space-y-2">
                <span className="text-sm text-muted">Review alert threshold</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  className="input-base w-full"
                  value={observabilityDraft.reviewSessionThreshold}
                  onChange={(event) => updateObservabilityDraft({ reviewSessionThreshold: Number(event.target.value) })}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm text-muted">Blocked session threshold</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  className="input-base w-full"
                  value={observabilityDraft.blockedSessionThreshold}
                  onChange={(event) => updateObservabilityDraft({ blockedSessionThreshold: Number(event.target.value) })}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm text-muted">Held reward threshold</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  className="input-base w-full"
                  value={observabilityDraft.heldRewardThreshold}
                  onChange={(event) => updateObservabilityDraft({ heldRewardThreshold: Number(event.target.value) })}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm text-muted">Blocked tutor message threshold</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  className="input-base w-full"
                  value={observabilityDraft.blockedTutorThreshold}
                  onChange={(event) => updateObservabilityDraft({ blockedTutorThreshold: Number(event.target.value) })}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm text-muted">Window minutes</span>
                <input
                  type="number"
                  min={5}
                  max={1440}
                  className="input-base w-full"
                  value={observabilityDraft.windowMinutes}
                  onChange={(event) => updateObservabilityDraft({ windowMinutes: Number(event.target.value) })}
                />
              </label>
              <label className="block space-y-2">
                <span className="text-sm text-muted">Alert cooldown minutes</span>
                <input
                  type="number"
                  min={5}
                  max={1440}
                  className="input-base w-full"
                  value={observabilityDraft.alertCooldownMinutes}
                  onChange={(event) => updateObservabilityDraft({ alertCooldownMinutes: Number(event.target.value) })}
                />
              </label>
            </div>

            <Button onClick={() => observabilityMutation.mutate(observabilityDraft)} disabled={observabilityMutation.isPending}>
              {observabilityMutation.isPending ? 'Saving observability policy...' : 'Save observability policy'}
            </Button>
            {observabilityMutation.error ? <p className="text-sm text-danger">{(observabilityMutation.error as Error).message}</p> : null}
            {observabilityMutation.isSuccess ? <p className="text-sm text-success">Observability policy updated.</p> : null}
          </div>
        ) : null}
      </Card>
    </div>
  );
}
