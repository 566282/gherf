import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/app/providers/AuthProvider';
import { askLearningTutor, listLearningTutorHistory } from '@/services/api/classroom';

interface LearningTutorPanelProps {
  courseId?: string;
  lessonId?: string;
}

export function LearningTutorPanel({ courseId, lessonId }: LearningTutorPanelProps): JSX.Element {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [prompt, setPrompt] = useState('');

  const { data: history = [], isLoading, error } = useQuery({
    queryKey: ['classroom-tutor-history', profile?.id],
    queryFn: () => listLearningTutorHistory(profile?.id ?? '', 20),
    enabled: Boolean(profile?.id),
  });

  const askMutation = useMutation({
    mutationFn: async (nextPrompt: string) => {
      if (!profile) throw new Error('Authentication required.');
      return askLearningTutor({
        userId: profile.id,
        courseId,
        lessonId,
        prompt: nextPrompt,
      });
    },
    onSuccess: async () => {
      setPrompt('');
      await queryClient.invalidateQueries({ queryKey: ['classroom-tutor-history', profile?.id] });
    },
  });

  const handleSubmit = () => {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    askMutation.mutate(trimmed);
  };

  return (
    <Card className="space-y-4 p-4">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-muted">AI study tutor</p>
        <h2 className="mt-1 text-xl font-semibold text-foreground">Ask for an explanation or practice plan</h2>
        <p className="mt-1 text-sm text-muted">Tutor usage respects the classroom rollout and plan controls.</p>
      </div>

      <label className="block space-y-2">
        <span className="text-sm text-muted">Your question</span>
        <textarea
          className="input-base min-h-24 w-full"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder="Explain this lesson concept with one example."
        />
      </label>

      <Button type="button" onClick={handleSubmit} disabled={askMutation.isPending || !prompt.trim() || !profile}>
        {askMutation.isPending ? 'Asking tutor...' : 'Ask tutor'}
      </Button>

      {askMutation.error ? <p className="text-sm text-danger">{askMutation.error.message}</p> : null}
      {askMutation.isSuccess ? (
        <div className="rounded-xl border border-accent/30 bg-accent/5 p-3">
          <p className="text-xs uppercase tracking-[0.2em] text-muted">Tutor response</p>
          <p className="mt-2 text-sm text-foreground">{askMutation.data.response}</p>
        </div>
      ) : null}

      {error ? <p className="text-sm text-danger">Unable to load tutor history.</p> : null}
      {isLoading ? <p className="text-sm text-muted">Loading tutor history...</p> : null}

      {history.length ? (
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.2em] text-muted">Recent tutor history</p>
          {history.map((entry) => (
            <div key={entry.id} className="rounded-xl border border-border/70 bg-surface-elevated p-3">
              <p className="text-sm font-medium text-foreground">{entry.prompt}</p>
              <p className="mt-1 text-sm text-muted">{entry.response}</p>
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  );
}
