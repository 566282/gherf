import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CareerRoadmapPage } from '@/features/classroom/pages/CareerRoadmapPage';
import { LearningTutorPanel } from '@/features/classroom/components/LearningTutorPanel';

const classroomApiState = vi.hoisted(() => ({
  listLearningSkillPaths: vi.fn(),
  listLearningCareerRoadmaps: vi.fn(),
  listRecommendedLearningSteps: vi.fn(),
  listLearningTutorHistory: vi.fn(),
  askLearningTutor: vi.fn(),
}));

vi.mock('@/app/providers/AuthProvider', () => ({
  useAuth: () => ({ profile: { id: 'user-1', fullName: 'Learner' } }),
}));

vi.mock('@/services/api/classroom', () => ({
  listLearningSkillPaths: classroomApiState.listLearningSkillPaths,
  listLearningCareerRoadmaps: classroomApiState.listLearningCareerRoadmaps,
  listRecommendedLearningSteps: classroomApiState.listRecommendedLearningSteps,
  listLearningTutorHistory: classroomApiState.listLearningTutorHistory,
  askLearningTutor: classroomApiState.askLearningTutor,
}));

function renderWithProviders(ui: JSX.Element) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('classroom career roadmap page', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    classroomApiState.listLearningSkillPaths.mockResolvedValue([
      {
        id: 'path-1',
        slug: 'programming-foundations',
        name: 'Programming foundations',
        description: 'From basics to APIs.',
        domain: 'programming',
        status: 'active',
        metadata: {},
        nodes: [
          {
            id: 'node-1',
            pathId: 'path-1',
            slug: 'python-basics',
            title: 'Python basics',
            description: 'Control flow.',
            level: 1,
            sortOrder: 1,
            metadata: {},
          },
          {
            id: 'node-2',
            pathId: 'path-1',
            slug: 'functions',
            title: 'Functions',
            description: 'Reusable logic.',
            level: 2,
            prerequisiteNodeId: 'node-1',
            sortOrder: 2,
            metadata: {},
          },
        ],
      },
    ]);

    classroomApiState.listLearningCareerRoadmaps.mockResolvedValue([
      {
        id: 'roadmap-1',
        slug: 'software-engineer',
        title: 'Software Engineer',
        description: 'Build application fundamentals.',
        targetRole: 'Software Engineer',
        status: 'active',
        progressPercent: 50,
        metadata: {},
        steps: [
          {
            id: 'step-1',
            roadmapId: 'roadmap-1',
            stepOrder: 1,
            title: 'Python basics',
            description: 'Write simple scripts.',
            courseId: 'course-1',
            courseTitle: 'Programming 101',
            estimatedWeeks: 3,
            rewardProjection: 50,
            status: 'completed',
            metadata: {},
          },
          {
            id: 'step-2',
            roadmapId: 'roadmap-1',
            stepOrder: 2,
            title: 'APIs and integrations',
            description: 'Connect services.',
            estimatedWeeks: 4,
            rewardProjection: 90,
            status: 'not_started',
            metadata: {},
          },
        ],
      },
    ]);

    classroomApiState.listRecommendedLearningSteps.mockResolvedValue([
      {
        roadmapId: 'roadmap-1',
        roadmapTitle: 'Software Engineer',
        stepId: 'step-2',
        stepOrder: 2,
        title: 'APIs and integrations',
        estimatedWeeks: 4,
        status: 'not_started',
      },
    ]);
  });

  it('renders skill tree, career roadmaps, progress, and recommended next steps', async () => {
    renderWithProviders(<CareerRoadmapPage />);

    expect(await screen.findByText('Skill tree and career roadmaps')).toBeInTheDocument();
    expect(await screen.findByText('Programming foundations')).toBeInTheDocument();
    expect(screen.getByText('Level 2: Functions')).toBeInTheDocument();
    expect(screen.getByText('Requires: Python basics')).toBeInTheDocument();
    expect(screen.getByText('Recommended next steps')).toBeInTheDocument();
    expect(screen.getAllByText('APIs and integrations').length).toBeGreaterThan(0);
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText('Not started')).toBeInTheDocument();
  }, 15000);

  it('asks the tutor and shows the response and history', async () => {
    classroomApiState.listLearningTutorHistory.mockResolvedValue([
      {
        id: 'tutor-1',
        user_id: 'user-1',
        course_id: 'course-1',
        lesson_id: null,
        prompt: 'What is an API?',
        response: 'An API is a defined interface for services to communicate.',
        tokens_used: 80,
        status: 'completed',
        metadata: {},
        created_at: '2026-08-12T10:00:00.000Z',
      },
    ]);
    classroomApiState.askLearningTutor.mockResolvedValue({
      id: 'tutor-2',
      response: 'Tutor summary: Explain loops briefly.',
    });

    const user = userEvent.setup();
    renderWithProviders(<LearningTutorPanel courseId="course-1" />);

    expect(await screen.findByText('What is an API?')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Your question'), 'Explain loops briefly.');
    await user.click(screen.getByRole('button', { name: 'Ask tutor' }));

    await waitFor(() =>
      expect(classroomApiState.askLearningTutor).toHaveBeenCalledWith({
        userId: 'user-1',
        courseId: 'course-1',
        lessonId: undefined,
        prompt: 'Explain loops briefly.',
      }),
    );
    expect(await screen.findByText('Tutor summary: Explain loops briefly.')).toBeInTheDocument();
  }, 15000);
});
