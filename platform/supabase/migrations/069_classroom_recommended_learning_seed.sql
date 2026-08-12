-- 069_classroom_recommended_learning_seed.sql
-- Seed two classroom courses that follow a modular, reward-friendly learning experience.

DO $$
DECLARE
  provider_id UUID;
  category_marketing_id UUID;
  category_freelance_id UUID;
BEGIN
  INSERT INTO learning_institutions (
    name,
    slug,
    logo_url,
    institution_type,
    status,
    provider_config
  )
  VALUES (
    'Gherf Learning Academy',
    'gherf-learning-academy',
    NULL,
    'provider',
    'active',
    jsonb_build_object('source', 'phase_21_seed', 'focus', 'learn_to_earn')
  )
  ON CONFLICT (slug) DO UPDATE
  SET
    name = EXCLUDED.name,
    institution_type = EXCLUDED.institution_type,
    status = EXCLUDED.status,
    provider_config = EXCLUDED.provider_config,
    updated_at = CURRENT_TIMESTAMP
  RETURNING id INTO provider_id;

  INSERT INTO learning_categories (name, slug, parent_id, sort_order, status, metadata)
  VALUES (
    'Digital Marketing',
    'digital-marketing',
    NULL,
    10,
    'active',
    jsonb_build_object('source', 'phase_21_seed')
  )
  ON CONFLICT (slug) DO UPDATE
  SET
    name = EXCLUDED.name,
    sort_order = EXCLUDED.sort_order,
    status = EXCLUDED.status,
    metadata = EXCLUDED.metadata,
    updated_at = CURRENT_TIMESTAMP
  RETURNING id INTO category_marketing_id;

  INSERT INTO learning_categories (name, slug, parent_id, sort_order, status, metadata)
  VALUES (
    'Freelancing',
    'freelancing',
    NULL,
    20,
    'active',
    jsonb_build_object('source', 'phase_21_seed')
  )
  ON CONFLICT (slug) DO UPDATE
  SET
    name = EXCLUDED.name,
    sort_order = EXCLUDED.sort_order,
    status = EXCLUDED.status,
    metadata = EXCLUDED.metadata,
    updated_at = CURRENT_TIMESTAMP
  RETURNING id INTO category_freelance_id;

  -- Course 1: Digital Marketing Foundations.
  INSERT INTO learning_courses (
    id,
    institution_id,
    category_id,
    title,
    description,
    difficulty,
    language,
    duration_minutes,
    pricing_type,
    reward_plan,
    status,
    metadata
  )
  VALUES (
    '6f3a64d0-5d31-4e97-9d36-2cbf5efde301',
    provider_id,
    category_marketing_id,
    'Digital Marketing Foundations',
    'A modular beginner path with short lessons, interaction prompts, and assessment checkpoints.',
    'beginner',
    'en',
    65,
    'free',
    jsonb_build_object(
      'xpWatchThresholdPercent', 80,
      'completionReward', 120,
      'knowledgeCheckBonus', 35,
      'practicalTaskReward', 90,
      'moduleMilestoneReward', 150,
      'courseCompletionReward', 300,
      'rawWatchTimeOnlyReward', false
    ),
    'published',
    jsonb_build_object(
      'defaultLessonMinutesRange', jsonb_build_array(10, 15),
      'activityPattern', 'video_interaction_quiz',
      'seedVersion', '2026-08-11'
    )
  )
  ON CONFLICT (id) DO UPDATE
  SET
    institution_id = EXCLUDED.institution_id,
    category_id = EXCLUDED.category_id,
    title = EXCLUDED.title,
    description = EXCLUDED.description,
    difficulty = EXCLUDED.difficulty,
    language = EXCLUDED.language,
    duration_minutes = EXCLUDED.duration_minutes,
    pricing_type = EXCLUDED.pricing_type,
    reward_plan = EXCLUDED.reward_plan,
    status = EXCLUDED.status,
    metadata = EXCLUDED.metadata,
    updated_at = CURRENT_TIMESTAMP;

  INSERT INTO learning_course_modules (id, course_id, title, sort_order, metadata)
  VALUES (
    'f7a20f4f-04f3-46f2-a5c8-dbc8b2fd0bf5',
    '6f3a64d0-5d31-4e97-9d36-2cbf5efde301',
    'Module 1: Introduction to Digital Marketing',
    1,
    jsonb_build_object('estimatedMinutes', 65)
  )
  ON CONFLICT (id) DO UPDATE
  SET
    course_id = EXCLUDED.course_id,
    title = EXCLUDED.title,
    sort_order = EXCLUDED.sort_order,
    metadata = EXCLUDED.metadata,
    updated_at = CURRENT_TIMESTAMP;

  INSERT INTO learning_lessons (id, module_id, lesson_type, title, content_url, duration_seconds, verification_config, sort_order, metadata)
  VALUES
    (
      '164643f0-2293-4964-9620-1643f6af3076',
      'f7a20f4f-04f3-46f2-a5c8-dbc8b2fd0bf5',
      'video',
      'Lesson 1 - What is Digital Marketing?',
      NULL,
      480,
      jsonb_build_object('watchCompletionPercent', 80, 'requireInteractionEvents', 1),
      1,
      jsonb_build_object('interactionMinutes', 3, 'knowledgeCheckQuestions', 3)
    ),
    (
      '9440114e-33a3-495e-b84a-d701df18bf99',
      'f7a20f4f-04f3-46f2-a5c8-dbc8b2fd0bf5',
      'video',
      'Lesson 2 - Digital Marketing Channels',
      NULL,
      720,
      jsonb_build_object('watchCompletionPercent', 80, 'requireInteractionEvents', 1),
      2,
      jsonb_build_object('interactionMinutes', 4, 'knowledgeCheckQuestions', 4)
    ),
    (
      '8cf8ef48-f53f-4134-b8d6-5cc8bdd153d5',
      'f7a20f4f-04f3-46f2-a5c8-dbc8b2fd0bf5',
      'video',
      'Lesson 3 - Understanding Your Audience',
      NULL,
      840,
      jsonb_build_object('watchCompletionPercent', 80, 'requireInteractionEvents', 2),
      3,
      jsonb_build_object('interactionMinutes', 5, 'knowledgeCheckQuestions', 5)
    ),
    (
      'd0e3f69f-fbc6-4a92-9f1e-616ac17f7ed4',
      'f7a20f4f-04f3-46f2-a5c8-dbc8b2fd0bf5',
      'video',
      'Lesson 4 - Creating a Customer Persona',
      NULL,
      660,
      jsonb_build_object('watchCompletionPercent', 80, 'requireInteractionEvents', 2),
      4,
      jsonb_build_object('interactionMinutes', 4, 'knowledgeCheckQuestions', 5)
    ),
    (
      '5b4155f0-5f0d-4ef8-9184-6966dc34f77f',
      'f7a20f4f-04f3-46f2-a5c8-dbc8b2fd0bf5',
      'quiz',
      'Knowledge Check - Digital Marketing Basics',
      NULL,
      300,
      jsonb_build_object('minimumPassingScore', 70),
      5,
      jsonb_build_object('questionCount', 5)
    ),
    (
      '0286f6fa-4b46-406a-a5a0-1fc3d1f04ad7',
      'f7a20f4f-04f3-46f2-a5c8-dbc8b2fd0bf5',
      'assignment',
      'Practical Task - Build a Persona and Channel Plan',
      NULL,
      900,
      jsonb_build_object('submissionRequired', true),
      6,
      jsonb_build_object('expectedOutput', 'persona_document_and_channel_mix')
    )
  ON CONFLICT (id) DO UPDATE
  SET
    module_id = EXCLUDED.module_id,
    lesson_type = EXCLUDED.lesson_type,
    title = EXCLUDED.title,
    content_url = EXCLUDED.content_url,
    duration_seconds = EXCLUDED.duration_seconds,
    verification_config = EXCLUDED.verification_config,
    sort_order = EXCLUDED.sort_order,
    metadata = EXCLUDED.metadata,
    updated_at = CURRENT_TIMESTAMP;

  INSERT INTO learning_quizzes (id, lesson_id, course_id, title, passing_score, attempt_limit, question_payload, status, metadata)
  VALUES (
    'a59cfeec-fc13-4947-aa73-09b9341450ce',
    '5b4155f0-5f0d-4ef8-9184-6966dc34f77f',
    '6f3a64d0-5d31-4e97-9d36-2cbf5efde301',
    'Module 1 Quiz - Digital Marketing Foundations',
    70,
    3,
    jsonb_build_object(
      'questions', jsonb_build_array(
        jsonb_build_object('id', 'q1', 'type', 'mcq', 'prompt', 'Which option is a digital marketing channel?'),
        jsonb_build_object('id', 'q2', 'type', 'mcq', 'prompt', 'What is the purpose of audience segmentation?'),
        jsonb_build_object('id', 'q3', 'type', 'mcq', 'prompt', 'What data point helps define customer personas?'),
        jsonb_build_object('id', 'q4', 'type', 'mcq', 'prompt', 'Which metric is most tied to campaign objective alignment?'),
        jsonb_build_object('id', 'q5', 'type', 'mcq', 'prompt', 'What makes a channel strategy effective?')
      )
    ),
    'published',
    jsonb_build_object('seeded', true)
  )
  ON CONFLICT (id) DO UPDATE
  SET
    lesson_id = EXCLUDED.lesson_id,
    course_id = EXCLUDED.course_id,
    title = EXCLUDED.title,
    passing_score = EXCLUDED.passing_score,
    attempt_limit = EXCLUDED.attempt_limit,
    question_payload = EXCLUDED.question_payload,
    status = EXCLUDED.status,
    metadata = EXCLUDED.metadata,
    updated_at = CURRENT_TIMESTAMP;

  INSERT INTO learning_assignments (id, lesson_id, course_id, title, instructions, rubric, max_score, status, metadata)
  VALUES (
    'f8795227-d710-4cf8-b95b-7e8356fbe5f3',
    '0286f6fa-4b46-406a-a5a0-1fc3d1f04ad7',
    '6f3a64d0-5d31-4e97-9d36-2cbf5efde301',
    'Customer Persona and Channel Mix Assignment',
    'Create one customer persona and map three marketing channels with rationale and expected KPI for each channel.',
    jsonb_build_object(
      'criteria', jsonb_build_array('persona_quality', 'channel_fit', 'kpi_alignment'),
      'passingScore', 70
    ),
    100,
    'published',
    jsonb_build_object('seeded', true)
  )
  ON CONFLICT (id) DO UPDATE
  SET
    lesson_id = EXCLUDED.lesson_id,
    course_id = EXCLUDED.course_id,
    title = EXCLUDED.title,
    instructions = EXCLUDED.instructions,
    rubric = EXCLUDED.rubric,
    max_score = EXCLUDED.max_score,
    status = EXCLUDED.status,
    metadata = EXCLUDED.metadata,
    updated_at = CURRENT_TIMESTAMP;

  INSERT INTO learning_exams (id, lesson_id, course_id, title, instructions, passing_score, attempt_limit, duration_minutes, question_payload, status, metadata)
  VALUES (
    '9492f848-b3eb-44fc-90fe-a024042ca5c2',
    NULL,
    '6f3a64d0-5d31-4e97-9d36-2cbf5efde301',
    'Digital Marketing Foundations Final Assessment',
    'Answer scenario-driven questions and submit a short strategy response.',
    75,
    2,
    20,
    jsonb_build_object('format', 'mixed', 'recommendedQuestionCount', 10),
    'published',
    jsonb_build_object('seeded', true)
  )
  ON CONFLICT (id) DO UPDATE
  SET
    lesson_id = EXCLUDED.lesson_id,
    course_id = EXCLUDED.course_id,
    title = EXCLUDED.title,
    instructions = EXCLUDED.instructions,
    passing_score = EXCLUDED.passing_score,
    attempt_limit = EXCLUDED.attempt_limit,
    duration_minutes = EXCLUDED.duration_minutes,
    question_payload = EXCLUDED.question_payload,
    status = EXCLUDED.status,
    metadata = EXCLUDED.metadata,
    updated_at = CURRENT_TIMESTAMP;

  -- Course 2: Freelance Client Acquisition Sprint.
  INSERT INTO learning_courses (
    id,
    institution_id,
    category_id,
    title,
    description,
    difficulty,
    language,
    duration_minutes,
    pricing_type,
    reward_plan,
    status,
    metadata
  )
  VALUES (
    '2d8f7339-4c93-44eb-a5fb-4846f8deca02',
    provider_id,
    category_freelance_id,
    'Freelance Client Acquisition Sprint',
    'A practical course on finding clients, qualifying leads, and closing first contracts with measurable milestones.',
    'beginner',
    'en',
    72,
    'free',
    jsonb_build_object(
      'xpWatchThresholdPercent', 80,
      'completionReward', 140,
      'knowledgeCheckBonus', 35,
      'practicalTaskReward', 100,
      'moduleMilestoneReward', 180,
      'courseCompletionReward', 320,
      'rawWatchTimeOnlyReward', false
    ),
    'published',
    jsonb_build_object(
      'defaultLessonMinutesRange', jsonb_build_array(10, 15),
      'activityPattern', 'video_interaction_quiz',
      'seedVersion', '2026-08-11'
    )
  )
  ON CONFLICT (id) DO UPDATE
  SET
    institution_id = EXCLUDED.institution_id,
    category_id = EXCLUDED.category_id,
    title = EXCLUDED.title,
    description = EXCLUDED.description,
    difficulty = EXCLUDED.difficulty,
    language = EXCLUDED.language,
    duration_minutes = EXCLUDED.duration_minutes,
    pricing_type = EXCLUDED.pricing_type,
    reward_plan = EXCLUDED.reward_plan,
    status = EXCLUDED.status,
    metadata = EXCLUDED.metadata,
    updated_at = CURRENT_TIMESTAMP;

  INSERT INTO learning_course_modules (id, course_id, title, sort_order, metadata)
  VALUES
    (
      '3cb9362c-95d8-4b40-baed-8dc560faf6e6',
      '2d8f7339-4c93-44eb-a5fb-4846f8deca02',
      'Module 1: Build a Clear Offer',
      1,
      jsonb_build_object('estimatedMinutes', 34)
    ),
    (
      '49827de3-5f66-4688-ba4a-8ff057f99153',
      '2d8f7339-4c93-44eb-a5fb-4846f8deca02',
      'Module 2: Outreach and Qualification',
      2,
      jsonb_build_object('estimatedMinutes', 38)
    )
  ON CONFLICT (id) DO UPDATE
  SET
    course_id = EXCLUDED.course_id,
    title = EXCLUDED.title,
    sort_order = EXCLUDED.sort_order,
    metadata = EXCLUDED.metadata,
    updated_at = CURRENT_TIMESTAMP;

  INSERT INTO learning_lessons (id, module_id, lesson_type, title, content_url, duration_seconds, verification_config, sort_order, metadata)
  VALUES
    (
      'f8f0a743-d961-4650-9844-af8ac4298f91',
      '3cb9362c-95d8-4b40-baed-8dc560faf6e6',
      'video',
      'Lesson 1 - Define Your Niche and Promise',
      NULL,
      720,
      jsonb_build_object('watchCompletionPercent', 80, 'requireInteractionEvents', 1),
      1,
      jsonb_build_object('interactionMinutes', 3, 'knowledgeCheckQuestions', 3)
    ),
    (
      '430ff0f6-fbd4-4919-a880-c18e527abefa',
      '3cb9362c-95d8-4b40-baed-8dc560faf6e6',
      'video',
      'Lesson 2 - Package Services and Price Anchors',
      NULL,
      900,
      jsonb_build_object('watchCompletionPercent', 80, 'requireInteractionEvents', 2),
      2,
      jsonb_build_object('interactionMinutes', 4, 'knowledgeCheckQuestions', 4)
    ),
    (
      '9f0ea7de-f353-4ece-ab46-5d9d9544db17',
      '3cb9362c-95d8-4b40-baed-8dc560faf6e6',
      'quiz',
      'Knowledge Check - Offer Clarity',
      NULL,
      360,
      jsonb_build_object('minimumPassingScore', 70),
      3,
      jsonb_build_object('questionCount', 5)
    ),
    (
      'c618af16-4182-402b-b15e-f178fa7990d2',
      '49827de3-5f66-4688-ba4a-8ff057f99153',
      'video',
      'Lesson 3 - Build a Lead List and Outreach Flow',
      NULL,
      840,
      jsonb_build_object('watchCompletionPercent', 80, 'requireInteractionEvents', 2),
      1,
      jsonb_build_object('interactionMinutes', 4, 'knowledgeCheckQuestions', 4)
    ),
    (
      '544d560e-a9fa-4745-bdcf-8f25f9f416af',
      '49827de3-5f66-4688-ba4a-8ff057f99153',
      'video',
      'Lesson 4 - Qualification Calls and Discovery Questions',
      NULL,
      660,
      jsonb_build_object('watchCompletionPercent', 80, 'requireInteractionEvents', 2),
      2,
      jsonb_build_object('interactionMinutes', 4, 'knowledgeCheckQuestions', 5)
    ),
    (
      '8e5be8b5-4ff6-4c7d-8734-2a4d43eb2984',
      '49827de3-5f66-4688-ba4a-8ff057f99153',
      'assignment',
      'Practical Task - Send 5 Outreach Messages',
      NULL,
      900,
      jsonb_build_object('submissionRequired', true),
      3,
      jsonb_build_object('expectedOutput', 'outreach_log')
    )
  ON CONFLICT (id) DO UPDATE
  SET
    module_id = EXCLUDED.module_id,
    lesson_type = EXCLUDED.lesson_type,
    title = EXCLUDED.title,
    content_url = EXCLUDED.content_url,
    duration_seconds = EXCLUDED.duration_seconds,
    verification_config = EXCLUDED.verification_config,
    sort_order = EXCLUDED.sort_order,
    metadata = EXCLUDED.metadata,
    updated_at = CURRENT_TIMESTAMP;

  INSERT INTO learning_quizzes (id, lesson_id, course_id, title, passing_score, attempt_limit, question_payload, status, metadata)
  VALUES (
    '6e1bf68d-0798-4901-b2d8-f4f7da862dba',
    '9f0ea7de-f353-4ece-ab46-5d9d9544db17',
    '2d8f7339-4c93-44eb-a5fb-4846f8deca02',
    'Module 1 Quiz - Freelance Offer Clarity',
    70,
    3,
    jsonb_build_object(
      'questions', jsonb_build_array(
        jsonb_build_object('id', 'q1', 'type', 'mcq', 'prompt', 'Which statement best defines a niche?'),
        jsonb_build_object('id', 'q2', 'type', 'mcq', 'prompt', 'What makes an offer outcome-focused?'),
        jsonb_build_object('id', 'q3', 'type', 'mcq', 'prompt', 'Why use pricing anchors?'),
        jsonb_build_object('id', 'q4', 'type', 'mcq', 'prompt', 'What detail improves outreach response rates?'),
        jsonb_build_object('id', 'q5', 'type', 'mcq', 'prompt', 'What is the goal of a discovery call?')
      )
    ),
    'published',
    jsonb_build_object('seeded', true)
  )
  ON CONFLICT (id) DO UPDATE
  SET
    lesson_id = EXCLUDED.lesson_id,
    course_id = EXCLUDED.course_id,
    title = EXCLUDED.title,
    passing_score = EXCLUDED.passing_score,
    attempt_limit = EXCLUDED.attempt_limit,
    question_payload = EXCLUDED.question_payload,
    status = EXCLUDED.status,
    metadata = EXCLUDED.metadata,
    updated_at = CURRENT_TIMESTAMP;

  INSERT INTO learning_assignments (id, lesson_id, course_id, title, instructions, rubric, max_score, status, metadata)
  VALUES (
    '6f7af45f-6264-4f09-a637-3bf27f8ce79f',
    '8e5be8b5-4ff6-4c7d-8734-2a4d43eb2984',
    '2d8f7339-4c93-44eb-a5fb-4846f8deca02',
    'Lead Outreach Execution Assignment',
    'Submit five outreach attempts, response outcomes, and one improvement you will apply to the next sequence.',
    jsonb_build_object(
      'criteria', jsonb_build_array('personalization_quality', 'offer_alignment', 'follow_up_discipline'),
      'passingScore', 70
    ),
    100,
    'published',
    jsonb_build_object('seeded', true)
  )
  ON CONFLICT (id) DO UPDATE
  SET
    lesson_id = EXCLUDED.lesson_id,
    course_id = EXCLUDED.course_id,
    title = EXCLUDED.title,
    instructions = EXCLUDED.instructions,
    rubric = EXCLUDED.rubric,
    max_score = EXCLUDED.max_score,
    status = EXCLUDED.status,
    metadata = EXCLUDED.metadata,
    updated_at = CURRENT_TIMESTAMP;

  INSERT INTO learning_exams (id, lesson_id, course_id, title, instructions, passing_score, attempt_limit, duration_minutes, question_payload, status, metadata)
  VALUES (
    '98cb4611-a932-4a85-8c52-a5f2ba896617',
    NULL,
    '2d8f7339-4c93-44eb-a5fb-4846f8deca02',
    'Freelance Client Acquisition Final Assessment',
    'Complete outreach strategy questions and a short role-play response for a discovery call.',
    75,
    2,
    20,
    jsonb_build_object('format', 'mixed', 'recommendedQuestionCount', 10),
    'published',
    jsonb_build_object('seeded', true)
  )
  ON CONFLICT (id) DO UPDATE
  SET
    lesson_id = EXCLUDED.lesson_id,
    course_id = EXCLUDED.course_id,
    title = EXCLUDED.title,
    instructions = EXCLUDED.instructions,
    passing_score = EXCLUDED.passing_score,
    attempt_limit = EXCLUDED.attempt_limit,
    duration_minutes = EXCLUDED.duration_minutes,
    question_payload = EXCLUDED.question_payload,
    status = EXCLUDED.status,
    metadata = EXCLUDED.metadata,
    updated_at = CURRENT_TIMESTAMP;
END $$;