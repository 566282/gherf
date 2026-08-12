-- 068_classroom_exam_domain.sql
-- Phase 19.2: dedicated exam domain for classroom final assessments.

CREATE TABLE IF NOT EXISTS learning_exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id UUID REFERENCES learning_lessons(id) ON DELETE CASCADE,
  course_id UUID REFERENCES learning_courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  instructions TEXT,
  passing_score NUMERIC(5, 2) NOT NULL DEFAULT 70,
  attempt_limit INTEGER,
  duration_minutes INTEGER,
  question_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS learning_exam_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES learning_exams(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  enrollment_id UUID REFERENCES learning_enrollments(id) ON DELETE SET NULL,
  score NUMERIC(5, 2) NOT NULL DEFAULT 0,
  passed BOOLEAN NOT NULL DEFAULT FALSE,
  answers_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_learning_exams_course_status ON learning_exams(course_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_learning_exam_attempts_user_exam ON learning_exam_attempts(user_id, exam_id, submitted_at DESC);

DROP TRIGGER IF EXISTS learning_exams_updated_at ON learning_exams;
CREATE TRIGGER learning_exams_updated_at BEFORE UPDATE ON learning_exams
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE learning_exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_exam_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS learning_exams_read_authenticated ON learning_exams;
CREATE POLICY learning_exams_read_authenticated ON learning_exams
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS learning_exams_manage_admin ON learning_exams;
CREATE POLICY learning_exams_manage_admin ON learning_exams
  FOR ALL USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS learning_exam_attempts_user_or_admin_read ON learning_exam_attempts;
CREATE POLICY learning_exam_attempts_user_or_admin_read ON learning_exam_attempts
  FOR SELECT USING (public.is_super_admin() OR user_id = auth.uid());

DROP POLICY IF EXISTS learning_exam_attempts_user_or_admin_insert ON learning_exam_attempts;
CREATE POLICY learning_exam_attempts_user_or_admin_insert ON learning_exam_attempts
  FOR INSERT WITH CHECK (public.is_super_admin() OR user_id = auth.uid());
