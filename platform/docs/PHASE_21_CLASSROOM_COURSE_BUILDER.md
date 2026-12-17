# Phase 21: Classroom Course Builder

Date: 2026-08-10

## Objective

Ship a full admin Course Builder that can author and operate:

- Course
- Module
- Lesson
- Video/PDF/Article lesson content
- Quiz
- Assignment
- Exam
- Certificate issuance
- Reward campaign launch

## Phase Delivery

### Phase 1: Core authoring schema + API

Implemented:

- `learning_exams` and `learning_exam_attempts` schema with RLS policies and indexes.
  - File: `supabase/migrations/068_classroom_exam_domain.sql`
- Admin CRUD API methods in classroom service:
  - `upsertLearningCourse`
  - `upsertLearningModule`
  - `upsertLearningLesson`
  - `upsertLearningQuiz`
  - `upsertLearningAssignment`
  - `upsertLearningExam`
  - `listLearningQuizzesByCourse`
  - `listLearningAssignmentsByCourse`
  - `listLearningExamsByCourse`
  - `submitLearningExamAttempt`
  - File: `src/services/api/classroom.ts`

### Phase 2: Admin Course Builder UI

Implemented:

- New admin page `ClassroomCourseBuilderPage` with phased workflow sections:
  - Phase 1: Course
  - Phase 2: Module + Lesson
  - Phase 3: Quiz + Assignment + Exam
  - Phase 4: Certificate issuance + Reward campaign launch link
  - File: `src/features/admin/pages/ClassroomCourseBuilderPage.tsx`
- Route wired:
  - `/admin/classroom-course-builder`
  - File: `src/app/router/index.tsx`
- Sidebar wired:
  - `Classroom Course Builder`
  - File: `src/components/ui/AdminSidebar.tsx`

### Phase 3: Verification tests

Implemented:

- New page tests for phase rendering and save-course mutation flow:
  - File: `src/test/classroomCourseBuilderPage.test.tsx`
- Updated admin sidebar coverage for new link + current label:
  - File: `src/test/adminSidebar.test.tsx`

## End-to-End Completion Notes

The codebase now contains complete authoring and execution paths for the classroom builder domains, including dedicated exam schema and admin UI orchestration.

## Admin Course Creation Capability Confirmation

Confirmed implemented end-to-end:

- Admin route and UI:
  - `/admin/classroom-course-builder`
  - File: `src/features/admin/pages/ClassroomCourseBuilderPage.tsx`
- Builder covers:
  - Course creation and update
  - Module creation and update
  - Lesson creation and update
  - Quiz creation and update
  - Assignment creation and update
  - Exam creation and update
  - Certificate issuance
  - Reward campaign launch linking
- API write methods (admin-gated):
  - `upsertLearningCourse`
  - `upsertLearningModule`
  - `upsertLearningLesson`
  - `upsertLearningQuiz`
  - `upsertLearningAssignment`
  - `upsertLearningExam`
  - File: `src/services/api/classroom.ts`
- Database/RLS:
  - Admin write policies use `public.is_super_admin()` across classroom authoring tables.
  - Files: `supabase/migrations/056_classroom_core_catalog_and_enrollment.sql`, `supabase/migrations/058_classroom_assessment_and_certificates.sql`, `supabase/migrations/068_classroom_exam_domain.sql`

Conclusion: Admin ability to create courses is available now; no blocker exists in current code.

## Recommended Learning Experience Rollout Plan

Target instructional model:

- Default lesson duration: 10-15 minutes
- Micro lesson: 5-10 minutes
- Standard lesson: 10-20 minutes
- Deep dive: 20-30 minutes
- Workshop/practical: 30-45 minutes
- Assessment: 5-15 minutes

Course shape standard:

- Course -> Modules -> Lessons -> Activities -> Assessment -> Certificate
- Lesson unit:
  - 10-15 minute content
  - 2-5 minute interaction
  - 2-5 question knowledge check

Rewarding model standard:

- Reward milestone signals, not raw watch time alone.
- Baseline engagement formula:
  - `Engagement Score = Watch Completion + Interaction + Quiz Performance + Practical Completion`
- Default checkpoint actions:
  - Watch >=80% -> learning XP
  - Complete lesson -> classroom points
  - Pass knowledge check -> bonus points
  - Complete practical task -> larger reward
  - Complete module -> milestone reward
  - Complete course -> certificate + major reward

## Seed Delivery in Code

Implemented migration:

- `supabase/migrations/069_classroom_recommended_learning_seed.sql`

This migration seeds (idempotent upserts):

- Provider:
  - `gherf-learning-academy`
- Categories:
  - `digital-marketing`
  - `freelancing`
- Course 1:
  - `Digital Marketing Foundations`
  - Module with lessons in 8/12/14/11 minute blocks, plus quiz and practical task
  - Published quiz, assignment, and final exam
- Course 2:
  - `Freelance Client Acquisition Sprint`
  - Two modules with 11-15 minute content blocks, plus quiz and practical task
  - Published quiz, assignment, and final exam

Operational note:

- Apply migrations through the standard deployment path so the seeded courses appear in classroom catalog and admin builder selection lists.

### Additional curriculum seed (2026-08-12)

Implemented migration:

- `supabase/migrations/070_classroom_ai_genai_worldwide_missionary_seed.sql`

This migration seeds an editable flagship course for provider:

- `WORLDWIDE MISSIONARY CHAPLAINCY SCHOOL`
- slug: `worldwide-missionary-chaplaincy-school`

Seeded curriculum:

- Course: `Artificial Intelligence and Generative AI`
- 12 modules aligned to fundamentals through capstone
- Full curriculum structure stored in editable database metadata
- Published quiz, assignments, and final exam records linked to the course

Admin editing behavior update:

- `ClassroomCourseBuilderPage` now supports loading an existing selected course into the editor form.
- Admin can update provider binding, title, description, status, duration, and full metadata JSON for seeded curricula.
- This keeps seeded content dynamic and editable (not hardcoded in the UI).

### Additional curriculum seed (2026-12-15)

Implemented migration:

- `supabase/migrations/071_classroom_ai_video_production_wmcs_seed.sql`

This migration seeds an editable AI video production course for the Worldwide Missionary Chaplaincy School provider. It is linked from the AI Engineer career roadmap step seeded in `073_classroom_skill_tree_and_career_roadmaps.sql`.

## University Selector Completion

Implemented learner entry flow on classroom home:

- Prompt: `Where do you want to learn?`
- Institution list and selector (provider-backed)
- Subject selector (category-backed)
- Course selector (institution+subject filtered)
- Learning path preview (modules and lessons) for selected course

Flow shipped in code:

- `Institution -> Subject -> Course -> Learning Path`

Primary implementation:

- `src/features/classroom/pages/ClassroomHomePage.tsx`

Verification:

- `src/test/classroomUniversitySelector.test.tsx`

Operational runtime still requires:

- Applying migration `068_classroom_exam_domain.sql` to the active database.
- Enabling classroom rollout flags through admin settings as needed.
