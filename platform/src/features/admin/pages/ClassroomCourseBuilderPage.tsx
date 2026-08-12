import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import {
  getLearningCourse,
  issueCertificate,
  listLearningAssignmentsByCourse,
  listLearningCourses,
  listLearningExamsByCourse,
  listLearningProviders,
  listLearningQuizzesByCourse,
  upsertLearningAssignment,
  upsertLearningCourse,
  upsertLearningExam,
  upsertLearningLesson,
  upsertLearningModule,
  upsertLearningQuiz,
} from '@/services/api/classroom';

const lessonTypeOptions = ['video', 'pdf', 'article', 'quiz', 'assignment', 'exam'];

function toPrettyJson(value: unknown): string {
  try {
    return JSON.stringify(value ?? {}, null, 2);
  } catch {
    return '{}';
  }
}

function parseJsonObject(raw: string): Record<string, unknown> {
  if (!raw.trim()) return {};

  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Metadata must be a JSON object.');
  }

  return parsed as Record<string, unknown>;
}

interface ModuleEditorDraft {
  title: string;
  sortOrder: number;
}

interface LessonEditorDraft {
  lessonType: string;
  title: string;
  contentUrl: string;
  durationSeconds: number;
  sortOrder: number;
}

interface QuizEditorDraft {
  title: string;
  passingScore: number;
  lessonId: string;
  attemptLimit: number;
  status: 'draft' | 'published' | 'archived';
  questionPayload: string;
}

interface AssignmentEditorDraft {
  title: string;
  instructions: string;
  maxScore: number;
  lessonId: string;
  status: 'draft' | 'published' | 'archived';
  rubric: string;
}

interface ExamEditorDraft {
  title: string;
  instructions: string;
  passingScore: number;
  durationMinutes: number;
  lessonId: string;
  attemptLimit: number;
  status: 'draft' | 'published' | 'archived';
  questionPayload: string;
}

export function ClassroomCourseBuilderPage(): JSX.Element {
  const queryClient = useQueryClient();

  const [selectedCourseId, setSelectedCourseId] = useState('');

  const [courseTitle, setCourseTitle] = useState('');
  const [courseDescription, setCourseDescription] = useState('');
  const [courseDurationMinutes, setCourseDurationMinutes] = useState(90);
  const [courseStatus, setCourseStatus] = useState<'draft' | 'published' | 'paused' | 'archived'>('draft');
  const [courseMetadata, setCourseMetadata] = useState('{}');
  const [providerId, setProviderId] = useState('');

  const [moduleTitle, setModuleTitle] = useState('');
  const [moduleSortOrder, setModuleSortOrder] = useState(1);

  const [lessonModuleId, setLessonModuleId] = useState('');
  const [lessonType, setLessonType] = useState('video');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonContentUrl, setLessonContentUrl] = useState('');
  const [lessonDurationSeconds, setLessonDurationSeconds] = useState(600);
  const [lessonSortOrder, setLessonSortOrder] = useState(1);

  const [quizLessonId, setQuizLessonId] = useState('');
  const [quizTitle, setQuizTitle] = useState('');
  const [quizPassingScore, setQuizPassingScore] = useState(70);

  const [assignmentLessonId, setAssignmentLessonId] = useState('');
  const [assignmentTitle, setAssignmentTitle] = useState('');
  const [assignmentInstructions, setAssignmentInstructions] = useState('');
  const [assignmentMaxScore, setAssignmentMaxScore] = useState(100);

  const [examLessonId, setExamLessonId] = useState('');
  const [examTitle, setExamTitle] = useState('');
  const [examInstructions, setExamInstructions] = useState('');
  const [examPassingScore, setExamPassingScore] = useState(70);
  const [examDurationMinutes, setExamDurationMinutes] = useState(60);

  const [certificateUserId, setCertificateUserId] = useState('');
  const [certificateEnrollmentId, setCertificateEnrollmentId] = useState('');
  const [certificateArtifactUrl, setCertificateArtifactUrl] = useState('');
  const [moduleEditorDrafts, setModuleEditorDrafts] = useState<Record<string, ModuleEditorDraft>>({});
  const [lessonEditorDrafts, setLessonEditorDrafts] = useState<Record<string, LessonEditorDraft>>({});
  const [quizEditorDrafts, setQuizEditorDrafts] = useState<Record<string, QuizEditorDraft>>({});
  const [assignmentEditorDrafts, setAssignmentEditorDrafts] = useState<Record<string, AssignmentEditorDraft>>({});
  const [examEditorDrafts, setExamEditorDrafts] = useState<Record<string, ExamEditorDraft>>({});

  const [statusMessage, setStatusMessage] = useState('');

  const { data: providers = [] } = useQuery({
    queryKey: ['classroom-builder-providers'],
    queryFn: listLearningProviders,
  });

  const { data: courses = [] } = useQuery({
    queryKey: ['classroom-builder-courses'],
    queryFn: () => listLearningCourses({ status: 'all', limit: 200 }),
  });

  const seededEditableCourses = useMemo(() => {
    return courses
      .filter((course) => {
        const metadata = course.metadata as Record<string, unknown> | null;
        if (!metadata || typeof metadata !== 'object') return false;
        return metadata.editable === true && typeof metadata.seedKey === 'string';
      })
      .sort((left, right) => left.title.localeCompare(right.title));
  }, [courses]);

  const { data: selectedCourseDetail } = useQuery({
    queryKey: ['classroom-builder-course-detail', selectedCourseId],
    queryFn: () => getLearningCourse(selectedCourseId),
    enabled: Boolean(selectedCourseId),
  });

  const { data: quizzesData } = useQuery({
    queryKey: ['classroom-builder-quizzes', selectedCourseId],
    queryFn: () => listLearningQuizzesByCourse(selectedCourseId),
    enabled: Boolean(selectedCourseId),
  });

  const { data: assignmentsData } = useQuery({
    queryKey: ['classroom-builder-assignments', selectedCourseId],
    queryFn: () => listLearningAssignmentsByCourse(selectedCourseId),
    enabled: Boolean(selectedCourseId),
  });

  const { data: examsData } = useQuery({
    queryKey: ['classroom-builder-exams', selectedCourseId],
    queryFn: () => listLearningExamsByCourse(selectedCourseId),
    enabled: Boolean(selectedCourseId),
  });

  const quizzes = useMemo(() => quizzesData ?? [], [quizzesData]);
  const assignments = useMemo(() => assignmentsData ?? [], [assignmentsData]);
  const exams = useMemo(() => examsData ?? [], [examsData]);

  const lessons = useMemo(() => {
    if (!selectedCourseDetail) return [] as Array<{ id: string; label: string; moduleId: string }>;

    return selectedCourseDetail.modules.flatMap((module) =>
      module.lessons.map((lesson) => ({
        id: lesson.id,
        moduleId: module.id,
        label: `${module.title} / ${lesson.title}`,
      })),
    );
  }, [selectedCourseDetail]);

  useEffect(() => {
    if (!selectedCourseDetail) return;

    setProviderId(selectedCourseDetail.institutionId);
    setCourseTitle(selectedCourseDetail.title);
    setCourseDescription(selectedCourseDetail.description ?? '');
    setCourseDurationMinutes(selectedCourseDetail.durationMinutes);
    setCourseStatus(selectedCourseDetail.status);
    setCourseMetadata(toPrettyJson(selectedCourseDetail.metadata));

    const nextModuleDrafts: Record<string, ModuleEditorDraft> = {};
    const nextLessonDrafts: Record<string, LessonEditorDraft> = {};

    for (const module of selectedCourseDetail.modules) {
      nextModuleDrafts[module.id] = {
        title: module.title,
        sortOrder: module.sortOrder,
      };

      for (const lesson of module.lessons) {
        nextLessonDrafts[lesson.id] = {
          lessonType: lesson.lessonType,
          title: lesson.title,
          contentUrl: lesson.contentUrl ?? '',
          durationSeconds: lesson.durationSeconds,
          sortOrder: lesson.sortOrder,
        };
      }
    }

    setModuleEditorDrafts(nextModuleDrafts);
    setLessonEditorDrafts(nextLessonDrafts);
  }, [selectedCourseDetail]);

  const createCourseMutation = useMutation({
    mutationFn: upsertLearningCourse,
    onSuccess: async (course) => {
      setStatusMessage(`Course saved: ${course.title}`);
      setSelectedCourseId(course.id);
      setProviderId(course.institutionId);
      setCourseTitle(course.title);
      setCourseDescription(course.description);
      setCourseDurationMinutes(course.durationMinutes);
      setCourseStatus(course.status);
      setCourseMetadata(toPrettyJson(course.metadata));
      await queryClient.invalidateQueries({ queryKey: ['classroom-builder-courses'] });
      await queryClient.invalidateQueries({ queryKey: ['classroom-builder-course-detail', course.id] });
      await queryClient.invalidateQueries({ queryKey: ['classroom-admin-catalog'] });
    },
  });

  const createModuleMutation = useMutation({
    mutationFn: upsertLearningModule,
    onSuccess: async () => {
      setStatusMessage('Module saved.');
      setModuleTitle('');
      await queryClient.invalidateQueries({ queryKey: ['classroom-builder-course-detail', selectedCourseId] });
    },
  });

  const createLessonMutation = useMutation({
    mutationFn: upsertLearningLesson,
    onSuccess: async () => {
      setStatusMessage('Lesson saved.');
      setLessonTitle('');
      setLessonContentUrl('');
      await queryClient.invalidateQueries({ queryKey: ['classroom-builder-course-detail', selectedCourseId] });
    },
  });

  const updateModuleMutation = useMutation({
    mutationFn: upsertLearningModule,
    onSuccess: async () => {
      setStatusMessage('Module updated.');
      await queryClient.invalidateQueries({ queryKey: ['classroom-builder-course-detail', selectedCourseId] });
    },
  });

  const updateLessonMutation = useMutation({
    mutationFn: upsertLearningLesson,
    onSuccess: async () => {
      setStatusMessage('Lesson updated.');
      await queryClient.invalidateQueries({ queryKey: ['classroom-builder-course-detail', selectedCourseId] });
    },
  });

  const createQuizMutation = useMutation({
    mutationFn: upsertLearningQuiz,
    onSuccess: async () => {
      setStatusMessage('Quiz saved.');
      setQuizTitle('');
      await queryClient.invalidateQueries({ queryKey: ['classroom-builder-quizzes', selectedCourseId] });
    },
  });

  const createAssignmentMutation = useMutation({
    mutationFn: upsertLearningAssignment,
    onSuccess: async () => {
      setStatusMessage('Assignment saved.');
      setAssignmentTitle('');
      setAssignmentInstructions('');
      await queryClient.invalidateQueries({ queryKey: ['classroom-builder-assignments', selectedCourseId] });
    },
  });

  const createExamMutation = useMutation({
    mutationFn: upsertLearningExam,
    onSuccess: async () => {
      setStatusMessage('Exam saved.');
      setExamTitle('');
      setExamInstructions('');
      await queryClient.invalidateQueries({ queryKey: ['classroom-builder-exams', selectedCourseId] });
    },
  });

  const updateQuizMutation = useMutation({
    mutationFn: upsertLearningQuiz,
    onSuccess: async () => {
      setStatusMessage('Quiz updated.');
      await queryClient.invalidateQueries({ queryKey: ['classroom-builder-quizzes', selectedCourseId] });
    },
  });

  const updateAssignmentMutation = useMutation({
    mutationFn: upsertLearningAssignment,
    onSuccess: async () => {
      setStatusMessage('Assignment updated.');
      await queryClient.invalidateQueries({ queryKey: ['classroom-builder-assignments', selectedCourseId] });
    },
  });

  const updateExamMutation = useMutation({
    mutationFn: upsertLearningExam,
    onSuccess: async () => {
      setStatusMessage('Exam updated.');
      await queryClient.invalidateQueries({ queryKey: ['classroom-builder-exams', selectedCourseId] });
    },
  });

  const issueCertificateMutation = useMutation({
    mutationFn: issueCertificate,
    onSuccess: (certificate) => {
      setStatusMessage(`Certificate issued: ${certificate.certificate_id}`);
      setCertificateEnrollmentId('');
      setCertificateArtifactUrl('');
    },
  });

  useEffect(() => {
    const nextQuizDrafts: Record<string, QuizEditorDraft> = {};
    for (const quiz of quizzes) {
      nextQuizDrafts[quiz.id] = {
        title: quiz.title,
        passingScore: quiz.passingScore,
        lessonId: quiz.lessonId ?? '',
        attemptLimit: quiz.attemptLimit ?? 1,
        status: quiz.status,
        questionPayload: toPrettyJson(quiz.questionPayload),
      };
    }
    setQuizEditorDrafts(nextQuizDrafts);
  }, [quizzes]);

  useEffect(() => {
    const nextAssignmentDrafts: Record<string, AssignmentEditorDraft> = {};
    for (const assignment of assignments) {
      nextAssignmentDrafts[assignment.id] = {
        title: assignment.title,
        instructions: assignment.instructions,
        maxScore: assignment.maxScore,
        lessonId: assignment.lessonId ?? '',
        status: assignment.status,
        rubric: toPrettyJson(assignment.rubric),
      };
    }
    setAssignmentEditorDrafts(nextAssignmentDrafts);
  }, [assignments]);

  useEffect(() => {
    const nextExamDrafts: Record<string, ExamEditorDraft> = {};
    for (const exam of exams) {
      nextExamDrafts[exam.id] = {
        title: exam.title,
        instructions: exam.instructions,
        passingScore: exam.passingScore,
        durationMinutes: exam.durationMinutes ?? 1,
        lessonId: exam.lessonId ?? '',
        attemptLimit: exam.attemptLimit ?? 1,
        status: exam.status,
        questionPayload: toPrettyJson(exam.questionPayload),
      };
    }
    setExamEditorDrafts(nextExamDrafts);
  }, [exams]);

  const canBuild = Boolean(selectedCourseId);

  return (
    <div className="space-y-6 p-6">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-muted">Classroom course builder</p>
        <h1 className="text-3xl font-semibold text-foreground">Phased course authoring and reward pipeline</h1>
        <p className="text-sm text-muted">Build courses, modules, lessons, quizzes, assignments, exams, certificates, and launch reward campaigns.</p>
      </header>

      {statusMessage ? <p className="text-sm text-success">{statusMessage}</p> : null}

      <Card className="space-y-4 p-4">
        <h2 className="text-xl font-semibold text-foreground">Phase 1: Course</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1">
            <span className="text-xs text-muted">Provider</span>
            <select className="input-base w-full" value={providerId} onChange={(event) => setProviderId(event.target.value)}>
              <option value="">Select provider</option>
              {providers.map((provider) => (
                <option key={provider.id} value={provider.id}>{provider.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted">Status</span>
            <select className="input-base w-full" value={courseStatus} onChange={(event) => setCourseStatus(event.target.value as 'draft' | 'published' | 'paused' | 'archived')}>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="paused">Paused</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label className="space-y-1 md:col-span-2">
            <span className="text-xs text-muted">Course title</span>
            <input className="input-base w-full" value={courseTitle} onChange={(event) => setCourseTitle(event.target.value)} placeholder="Digital Marketing Foundations" />
          </label>
          <label className="space-y-1 md:col-span-2">
            <span className="text-xs text-muted">Description</span>
            <textarea className="input-base min-h-24 w-full" value={courseDescription} onChange={(event) => setCourseDescription(event.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted">Duration (minutes)</span>
            <input type="number" min={1} className="input-base w-full" value={courseDurationMinutes} onChange={(event) => setCourseDurationMinutes(Math.max(1, Number(event.target.value) || 1))} />
          </label>
          <label className="space-y-1 md:col-span-2">
            <span className="text-xs text-muted">Course metadata (JSON)</span>
            <textarea
              className="input-base min-h-40 w-full font-mono text-xs"
              value={courseMetadata}
              onChange={(event) => setCourseMetadata(event.target.value)}
              placeholder='{"level":"beginner_intermediate"}'
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() => {
              try {
                const metadata = parseJsonObject(courseMetadata);
                createCourseMutation.mutate({
                  id: selectedCourseId || undefined,
                  institutionId: providerId,
                  title: courseTitle.trim(),
                  description: courseDescription.trim(),
                  durationMinutes: courseDurationMinutes,
                  pricingType: 'free',
                  status: courseStatus,
                  metadata,
                });
              } catch (error) {
                setStatusMessage(error instanceof Error ? error.message : 'Invalid course metadata JSON.');
              }
            }}
            disabled={createCourseMutation.isPending || !providerId || !courseTitle.trim()}
          >
            {createCourseMutation.isPending ? 'Saving...' : selectedCourseId ? 'Update selected course' : 'Save course'}
          </Button>

          <Button
            variant="ghost"
            onClick={() => {
              setSelectedCourseId('');
              setProviderId('');
              setCourseTitle('');
              setCourseDescription('');
              setCourseDurationMinutes(90);
              setCourseStatus('draft');
              setCourseMetadata('{}');
              setStatusMessage('Course editor reset for new draft.');
            }}
            disabled={createCourseMutation.isPending}
          >
            Start new draft
          </Button>

          <label className="space-y-1">
            <span className="text-xs text-muted">Active course</span>
            <select className="input-base" value={selectedCourseId} onChange={(event) => setSelectedCourseId(event.target.value)}>
              <option value="">Select course</option>
              {courses.map((course) => (
                <option key={course.id} value={course.id}>{course.title}</option>
              ))}
            </select>
          </label>

          {seededEditableCourses.length ? (
            seededEditableCourses.map((course) => {
              return (
                <Button key={course.id} variant="ghost" onClick={() => setSelectedCourseId(course.id)}>
                  {`Edit seeded course: ${course.title}`}
                </Button>
              );
            })
          ) : (
            <p className="text-xs text-muted">
              No editable seeded courses found. Apply the latest classroom seed migrations to make seeded courses available in this editor.
            </p>
          )}
        </div>
      </Card>

      <Card className="space-y-4 p-4">
        <h2 className="text-xl font-semibold text-foreground">Phase 2: Module and lesson</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1">
            <span className="text-xs text-muted">Module title</span>
            <input className="input-base w-full" value={moduleTitle} onChange={(event) => setModuleTitle(event.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted">Sort order</span>
            <input type="number" min={1} className="input-base w-full" value={moduleSortOrder} onChange={(event) => setModuleSortOrder(Math.max(1, Number(event.target.value) || 1))} />
          </label>
        </div>
        <Button
          onClick={() => createModuleMutation.mutate({ courseId: selectedCourseId, title: moduleTitle.trim(), sortOrder: moduleSortOrder })}
          disabled={!canBuild || !moduleTitle.trim() || createModuleMutation.isPending}
        >
          {createModuleMutation.isPending ? 'Saving module...' : 'Save module'}
        </Button>

        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1">
            <span className="text-xs text-muted">Module</span>
            <select className="input-base w-full" value={lessonModuleId} onChange={(event) => setLessonModuleId(event.target.value)}>
              <option value="">Select module</option>
              {(selectedCourseDetail?.modules ?? []).map((module) => (
                <option key={module.id} value={module.id}>{module.title}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted">Lesson type</span>
            <select className="input-base w-full" value={lessonType} onChange={(event) => setLessonType(event.target.value)}>
              {lessonTypeOptions.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted">Lesson title</span>
            <input className="input-base w-full" value={lessonTitle} onChange={(event) => setLessonTitle(event.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted">Content URL</span>
            <input className="input-base w-full" value={lessonContentUrl} onChange={(event) => setLessonContentUrl(event.target.value)} placeholder="https://..." />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted">Duration (seconds)</span>
            <input type="number" min={0} className="input-base w-full" value={lessonDurationSeconds} onChange={(event) => setLessonDurationSeconds(Math.max(0, Number(event.target.value) || 0))} />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted">Sort order</span>
            <input type="number" min={1} className="input-base w-full" value={lessonSortOrder} onChange={(event) => setLessonSortOrder(Math.max(1, Number(event.target.value) || 1))} />
          </label>
        </div>
        <Button
          onClick={() =>
            createLessonMutation.mutate({
              moduleId: lessonModuleId,
              lessonType,
              title: lessonTitle.trim(),
              contentUrl: lessonContentUrl.trim() || undefined,
              durationSeconds: lessonDurationSeconds,
              sortOrder: lessonSortOrder,
            })
          }
          disabled={!canBuild || !lessonModuleId || !lessonTitle.trim() || createLessonMutation.isPending}
        >
          {createLessonMutation.isPending ? 'Saving lesson...' : 'Save lesson'}
        </Button>

        {selectedCourseDetail?.modules.length ? (
          <div className="space-y-4 border-t border-border pt-4">
            <h3 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted">Inline module and lesson editor</h3>
            {selectedCourseDetail.modules.map((module) => {
              const moduleDraft = moduleEditorDrafts[module.id] ?? {
                title: module.title,
                sortOrder: module.sortOrder,
              };

              return (
                <div key={module.id} className="space-y-3 rounded-xl border border-border/70 p-3">
                  <div className="grid gap-3 md:grid-cols-3">
                    <label className="space-y-1 md:col-span-2">
                      <span className="text-xs text-muted">Module title</span>
                      <input
                        className="input-base w-full"
                        value={moduleDraft.title}
                        onChange={(event) =>
                          setModuleEditorDrafts((previous) => ({
                            ...previous,
                            [module.id]: {
                              ...moduleDraft,
                              title: event.target.value,
                            },
                          }))
                        }
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs text-muted">Sort order</span>
                      <input
                        type="number"
                        min={1}
                        className="input-base w-full"
                        value={moduleDraft.sortOrder}
                        onChange={(event) =>
                          setModuleEditorDrafts((previous) => ({
                            ...previous,
                            [module.id]: {
                              ...moduleDraft,
                              sortOrder: Math.max(1, Number(event.target.value) || 1),
                            },
                          }))
                        }
                      />
                    </label>
                  </div>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      updateModuleMutation.mutate({
                        id: module.id,
                        courseId: selectedCourseId,
                        title: moduleDraft.title.trim(),
                        sortOrder: moduleDraft.sortOrder,
                        metadata: module.metadata,
                      })
                    }
                    disabled={!selectedCourseId || !moduleDraft.title.trim() || updateModuleMutation.isPending}
                  >
                    {updateModuleMutation.isPending ? 'Saving module update...' : 'Update module'}
                  </Button>

                  {module.lessons.length ? (
                    <div className="space-y-3 rounded-xl border border-border/60 bg-surface/40 p-3">
                      <p className="text-xs uppercase tracking-[0.14em] text-muted">Lessons</p>
                      {module.lessons.map((lesson) => {
                        const lessonDraft = lessonEditorDrafts[lesson.id] ?? {
                          lessonType: lesson.lessonType,
                          title: lesson.title,
                          contentUrl: lesson.contentUrl ?? '',
                          durationSeconds: lesson.durationSeconds,
                          sortOrder: lesson.sortOrder,
                        };

                        return (
                          <div key={lesson.id} className="space-y-2 rounded-lg border border-border/60 p-3">
                            <div className="grid gap-3 md:grid-cols-2">
                              <label className="space-y-1">
                                <span className="text-xs text-muted">Lesson type</span>
                                <select
                                  className="input-base w-full"
                                  value={lessonDraft.lessonType}
                                  onChange={(event) =>
                                    setLessonEditorDrafts((previous) => ({
                                      ...previous,
                                      [lesson.id]: {
                                        ...lessonDraft,
                                        lessonType: event.target.value,
                                      },
                                    }))
                                  }
                                >
                                  {lessonTypeOptions.map((option) => (
                                    <option key={option} value={option}>{option}</option>
                                  ))}
                                </select>
                              </label>
                              <label className="space-y-1">
                                <span className="text-xs text-muted">Sort order</span>
                                <input
                                  type="number"
                                  min={1}
                                  className="input-base w-full"
                                  value={lessonDraft.sortOrder}
                                  onChange={(event) =>
                                    setLessonEditorDrafts((previous) => ({
                                      ...previous,
                                      [lesson.id]: {
                                        ...lessonDraft,
                                        sortOrder: Math.max(1, Number(event.target.value) || 1),
                                      },
                                    }))
                                  }
                                />
                              </label>
                              <label className="space-y-1 md:col-span-2">
                                <span className="text-xs text-muted">Lesson title</span>
                                <input
                                  className="input-base w-full"
                                  value={lessonDraft.title}
                                  onChange={(event) =>
                                    setLessonEditorDrafts((previous) => ({
                                      ...previous,
                                      [lesson.id]: {
                                        ...lessonDraft,
                                        title: event.target.value,
                                      },
                                    }))
                                  }
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-xs text-muted">Content URL</span>
                                <input
                                  className="input-base w-full"
                                  value={lessonDraft.contentUrl}
                                  onChange={(event) =>
                                    setLessonEditorDrafts((previous) => ({
                                      ...previous,
                                      [lesson.id]: {
                                        ...lessonDraft,
                                        contentUrl: event.target.value,
                                      },
                                    }))
                                  }
                                />
                              </label>
                              <label className="space-y-1">
                                <span className="text-xs text-muted">Duration (seconds)</span>
                                <input
                                  type="number"
                                  min={0}
                                  className="input-base w-full"
                                  value={lessonDraft.durationSeconds}
                                  onChange={(event) =>
                                    setLessonEditorDrafts((previous) => ({
                                      ...previous,
                                      [lesson.id]: {
                                        ...lessonDraft,
                                        durationSeconds: Math.max(0, Number(event.target.value) || 0),
                                      },
                                    }))
                                  }
                                />
                              </label>
                            </div>
                            <Button
                              variant="ghost"
                              onClick={() =>
                                updateLessonMutation.mutate({
                                  id: lesson.id,
                                  moduleId: module.id,
                                  lessonType: lessonDraft.lessonType,
                                  title: lessonDraft.title.trim(),
                                  contentUrl: lessonDraft.contentUrl.trim() || undefined,
                                  durationSeconds: lessonDraft.durationSeconds,
                                  verificationConfig: lesson.verificationConfig,
                                  sortOrder: lessonDraft.sortOrder,
                                  metadata: lesson.metadata,
                                })
                              }
                              disabled={!lessonDraft.title.trim() || updateLessonMutation.isPending}
                            >
                              {updateLessonMutation.isPending ? 'Saving lesson update...' : 'Update lesson'}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </Card>

      <Card className="space-y-4 p-4">
        <h2 className="text-xl font-semibold text-foreground">Phase 3: Quiz, assignment, exam</h2>

        <div className="grid gap-3 md:grid-cols-3">
          <label className="space-y-1 md:col-span-2">
            <span className="text-xs text-muted">Quiz title</span>
            <input className="input-base w-full" value={quizTitle} onChange={(event) => setQuizTitle(event.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted">Passing score</span>
            <input type="number" min={0} max={100} className="input-base w-full" value={quizPassingScore} onChange={(event) => setQuizPassingScore(Math.max(0, Math.min(100, Number(event.target.value) || 0)))} />
          </label>
          <label className="space-y-1 md:col-span-3">
            <span className="text-xs text-muted">Lesson binding (optional)</span>
            <select className="input-base w-full" value={quizLessonId} onChange={(event) => setQuizLessonId(event.target.value)}>
              <option value="">No lesson binding</option>
              {lessons.map((lesson) => (
                <option key={lesson.id} value={lesson.id}>{lesson.label}</option>
              ))}
            </select>
          </label>
        </div>
        <Button
          onClick={() =>
            createQuizMutation.mutate({
              courseId: selectedCourseId,
              lessonId: quizLessonId || undefined,
              title: quizTitle.trim(),
              passingScore: quizPassingScore,
              status: 'draft',
            })
          }
          disabled={!canBuild || !quizTitle.trim() || createQuizMutation.isPending}
        >
          {createQuizMutation.isPending ? 'Saving quiz...' : 'Save quiz'}
        </Button>

        <div className="grid gap-3 md:grid-cols-3">
          <label className="space-y-1 md:col-span-2">
            <span className="text-xs text-muted">Assignment title</span>
            <input className="input-base w-full" value={assignmentTitle} onChange={(event) => setAssignmentTitle(event.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted">Max score</span>
            <input type="number" min={1} className="input-base w-full" value={assignmentMaxScore} onChange={(event) => setAssignmentMaxScore(Math.max(1, Number(event.target.value) || 1))} />
          </label>
          <label className="space-y-1 md:col-span-3">
            <span className="text-xs text-muted">Assignment instructions</span>
            <textarea className="input-base min-h-20 w-full" value={assignmentInstructions} onChange={(event) => setAssignmentInstructions(event.target.value)} />
          </label>
          <label className="space-y-1 md:col-span-3">
            <span className="text-xs text-muted">Lesson binding (optional)</span>
            <select className="input-base w-full" value={assignmentLessonId} onChange={(event) => setAssignmentLessonId(event.target.value)}>
              <option value="">No lesson binding</option>
              {lessons.map((lesson) => (
                <option key={lesson.id} value={lesson.id}>{lesson.label}</option>
              ))}
            </select>
          </label>
        </div>
        <Button
          onClick={() =>
            createAssignmentMutation.mutate({
              courseId: selectedCourseId,
              lessonId: assignmentLessonId || undefined,
              title: assignmentTitle.trim(),
              instructions: assignmentInstructions.trim(),
              maxScore: assignmentMaxScore,
              status: 'draft',
            })
          }
          disabled={!canBuild || !assignmentTitle.trim() || createAssignmentMutation.isPending}
        >
          {createAssignmentMutation.isPending ? 'Saving assignment...' : 'Save assignment'}
        </Button>

        <div className="grid gap-3 md:grid-cols-3">
          <label className="space-y-1 md:col-span-2">
            <span className="text-xs text-muted">Exam title</span>
            <input className="input-base w-full" value={examTitle} onChange={(event) => setExamTitle(event.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted">Passing score</span>
            <input type="number" min={0} max={100} className="input-base w-full" value={examPassingScore} onChange={(event) => setExamPassingScore(Math.max(0, Math.min(100, Number(event.target.value) || 0)))} />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted">Duration (minutes)</span>
            <input type="number" min={1} className="input-base w-full" value={examDurationMinutes} onChange={(event) => setExamDurationMinutes(Math.max(1, Number(event.target.value) || 1))} />
          </label>
          <label className="space-y-1 md:col-span-2">
            <span className="text-xs text-muted">Lesson binding (optional)</span>
            <select className="input-base w-full" value={examLessonId} onChange={(event) => setExamLessonId(event.target.value)}>
              <option value="">No lesson binding</option>
              {lessons.map((lesson) => (
                <option key={lesson.id} value={lesson.id}>{lesson.label}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1 md:col-span-3">
            <span className="text-xs text-muted">Exam instructions</span>
            <textarea className="input-base min-h-20 w-full" value={examInstructions} onChange={(event) => setExamInstructions(event.target.value)} />
          </label>
        </div>
        <Button
          onClick={() =>
            createExamMutation.mutate({
              courseId: selectedCourseId,
              lessonId: examLessonId || undefined,
              title: examTitle.trim(),
              instructions: examInstructions.trim(),
              passingScore: examPassingScore,
              durationMinutes: examDurationMinutes,
              status: 'draft',
            })
          }
          disabled={!canBuild || !examTitle.trim() || createExamMutation.isPending}
        >
          {createExamMutation.isPending ? 'Saving exam...' : 'Save exam'}
        </Button>

        {(quizzes.length || assignments.length || exams.length) ? (
          <div className="space-y-4 border-t border-border pt-4">
            <h3 className="text-sm font-semibold uppercase tracking-[0.16em] text-muted">Inline assessment editor</h3>

            {quizzes.length ? (
              <div className="space-y-3 rounded-xl border border-border/70 p-3">
                <p className="text-xs uppercase tracking-[0.14em] text-muted">Quizzes</p>
                {quizzes.map((quiz) => {
                  const quizDraft = quizEditorDrafts[quiz.id] ?? {
                    title: quiz.title,
                    passingScore: quiz.passingScore,
                    lessonId: quiz.lessonId ?? '',
                    attemptLimit: quiz.attemptLimit ?? 1,
                    status: quiz.status,
                    questionPayload: toPrettyJson(quiz.questionPayload),
                  };

                  return (
                    <div key={quiz.id} className="space-y-2 rounded-lg border border-border/60 p-3">
                      <div className="grid gap-3 md:grid-cols-3">
                        <label className="space-y-1 md:col-span-2">
                          <span className="text-xs text-muted">Quiz title</span>
                          <input
                            className="input-base w-full"
                            value={quizDraft.title}
                            onChange={(event) =>
                              setQuizEditorDrafts((previous) => ({
                                ...previous,
                                [quiz.id]: {
                                  ...quizDraft,
                                  title: event.target.value,
                                },
                              }))
                            }
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-xs text-muted">Passing score</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            className="input-base w-full"
                            value={quizDraft.passingScore}
                            onChange={(event) =>
                              setQuizEditorDrafts((previous) => ({
                                ...previous,
                                [quiz.id]: {
                                  ...quizDraft,
                                  passingScore: Math.max(0, Math.min(100, Number(event.target.value) || 0)),
                                },
                              }))
                            }
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-xs text-muted">Attempt limit</span>
                          <input
                            type="number"
                            min={1}
                            className="input-base w-full"
                            value={quizDraft.attemptLimit}
                            onChange={(event) =>
                              setQuizEditorDrafts((previous) => ({
                                ...previous,
                                [quiz.id]: {
                                  ...quizDraft,
                                  attemptLimit: Math.max(1, Number(event.target.value) || 1),
                                },
                              }))
                            }
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-xs text-muted">Status</span>
                          <select
                            className="input-base w-full"
                            value={quizDraft.status}
                            onChange={(event) =>
                              setQuizEditorDrafts((previous) => ({
                                ...previous,
                                [quiz.id]: {
                                  ...quizDraft,
                                  status: event.target.value as 'draft' | 'published' | 'archived',
                                },
                              }))
                            }
                          >
                            <option value="draft">Draft</option>
                            <option value="published">Published</option>
                            <option value="archived">Archived</option>
                          </select>
                        </label>
                        <label className="space-y-1 md:col-span-3">
                          <span className="text-xs text-muted">Lesson binding (optional)</span>
                          <select
                            className="input-base w-full"
                            value={quizDraft.lessonId}
                            onChange={(event) =>
                              setQuizEditorDrafts((previous) => ({
                                ...previous,
                                [quiz.id]: {
                                  ...quizDraft,
                                  lessonId: event.target.value,
                                },
                              }))
                            }
                          >
                            <option value="">No lesson binding</option>
                            {lessons.map((lesson) => (
                              <option key={lesson.id} value={lesson.id}>{lesson.label}</option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1 md:col-span-3">
                          <span className="text-xs text-muted">Question payload (JSON)</span>
                          <textarea
                            className="input-base min-h-24 w-full font-mono text-xs"
                            value={quizDraft.questionPayload}
                            onChange={(event) =>
                              setQuizEditorDrafts((previous) => ({
                                ...previous,
                                [quiz.id]: {
                                  ...quizDraft,
                                  questionPayload: event.target.value,
                                },
                              }))
                            }
                          />
                        </label>
                      </div>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          try {
                            updateQuizMutation.mutate({
                              id: quiz.id,
                              courseId: selectedCourseId,
                              lessonId: quizDraft.lessonId || undefined,
                              title: quizDraft.title.trim(),
                              passingScore: quizDraft.passingScore,
                              attemptLimit: quizDraft.attemptLimit,
                              questionPayload: parseJsonObject(quizDraft.questionPayload),
                              status: quizDraft.status,
                              metadata: quiz.metadata,
                            });
                          } catch (error) {
                            setStatusMessage(error instanceof Error ? error.message : 'Invalid quiz JSON payload.');
                          }
                        }}
                        disabled={!quizDraft.title.trim() || updateQuizMutation.isPending}
                      >
                        {updateQuizMutation.isPending ? 'Saving quiz update...' : 'Update quiz'}
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {assignments.length ? (
              <div className="space-y-3 rounded-xl border border-border/70 p-3">
                <p className="text-xs uppercase tracking-[0.14em] text-muted">Assignments</p>
                {assignments.map((assignment) => {
                  const assignmentDraft = assignmentEditorDrafts[assignment.id] ?? {
                    title: assignment.title,
                    instructions: assignment.instructions,
                    maxScore: assignment.maxScore,
                    lessonId: assignment.lessonId ?? '',
                    status: assignment.status,
                    rubric: toPrettyJson(assignment.rubric),
                  };

                  return (
                    <div key={assignment.id} className="space-y-2 rounded-lg border border-border/60 p-3">
                      <div className="grid gap-3 md:grid-cols-3">
                        <label className="space-y-1 md:col-span-2">
                          <span className="text-xs text-muted">Assignment title</span>
                          <input
                            className="input-base w-full"
                            value={assignmentDraft.title}
                            onChange={(event) =>
                              setAssignmentEditorDrafts((previous) => ({
                                ...previous,
                                [assignment.id]: {
                                  ...assignmentDraft,
                                  title: event.target.value,
                                },
                              }))
                            }
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-xs text-muted">Max score</span>
                          <input
                            type="number"
                            min={1}
                            className="input-base w-full"
                            value={assignmentDraft.maxScore}
                            onChange={(event) =>
                              setAssignmentEditorDrafts((previous) => ({
                                ...previous,
                                [assignment.id]: {
                                  ...assignmentDraft,
                                  maxScore: Math.max(1, Number(event.target.value) || 1),
                                },
                              }))
                            }
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-xs text-muted">Status</span>
                          <select
                            className="input-base w-full"
                            value={assignmentDraft.status}
                            onChange={(event) =>
                              setAssignmentEditorDrafts((previous) => ({
                                ...previous,
                                [assignment.id]: {
                                  ...assignmentDraft,
                                  status: event.target.value as 'draft' | 'published' | 'archived',
                                },
                              }))
                            }
                          >
                            <option value="draft">Draft</option>
                            <option value="published">Published</option>
                            <option value="archived">Archived</option>
                          </select>
                        </label>
                        <label className="space-y-1 md:col-span-2">
                          <span className="text-xs text-muted">Lesson binding (optional)</span>
                          <select
                            className="input-base w-full"
                            value={assignmentDraft.lessonId}
                            onChange={(event) =>
                              setAssignmentEditorDrafts((previous) => ({
                                ...previous,
                                [assignment.id]: {
                                  ...assignmentDraft,
                                  lessonId: event.target.value,
                                },
                              }))
                            }
                          >
                            <option value="">No lesson binding</option>
                            {lessons.map((lesson) => (
                              <option key={lesson.id} value={lesson.id}>{lesson.label}</option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1 md:col-span-3">
                          <span className="text-xs text-muted">Instructions</span>
                          <textarea
                            className="input-base min-h-20 w-full"
                            value={assignmentDraft.instructions}
                            onChange={(event) =>
                              setAssignmentEditorDrafts((previous) => ({
                                ...previous,
                                [assignment.id]: {
                                  ...assignmentDraft,
                                  instructions: event.target.value,
                                },
                              }))
                            }
                          />
                        </label>
                        <label className="space-y-1 md:col-span-3">
                          <span className="text-xs text-muted">Rubric (JSON)</span>
                          <textarea
                            className="input-base min-h-24 w-full font-mono text-xs"
                            value={assignmentDraft.rubric}
                            onChange={(event) =>
                              setAssignmentEditorDrafts((previous) => ({
                                ...previous,
                                [assignment.id]: {
                                  ...assignmentDraft,
                                  rubric: event.target.value,
                                },
                              }))
                            }
                          />
                        </label>
                      </div>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          try {
                            updateAssignmentMutation.mutate({
                              id: assignment.id,
                              courseId: selectedCourseId,
                              lessonId: assignmentDraft.lessonId || undefined,
                              title: assignmentDraft.title.trim(),
                              instructions: assignmentDraft.instructions.trim(),
                              rubric: parseJsonObject(assignmentDraft.rubric),
                              maxScore: assignmentDraft.maxScore,
                              status: assignmentDraft.status,
                              metadata: assignment.metadata,
                            });
                          } catch (error) {
                            setStatusMessage(error instanceof Error ? error.message : 'Invalid assignment rubric JSON.');
                          }
                        }}
                        disabled={!assignmentDraft.title.trim() || updateAssignmentMutation.isPending}
                      >
                        {updateAssignmentMutation.isPending ? 'Saving assignment update...' : 'Update assignment'}
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {exams.length ? (
              <div className="space-y-3 rounded-xl border border-border/70 p-3">
                <p className="text-xs uppercase tracking-[0.14em] text-muted">Exams</p>
                {exams.map((exam) => {
                  const examDraft = examEditorDrafts[exam.id] ?? {
                    title: exam.title,
                    instructions: exam.instructions,
                    passingScore: exam.passingScore,
                    durationMinutes: exam.durationMinutes ?? 1,
                    lessonId: exam.lessonId ?? '',
                    attemptLimit: exam.attemptLimit ?? 1,
                    status: exam.status,
                    questionPayload: toPrettyJson(exam.questionPayload),
                  };

                  return (
                    <div key={exam.id} className="space-y-2 rounded-lg border border-border/60 p-3">
                      <div className="grid gap-3 md:grid-cols-3">
                        <label className="space-y-1 md:col-span-2">
                          <span className="text-xs text-muted">Exam title</span>
                          <input
                            className="input-base w-full"
                            value={examDraft.title}
                            onChange={(event) =>
                              setExamEditorDrafts((previous) => ({
                                ...previous,
                                [exam.id]: {
                                  ...examDraft,
                                  title: event.target.value,
                                },
                              }))
                            }
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-xs text-muted">Passing score</span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            className="input-base w-full"
                            value={examDraft.passingScore}
                            onChange={(event) =>
                              setExamEditorDrafts((previous) => ({
                                ...previous,
                                [exam.id]: {
                                  ...examDraft,
                                  passingScore: Math.max(0, Math.min(100, Number(event.target.value) || 0)),
                                },
                              }))
                            }
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-xs text-muted">Duration (minutes)</span>
                          <input
                            type="number"
                            min={1}
                            className="input-base w-full"
                            value={examDraft.durationMinutes}
                            onChange={(event) =>
                              setExamEditorDrafts((previous) => ({
                                ...previous,
                                [exam.id]: {
                                  ...examDraft,
                                  durationMinutes: Math.max(1, Number(event.target.value) || 1),
                                },
                              }))
                            }
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-xs text-muted">Attempt limit</span>
                          <input
                            type="number"
                            min={1}
                            className="input-base w-full"
                            value={examDraft.attemptLimit}
                            onChange={(event) =>
                              setExamEditorDrafts((previous) => ({
                                ...previous,
                                [exam.id]: {
                                  ...examDraft,
                                  attemptLimit: Math.max(1, Number(event.target.value) || 1),
                                },
                              }))
                            }
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-xs text-muted">Status</span>
                          <select
                            className="input-base w-full"
                            value={examDraft.status}
                            onChange={(event) =>
                              setExamEditorDrafts((previous) => ({
                                ...previous,
                                [exam.id]: {
                                  ...examDraft,
                                  status: event.target.value as 'draft' | 'published' | 'archived',
                                },
                              }))
                            }
                          >
                            <option value="draft">Draft</option>
                            <option value="published">Published</option>
                            <option value="archived">Archived</option>
                          </select>
                        </label>
                        <label className="space-y-1 md:col-span-3">
                          <span className="text-xs text-muted">Lesson binding (optional)</span>
                          <select
                            className="input-base w-full"
                            value={examDraft.lessonId}
                            onChange={(event) =>
                              setExamEditorDrafts((previous) => ({
                                ...previous,
                                [exam.id]: {
                                  ...examDraft,
                                  lessonId: event.target.value,
                                },
                              }))
                            }
                          >
                            <option value="">No lesson binding</option>
                            {lessons.map((lesson) => (
                              <option key={lesson.id} value={lesson.id}>{lesson.label}</option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1 md:col-span-3">
                          <span className="text-xs text-muted">Instructions</span>
                          <textarea
                            className="input-base min-h-20 w-full"
                            value={examDraft.instructions}
                            onChange={(event) =>
                              setExamEditorDrafts((previous) => ({
                                ...previous,
                                [exam.id]: {
                                  ...examDraft,
                                  instructions: event.target.value,
                                },
                              }))
                            }
                          />
                        </label>
                        <label className="space-y-1 md:col-span-3">
                          <span className="text-xs text-muted">Question payload (JSON)</span>
                          <textarea
                            className="input-base min-h-24 w-full font-mono text-xs"
                            value={examDraft.questionPayload}
                            onChange={(event) =>
                              setExamEditorDrafts((previous) => ({
                                ...previous,
                                [exam.id]: {
                                  ...examDraft,
                                  questionPayload: event.target.value,
                                },
                              }))
                            }
                          />
                        </label>
                      </div>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          try {
                            updateExamMutation.mutate({
                              id: exam.id,
                              courseId: selectedCourseId,
                              lessonId: examDraft.lessonId || undefined,
                              title: examDraft.title.trim(),
                              instructions: examDraft.instructions.trim(),
                              passingScore: examDraft.passingScore,
                              attemptLimit: examDraft.attemptLimit,
                              durationMinutes: examDraft.durationMinutes,
                              questionPayload: parseJsonObject(examDraft.questionPayload),
                              status: examDraft.status,
                              metadata: exam.metadata,
                            });
                          } catch (error) {
                            setStatusMessage(error instanceof Error ? error.message : 'Invalid exam JSON payload.');
                          }
                        }}
                        disabled={!examDraft.title.trim() || updateExamMutation.isPending}
                      >
                        {updateExamMutation.isPending ? 'Saving exam update...' : 'Update exam'}
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </Card>

      <Card className="space-y-4 p-4">
        <h2 className="text-xl font-semibold text-foreground">Phase 4: Certificate and reward campaign</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1">
            <span className="text-xs text-muted">User ID</span>
            <input className="input-base w-full" value={certificateUserId} onChange={(event) => setCertificateUserId(event.target.value)} placeholder="UUID" />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-muted">Enrollment ID</span>
            <input className="input-base w-full" value={certificateEnrollmentId} onChange={(event) => setCertificateEnrollmentId(event.target.value)} placeholder="UUID" />
          </label>
          <label className="space-y-1 md:col-span-2">
            <span className="text-xs text-muted">Certificate artifact URL (optional)</span>
            <input className="input-base w-full" value={certificateArtifactUrl} onChange={(event) => setCertificateArtifactUrl(event.target.value)} placeholder="https://..." />
          </label>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() =>
              issueCertificateMutation.mutate({
                userId: certificateUserId.trim(),
                enrollmentId: certificateEnrollmentId.trim(),
                courseId: selectedCourseId,
                artifactUrl: certificateArtifactUrl.trim() || undefined,
              })
            }
            disabled={!canBuild || !certificateUserId.trim() || !certificateEnrollmentId.trim() || issueCertificateMutation.isPending}
          >
            {issueCertificateMutation.isPending ? 'Issuing...' : 'Issue certificate'}
          </Button>

          <Link
            to={selectedCourseDetail ? `/admin/campaigns/new?type=classroom_learning&courseId=${selectedCourseDetail.id}` : '/admin/campaigns/new?type=classroom_learning'}
            className="inline-flex items-center rounded-full border border-border px-4 py-2 text-sm text-foreground transition hover:border-accent/40 hover:text-accent"
          >
            Launch reward campaign
          </Link>
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <h2 className="text-lg font-semibold text-foreground">Builder snapshots</h2>
        <p className="text-xs text-muted">Course: {(selectedCourseDetail?.modules.length ?? 0)} modules, {lessons.length} lessons</p>
        <p className="text-xs text-muted">Assessments: {quizzes.length} quizzes, {assignments.length} assignments, {exams.length} exams</p>
      </Card>
    </div>
  );
}
