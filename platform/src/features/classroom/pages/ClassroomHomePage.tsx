import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/DesignSystem';
import { useAuth } from '@/app/providers/AuthProvider';
import { getLearningCourse, listLearningCategories, listLearningCourses, listLearningHomeFeed, listLearningProviders } from '@/services/api/classroom';

export function ClassroomHomePage(): JSX.Element {
  const { profile } = useAuth();
  const [selectedInstitutionId, setSelectedInstitutionId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState('');

  const { data: feed, isLoading: loadingFeed, error: feedError } = useQuery({
    queryKey: ['classroom-home-feed', profile?.id],
    queryFn: () => listLearningHomeFeed({ userId: profile?.id }),
  });

  const { data: providers = [] } = useQuery({
    queryKey: ['classroom-providers-public'],
    queryFn: listLearningProviders,
  });

  const { data: subjects = [] } = useQuery({
    queryKey: ['classroom-subjects-public'],
    queryFn: listLearningCategories,
  });

  const { data: scopedCourses = [] } = useQuery({
    queryKey: ['classroom-scoped-courses', selectedInstitutionId, selectedSubjectId],
    queryFn: () =>
      listLearningCourses({
        institutionId: selectedInstitutionId || undefined,
        categoryId: selectedSubjectId || undefined,
        status: 'published',
        limit: 100,
      }),
    enabled: Boolean(selectedInstitutionId || selectedSubjectId),
  });

  const { data: learningPathCourse } = useQuery({
    queryKey: ['classroom-learning-path-course', selectedCourseId],
    queryFn: () => getLearningCourse(selectedCourseId),
    enabled: Boolean(selectedCourseId),
  });

  const visibleCourses = useMemo(() => {
    if (scopedCourses.length) return scopedCourses;
    return feed?.recommended ?? [];
  }, [feed?.recommended, scopedCourses]);

  const totalPathLessons = useMemo(() => {
    return (learningPathCourse?.modules ?? []).reduce((sum, module) => sum + module.lessons.length, 0);
  }, [learningPathCourse?.modules]);

  const institutionLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const provider of providers) {
      map.set(provider.id, provider.name);
    }
    return map;
  }, [providers]);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-[0.2em] text-muted">Classroom learn-to-earn</p>
        <h1 className="text-3xl font-semibold text-foreground">Discover, learn, and unlock verified rewards</h1>
        <p className="text-sm text-muted">Progress is tracked from validated telemetry and anti-cheat checks before reward release.</p>
      </header>

      {feedError ? <ErrorState message="Unable to load the classroom feed." /> : null}

      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-muted">Recommended</p>
          <p className="mt-2 text-3xl font-semibold text-foreground">{feed?.recommended.length ?? 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-muted">Continue learning</p>
          <p className="mt-2 text-3xl font-semibold text-foreground">{feed?.continueLearning.length ?? 0}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-muted">Providers</p>
          <p className="mt-2 text-3xl font-semibold text-foreground">{providers.length}</p>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">Where do you want to learn?</h2>
        <Card className="space-y-4 p-4">
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {providers.map((provider) => {
              const active = selectedInstitutionId === provider.id;
              return (
                <button
                  key={provider.id}
                  type="button"
                  onClick={() => {
                    setSelectedInstitutionId(provider.id);
                    setSelectedCourseId('');
                  }}
                  className={`rounded-xl border p-3 text-left transition ${active ? 'border-accent bg-accent/10' : 'border-border bg-surface hover:border-accent/50'}`}
                >
                  <p className="text-sm font-semibold text-foreground">{provider.name}</p>
                  <p className="text-xs text-muted">{provider.institutionType}</p>
                </button>
              );
            })}
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <label className="space-y-1">
              <span className="text-xs uppercase tracking-[0.18em] text-muted">Institution</span>
              <select
                className="input-base w-full"
                value={selectedInstitutionId}
                onChange={(event) => {
                  setSelectedInstitutionId(event.target.value);
                  setSelectedCourseId('');
                }}
              >
                <option value="">Select institution</option>
                {providers.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs uppercase tracking-[0.18em] text-muted">Subject</span>
              <select
                className="input-base w-full"
                value={selectedSubjectId}
                onChange={(event) => {
                  setSelectedSubjectId(event.target.value);
                  setSelectedCourseId('');
                }}
              >
                <option value="">Select subject</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs uppercase tracking-[0.18em] text-muted">Course</span>
              <select
                className="input-base w-full"
                value={selectedCourseId}
                onChange={(event) => setSelectedCourseId(event.target.value)}
              >
                <option value="">Select course</option>
                {visibleCourses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="text-xs text-muted">
            Flow: Institution -&gt; Subject -&gt; Course -&gt; Learning Path
          </p>
        </Card>
      </section>

      {learningPathCourse ? (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold text-foreground">Learning path</h2>
          <Card className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-muted">
                  {institutionLabelById.get(learningPathCourse.institutionId) ?? 'Institution'}
                </p>
                <h3 className="text-lg font-semibold text-foreground">{learningPathCourse.title}</h3>
                <p className="text-xs text-muted">
                  {learningPathCourse.modules.length} modules • {totalPathLessons} lessons
                </p>
              </div>
              <div className="flex gap-2">
                <Link to={`/app/classroom/courses/${learningPathCourse.id}`}>
                  <Button>Open course</Button>
                </Link>
                <Link to="/app/classroom/my-learning" className="inline-flex items-center rounded-full border border-border px-4 py-2 text-sm text-foreground transition hover:border-accent/40 hover:text-accent">
                  View my learning
                </Link>
              </div>
            </div>

            <div className="space-y-2">
              {learningPathCourse.modules.map((module, moduleIndex) => (
                <div key={module.id} className="rounded-xl border border-border/70 bg-surface-elevated p-3">
                  <p className="text-sm font-semibold text-foreground">{moduleIndex + 1}. {module.title}</p>
                  <p className="text-xs text-muted">{module.lessons.length} lessons</p>
                  <div className="mt-2 space-y-1">
                    {module.lessons.map((lesson, lessonIndex) => (
                      <p key={lesson.id} className="text-xs text-muted">
                        {moduleIndex + 1}.{lessonIndex + 1} {lesson.title} ({lesson.lessonType})
                      </p>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">Continue learning</h2>
        {loadingFeed ? <LoadingState label="Loading your classroom feed..." /> : null}
        {feed?.continueLearning.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {feed.continueLearning.map((enrollment) => (
              <Card key={enrollment.id} className="space-y-3 p-4">
                <p className="text-sm text-muted">Enrollment {enrollment.id.slice(0, 8)}</p>
                <p className="text-lg font-semibold text-foreground">Progress {Math.round(enrollment.progressPercent)}%</p>
                <Link to={`/app/classroom/my-learning`} className="text-sm font-medium text-accent">
                  Open my learning
                </Link>
              </Card>
            ))}
          </div>
        ) : loadingFeed ? null : (
          <EmptyState title="No active enrollments yet." description="Start with a recommended course below." />
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold text-foreground">Recommended courses</h2>
        {!loadingFeed && !(feed?.recommended ?? []).length ? (
          <EmptyState title="No recommended courses." description="Pick an institution and subject above to see courses." />
        ) : null}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {(feed?.recommended ?? []).map((course) => (
            <Card key={course.id} className="space-y-2 p-4">
              <p className="text-xs uppercase tracking-[0.2em] text-muted">{course.difficulty}</p>
              <h3 className="text-lg font-semibold text-foreground">{course.title}</h3>
              <p className="text-sm text-muted line-clamp-3">{course.description}</p>
              <p className="text-xs text-muted">{course.durationMinutes} minutes</p>
              <Link to={`/app/classroom/courses/${course.id}`} className="text-sm font-medium text-accent">
                View course
              </Link>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
