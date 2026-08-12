import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ClassroomCourseBuilderPage } from '@/features/admin/pages/ClassroomCourseBuilderPage';

const classroomApiState = vi.hoisted(() => ({
  getLearningCourse: vi.fn(),
  issueCertificate: vi.fn(),
  listLearningAssignmentsByCourse: vi.fn(),
  listLearningCourses: vi.fn(),
  listLearningExamsByCourse: vi.fn(),
  listLearningProviders: vi.fn(),
  listLearningQuizzesByCourse: vi.fn(),
  upsertLearningAssignment: vi.fn(),
  upsertLearningCourse: vi.fn(),
  upsertLearningExam: vi.fn(),
  upsertLearningLesson: vi.fn(),
  upsertLearningModule: vi.fn(),
  upsertLearningQuiz: vi.fn(),
}));

vi.mock('@/services/api/classroom', () => ({
  getLearningCourse: classroomApiState.getLearningCourse,
  issueCertificate: classroomApiState.issueCertificate,
  listLearningAssignmentsByCourse: classroomApiState.listLearningAssignmentsByCourse,
  listLearningCourses: classroomApiState.listLearningCourses,
  listLearningExamsByCourse: classroomApiState.listLearningExamsByCourse,
  listLearningProviders: classroomApiState.listLearningProviders,
  listLearningQuizzesByCourse: classroomApiState.listLearningQuizzesByCourse,
  upsertLearningAssignment: classroomApiState.upsertLearningAssignment,
  upsertLearningCourse: classroomApiState.upsertLearningCourse,
  upsertLearningExam: classroomApiState.upsertLearningExam,
  upsertLearningLesson: classroomApiState.upsertLearningLesson,
  upsertLearningModule: classroomApiState.upsertLearningModule,
  upsertLearningQuiz: classroomApiState.upsertLearningQuiz,
}));

describe('ClassroomCourseBuilderPage', () => {
  function renderWithProviders() {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ClassroomCourseBuilderPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    classroomApiState.listLearningProviders.mockReset();
    classroomApiState.listLearningCourses.mockReset();
    classroomApiState.getLearningCourse.mockReset();
    classroomApiState.listLearningQuizzesByCourse.mockReset();
    classroomApiState.listLearningAssignmentsByCourse.mockReset();
    classroomApiState.listLearningExamsByCourse.mockReset();
    classroomApiState.upsertLearningCourse.mockReset();
    classroomApiState.upsertLearningModule.mockReset();
    classroomApiState.upsertLearningLesson.mockReset();
    classroomApiState.upsertLearningQuiz.mockReset();
    classroomApiState.upsertLearningAssignment.mockReset();
    classroomApiState.upsertLearningExam.mockReset();
    classroomApiState.issueCertificate.mockReset();

    classroomApiState.listLearningProviders.mockResolvedValue([
      { id: 'provider-1', name: 'Provider One', slug: 'provider-one', institutionType: 'provider', status: 'active', config: {} },
    ]);

    classroomApiState.listLearningCourses.mockResolvedValue([
      {
        id: 'course-1',
        title: 'Course One',
        description: 'Desc',
        difficulty: 'beginner',
        language: 'en',
        durationMinutes: 120,
        pricingType: 'free',
        rewardPlan: {},
        status: 'draft',
        institutionId: 'provider-1',
        categoryId: undefined,
        metadata: {},
        createdAt: '2026-08-10T00:00:00.000Z',
      },
    ]);

    classroomApiState.getLearningCourse.mockResolvedValue({
      id: 'course-1',
      title: 'Course One',
      description: 'Desc',
      difficulty: 'beginner',
      language: 'en',
      durationMinutes: 120,
      pricingType: 'free',
      rewardPlan: {},
      status: 'draft',
      institutionId: 'provider-1',
      categoryId: undefined,
      metadata: {},
      createdAt: '2026-08-10T00:00:00.000Z',
      modules: [],
    });

    classroomApiState.listLearningQuizzesByCourse.mockResolvedValue([]);
    classroomApiState.listLearningAssignmentsByCourse.mockResolvedValue([]);
    classroomApiState.listLearningExamsByCourse.mockResolvedValue([]);

    classroomApiState.upsertLearningCourse.mockResolvedValue({
      id: 'course-1',
      title: 'Course One',
      description: 'Desc',
      difficulty: 'beginner',
      language: 'en',
      durationMinutes: 120,
      pricingType: 'free',
      rewardPlan: {},
      status: 'draft',
      institutionId: 'provider-1',
      categoryId: undefined,
      metadata: {},
      createdAt: '2026-08-10T00:00:00.000Z',
    });
  });

  it('renders all builder phases', async () => {
    renderWithProviders();

    expect(await screen.findByText('Classroom course builder')).toBeInTheDocument();
    expect(screen.getByText('Phase 1: Course')).toBeInTheDocument();
    expect(screen.getByText('Phase 2: Module and lesson')).toBeInTheDocument();
    expect(screen.getByText('Phase 3: Quiz, assignment, exam')).toBeInTheDocument();
    expect(screen.getByText('Phase 4: Certificate and reward campaign')).toBeInTheDocument();
  });

  it('loads course selector with all statuses for admin editing', async () => {
    renderWithProviders();

    await screen.findByText('Classroom course builder');

    await waitFor(() => {
      expect(classroomApiState.listLearningCourses).toHaveBeenCalledWith({ status: 'all', limit: 200 });
    });
  });

  it('saves course from phase 1 form', async () => {
    const user = userEvent.setup();

    renderWithProviders();

    await screen.findByText('Classroom course builder');
    await screen.findByRole('option', { name: 'Provider One' });

    await user.selectOptions(screen.getByLabelText('Provider'), 'provider-1');
    await user.type(screen.getByLabelText('Course title'), 'Growth Course');

    await user.click(screen.getByRole('button', { name: 'Save course' }));

    await waitFor(() => {
      expect(classroomApiState.upsertLearningCourse).toHaveBeenCalled();
      expect(classroomApiState.upsertLearningCourse.mock.calls[0][0]).toEqual(
        expect.objectContaining({
          institutionId: 'provider-1',
          title: 'Growth Course',
          pricingType: 'free',
        }),
      );
    });
  }, 15000);

  it('loads and updates selected course metadata', async () => {
    const user = userEvent.setup();

    renderWithProviders();

    await screen.findByText('Classroom course builder');
    await screen.findByRole('option', { name: 'Course One' });

    await user.selectOptions(screen.getByLabelText('Active course'), 'course-1');

    const titleInput = await screen.findByLabelText('Course title');
    expect(titleInput).toHaveValue('Course One');

    const metadataInput = screen.getByLabelText('Course metadata (JSON)');
    await user.clear(metadataInput);
    await user.click(metadataInput);
    await user.paste('{"seedKey":"wmcs_ai_genai_course","editable":true}');

    await user.clear(titleInput);
    await user.type(titleInput, 'Course One Updated');

    await user.click(screen.getByRole('button', { name: 'Update selected course' }));

    await waitFor(() => {
      expect(classroomApiState.upsertLearningCourse).toHaveBeenCalled();
      expect(classroomApiState.upsertLearningCourse.mock.calls[0][0]).toEqual(
        expect.objectContaining({
          id: 'course-1',
          title: 'Course One Updated',
          metadata: {
            seedKey: 'wmcs_ai_genai_course',
            editable: true,
          },
        }),
      );
    });
  }, 15000);

  it('updates module inline from selected course editor', async () => {
    const user = userEvent.setup();

    classroomApiState.getLearningCourse.mockResolvedValue({
      id: 'course-1',
      title: 'Course One',
      description: 'Desc',
      difficulty: 'beginner',
      language: 'en',
      durationMinutes: 120,
      pricingType: 'free',
      rewardPlan: {},
      status: 'draft',
      institutionId: 'provider-1',
      categoryId: undefined,
      metadata: {},
      createdAt: '2026-08-10T00:00:00.000Z',
      modules: [
        {
          id: 'module-1',
          courseId: 'course-1',
          title: 'Module One',
          sortOrder: 1,
          metadata: {},
          lessons: [
            {
              id: 'lesson-1',
              moduleId: 'module-1',
              lessonType: 'video',
              title: 'Lesson One',
              contentUrl: undefined,
              durationSeconds: 600,
              verificationConfig: {},
              sortOrder: 1,
              metadata: {},
            },
          ],
        },
      ],
    });

    classroomApiState.upsertLearningModule.mockResolvedValue({
      id: 'module-1',
      courseId: 'course-1',
      title: 'Module One Updated',
      sortOrder: 2,
      metadata: {},
      lessons: [],
    });

    renderWithProviders();

    await screen.findByText('Classroom course builder');
    await screen.findByRole('option', { name: 'Course One' });
    await user.selectOptions(screen.getByLabelText('Active course'), 'course-1');

    await screen.findByDisplayValue('Module One');

    const moduleTitleInput = screen.getByDisplayValue('Module One');
    await user.clear(moduleTitleInput);
    await user.type(moduleTitleInput, 'Module One Updated');

    const moduleGrid = moduleTitleInput.closest('div.grid');
    expect(moduleGrid).not.toBeNull();
    const moduleSortInput = within(moduleGrid as HTMLElement).getByLabelText('Sort order');
    await user.clear(moduleSortInput);
    await user.type(moduleSortInput, '2');

    await user.click(screen.getByRole('button', { name: 'Update module' }));

    await waitFor(() => {
      expect(classroomApiState.upsertLearningModule).toHaveBeenCalled();
      expect(classroomApiState.upsertLearningModule.mock.calls[0][0]).toEqual(
        expect.objectContaining({
          id: 'module-1',
          courseId: 'course-1',
          title: 'Module One Updated',
        }),
      );
    });
  }, 15000);

  it('updates quiz inline from assessment editor', async () => {
    const user = userEvent.setup();

    classroomApiState.listLearningQuizzesByCourse.mockResolvedValue([
      {
        id: 'quiz-1',
        lessonId: undefined,
        courseId: 'course-1',
        title: 'Original Quiz Title',
        passingScore: 70,
        attemptLimit: 3,
        questionPayload: { questionCount: 5 },
        status: 'draft',
        metadata: {},
        updatedAt: '2026-08-12T00:00:00.000Z',
      },
    ]);

    classroomApiState.upsertLearningQuiz.mockResolvedValue({
      id: 'quiz-1',
      lessonId: undefined,
      courseId: 'course-1',
      title: 'Updated Quiz Title',
      passingScore: 70,
      attemptLimit: 3,
      questionPayload: { questionCount: 5 },
      status: 'draft',
      metadata: {},
      updatedAt: '2026-08-12T00:00:00.000Z',
    });

    renderWithProviders();

    await screen.findByText('Classroom course builder');
    await screen.findByRole('option', { name: 'Course One' });
    await user.selectOptions(screen.getByLabelText('Active course'), 'course-1');

    const quizTitleInput = await screen.findByDisplayValue('Original Quiz Title');
    await user.clear(quizTitleInput);
    await user.type(quizTitleInput, 'Updated Quiz Title');

    await user.click(screen.getByRole('button', { name: 'Update quiz' }));

    await waitFor(() => {
      expect(classroomApiState.upsertLearningQuiz).toHaveBeenCalled();
      expect(classroomApiState.upsertLearningQuiz.mock.calls[0][0]).toEqual(
        expect.objectContaining({
          id: 'quiz-1',
          courseId: 'course-1',
          title: 'Updated Quiz Title',
        }),
      );
    });
  }, 15000);

  it('updates assignment inline from assessment editor', async () => {
    const user = userEvent.setup();

    classroomApiState.listLearningAssignmentsByCourse.mockResolvedValue([
      {
        id: 'assignment-1',
        lessonId: undefined,
        courseId: 'course-1',
        title: 'Original Assignment Title',
        instructions: 'Original assignment instructions',
        rubric: { passingScore: 70 },
        maxScore: 100,
        status: 'draft',
        metadata: {},
        updatedAt: '2026-08-12T00:00:00.000Z',
      },
    ]);

    classroomApiState.upsertLearningAssignment.mockResolvedValue({
      id: 'assignment-1',
      lessonId: undefined,
      courseId: 'course-1',
      title: 'Updated Assignment Title',
      instructions: 'Original assignment instructions',
      rubric: { passingScore: 70 },
      maxScore: 100,
      status: 'draft',
      metadata: {},
      updatedAt: '2026-08-12T00:00:00.000Z',
    });

    renderWithProviders();

    await screen.findByText('Classroom course builder');
    await screen.findByRole('option', { name: 'Course One' });
    await user.selectOptions(screen.getByLabelText('Active course'), 'course-1');

    const assignmentTitleInput = await screen.findByDisplayValue('Original Assignment Title');
    await user.clear(assignmentTitleInput);
    await user.type(assignmentTitleInput, 'Updated Assignment Title');

    await user.click(screen.getByRole('button', { name: 'Update assignment' }));

    await waitFor(() => {
      expect(classroomApiState.upsertLearningAssignment).toHaveBeenCalled();
      expect(classroomApiState.upsertLearningAssignment.mock.calls[0][0]).toEqual(
        expect.objectContaining({
          id: 'assignment-1',
          courseId: 'course-1',
          title: 'Updated Assignment Title',
        }),
      );
    });
  }, 15000);

  it('updates exam inline from assessment editor', async () => {
    const user = userEvent.setup();

    classroomApiState.listLearningExamsByCourse.mockResolvedValue([
      {
        id: 'exam-1',
        lessonId: undefined,
        courseId: 'course-1',
        title: 'Original Exam Title',
        instructions: 'Original exam instructions',
        passingScore: 70,
        attemptLimit: 2,
        durationMinutes: 45,
        questionPayload: { format: 'mixed' },
        status: 'draft',
        metadata: {},
        updatedAt: '2026-08-12T00:00:00.000Z',
      },
    ]);

    classroomApiState.upsertLearningExam.mockResolvedValue({
      id: 'exam-1',
      lessonId: undefined,
      courseId: 'course-1',
      title: 'Updated Exam Title',
      instructions: 'Original exam instructions',
      passingScore: 70,
      attemptLimit: 2,
      durationMinutes: 45,
      questionPayload: { format: 'mixed' },
      status: 'draft',
      metadata: {},
      updatedAt: '2026-08-12T00:00:00.000Z',
    });

    renderWithProviders();

    await screen.findByText('Classroom course builder');
    await screen.findByRole('option', { name: 'Course One' });
    await user.selectOptions(screen.getByLabelText('Active course'), 'course-1');

    const examTitleInput = await screen.findByDisplayValue('Original Exam Title');
    await user.clear(examTitleInput);
    await user.type(examTitleInput, 'Updated Exam Title');

    await user.click(screen.getByRole('button', { name: 'Update exam' }));

    await waitFor(() => {
      expect(classroomApiState.upsertLearningExam).toHaveBeenCalled();
      expect(classroomApiState.upsertLearningExam.mock.calls[0][0]).toEqual(
        expect.objectContaining({
          id: 'exam-1',
          courseId: 'course-1',
          title: 'Updated Exam Title',
        }),
      );
    });
  }, 15000);
});
