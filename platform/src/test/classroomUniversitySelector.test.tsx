import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClassroomHomePage } from '@/features/classroom/pages/ClassroomHomePage';

const classroomApiState = vi.hoisted(() => ({
  getLearningCourse: vi.fn(),
  listLearningCategories: vi.fn(),
  listLearningCourses: vi.fn(),
  listLearningHomeFeed: vi.fn(),
  listLearningProviders: vi.fn(),
}));

vi.mock('@/app/providers/AuthProvider', () => ({
  useAuth: () => ({ profile: { id: 'user-1' } }),
}));

vi.mock('@/services/api/classroom', () => ({
  getLearningCourse: classroomApiState.getLearningCourse,
  listLearningCategories: classroomApiState.listLearningCategories,
  listLearningCourses: classroomApiState.listLearningCourses,
  listLearningHomeFeed: classroomApiState.listLearningHomeFeed,
  listLearningProviders: classroomApiState.listLearningProviders,
}));

describe('ClassroomHomePage university selector', () => {
  function renderPage() {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ClassroomHomePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    classroomApiState.getLearningCourse.mockReset();
    classroomApiState.listLearningCategories.mockReset();
    classroomApiState.listLearningCourses.mockReset();
    classroomApiState.listLearningHomeFeed.mockReset();
    classroomApiState.listLearningProviders.mockReset();

    classroomApiState.listLearningHomeFeed.mockResolvedValue({
      recommended: [
        {
          id: 'course-feed-1',
          title: 'Intro to Analytics',
          description: 'Feed course',
          difficulty: 'beginner',
          language: 'en',
          durationMinutes: 90,
          pricingType: 'free',
          rewardPlan: {},
          status: 'published',
          institutionId: 'inst-1',
          metadata: {},
          createdAt: '2026-08-10T00:00:00.000Z',
        },
      ],
      continueLearning: [],
      trending: [],
      newCourses: [],
    });

    classroomApiState.listLearningProviders.mockResolvedValue([
      { id: 'inst-1', name: 'MIT', slug: 'mit', institutionType: 'university', status: 'active', config: {} },
      { id: 'inst-2', name: 'Open University', slug: 'open-university', institutionType: 'university', status: 'active', config: {} },
      { id: 'inst-3', name: 'Saylor Academy', slug: 'saylor-academy', institutionType: 'provider', status: 'active', config: {} },
      { id: 'inst-4', name: 'OpenStax', slug: 'openstax', institutionType: 'provider', status: 'active', config: {} },
      { id: 'inst-5', name: 'Platform Academy', slug: 'platform-academy', institutionType: 'platform', status: 'active', config: {} },
      { id: 'inst-6', name: 'Partner Universities', slug: 'partner-universities', institutionType: 'partner', status: 'active', config: {} },
      { id: 'inst-7', name: 'Professional Institutions', slug: 'professional-institutions', institutionType: 'professional', status: 'active', config: {} },
    ]);

    classroomApiState.listLearningCategories.mockResolvedValue([
      { id: 'subj-1', name: 'Computer Science', slug: 'computer-science' },
      { id: 'subj-2', name: 'Business', slug: 'business' },
    ]);

    classroomApiState.listLearningCourses.mockResolvedValue([
      {
        id: 'course-1',
        title: 'Algorithms 101',
        description: 'Algorithms fundamentals',
        difficulty: 'beginner',
        language: 'en',
        durationMinutes: 120,
        pricingType: 'free',
        rewardPlan: {},
        status: 'published',
        institutionId: 'inst-1',
        categoryId: 'subj-1',
        metadata: {},
        createdAt: '2026-08-10T00:00:00.000Z',
      },
    ]);

    classroomApiState.getLearningCourse.mockResolvedValue({
      id: 'course-1',
      title: 'Algorithms 101',
      description: 'Algorithms fundamentals',
      difficulty: 'beginner',
      language: 'en',
      durationMinutes: 120,
      pricingType: 'free',
      rewardPlan: {},
      status: 'published',
      institutionId: 'inst-1',
      categoryId: 'subj-1',
      metadata: {},
      createdAt: '2026-08-10T00:00:00.000Z',
      modules: [
        {
          id: 'module-1',
          courseId: 'course-1',
          title: 'Foundations',
          sortOrder: 1,
          metadata: {},
          lessons: [
            { id: 'lesson-1', moduleId: 'module-1', lessonType: 'video', title: 'Big O Intro', durationSeconds: 600, verificationConfig: {}, sortOrder: 1 },
          ],
        },
      ],
    });
  });

  it('shows institution list and supports Institution -> Subject -> Course -> Learning Path', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Where do you want to learn?')).toBeInTheDocument();

    await screen.findByRole('option', { name: 'MIT' });
    await screen.findByRole('option', { name: 'Open University' });
    await screen.findByRole('option', { name: 'Saylor Academy' });
    await screen.findByRole('option', { name: 'OpenStax' });
    await screen.findByRole('option', { name: 'Platform Academy' });
    await screen.findByRole('option', { name: 'Partner Universities' });
    await screen.findByRole('option', { name: 'Professional Institutions' });

    expect(screen.getAllByText('MIT').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Open University').length).toBeGreaterThan(0);

    await user.selectOptions(screen.getByLabelText('Institution'), 'inst-1');
    await user.selectOptions(screen.getByLabelText('Subject'), 'subj-1');

    await waitFor(() => {
      expect(classroomApiState.listLearningCourses).toHaveBeenCalledWith(
        expect.objectContaining({ institutionId: 'inst-1', categoryId: 'subj-1' }),
      );
    });

    await screen.findByRole('option', { name: 'Algorithms 101' });
    await user.selectOptions(screen.getByLabelText('Course'), 'course-1');

    expect(await screen.findByText('Learning path')).toBeInTheDocument();
    expect(await screen.findByText(/Foundations/)).toBeInTheDocument();
    expect(screen.getByText('1.1 Big O Intro (video)')).toBeInTheDocument();
  });
});
