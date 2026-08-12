-- 070_classroom_ai_genai_worldwide_missionary_seed.sql
-- Seed an editable flagship AI curriculum for WORLDWIDE MISSIONARY CHAPLAINCY SCHOOL.

DO $$
DECLARE
  provider_id UUID;
  category_ai_id UUID;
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
    'WORLDWIDE MISSIONARY CHAPLAINCY SCHOOL',
    'worldwide-missionary-chaplaincy-school',
    NULL,
    'provider',
    'active',
    jsonb_build_object(
      'source', 'phase_21_seed',
      'seedKey', 'wmcs_ai_genai_course',
      'editable', true
    )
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
    'Artificial Intelligence',
    'artificial-intelligence',
    NULL,
    30,
    'active',
    jsonb_build_object('source', 'phase_21_seed', 'seedKey', 'wmcs_ai_genai_course')
  )
  ON CONFLICT (slug) DO UPDATE
  SET
    name = EXCLUDED.name,
    sort_order = EXCLUDED.sort_order,
    status = EXCLUDED.status,
    metadata = EXCLUDED.metadata,
    updated_at = CURRENT_TIMESTAMP
  RETURNING id INTO category_ai_id;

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
    '10f9f819-df5a-4f4e-9be2-8254e3f563a1',
    provider_id,
    category_ai_id,
    'Artificial Intelligence and Generative AI',
    'A beginner-to-intermediate professional skills course that moves learners from AI literacy to practical AI workflow design and AI solution development.',
    'beginner_intermediate',
    'en',
    3300,
    'free',
    jsonb_build_object(
      'lessonCompleteXp', 5,
      'knowledgeCheckXp', 10,
      'practicalExerciseXp', 25,
      'moduleAssessmentXp', 50,
      'projectXp', 100,
      'capstoneXp', 250,
      'courseMasteryXp', 500,
      'rawWatchTimeOnlyReward', false
    ),
    'draft',
    jsonb_build_object(
      'seedKey', 'wmcs_ai_genai_course',
      'seedVersion', '2026-08-12',
      'editable', true,
      'providerName', 'WORLDWIDE MISSIONARY CHAPLAINCY SCHOOL',
      'level', 'Beginner to Intermediate',
      'recommendedDurationWeeks', jsonb_build_array(8, 10),
      'estimatedLearningHours', jsonb_build_array(45, 60),
      'format', 'Self-paced plus practical activities',
      'targetAudience', jsonb_build_array(
        'Students',
        'Professionals',
        'Entrepreneurs',
        'Creators',
        'Marketers',
        'Business owners',
        'Career changers'
      ),
      'prerequisites', jsonb_build_array('Basic computer and internet literacy', 'No programming required'),
      'courseType', 'Professional skills course',
      'primaryOutcome', 'Learners can understand AI, use Generative AI effectively, build practical AI-assisted workflows, evaluate AI outputs, and design useful AI solutions for work and business.',
      'learnerPathways', jsonb_build_array(
        jsonb_build_object('pathway', 'AI User', 'objective', 'Use AI tools effectively.'),
        jsonb_build_object('pathway', 'AI Professional', 'objective', 'Understand AI concepts and workplace applications.'),
        jsonb_build_object('pathway', 'AI Builder', 'objective', 'Understand how AI systems and applications are constructed.'),
        jsonb_build_object('pathway', 'AI Entrepreneur', 'objective', 'Identify and develop AI-powered business opportunities.')
      ),
      'learningOutcomes', jsonb_build_array(
        'Explain fundamental concepts behind AI.',
        'Distinguish AI, ML, Deep Learning, and Generative AI.',
        'Explain how modern AI models learn from data.',
        'Describe basic architecture and capabilities of large language models.',
        'Use Generative AI systems effectively for professional tasks.',
        'Construct effective prompts using structured prompting techniques.',
        'Generate and evaluate AI-produced text, images, audio, and other content.',
        'Identify hallucinations, bias, misinformation, and other AI limitations.',
        'Design AI-assisted workflows for professional and business processes.',
        'Apply AI tools to research, productivity, marketing, education, and business operations.',
        'Design a basic AI-powered solution to a real-world problem.',
        'Evaluate AI solutions for usefulness, accuracy, safety, cost, and scalability.'
      ),
      'competencyFramework', jsonb_build_array(
        jsonb_build_object('competency', 'AI Fundamentals', 'beginner', 'Define AI concepts', 'intermediate', 'Explain AI systems', 'masteryTarget', 'Analyze AI approaches'),
        jsonb_build_object('competency', 'AI Literacy', 'beginner', 'Recognize AI applications', 'intermediate', 'Select appropriate AI tools', 'masteryTarget', 'Evaluate AI solutions'),
        jsonb_build_object('competency', 'Prompt Engineering', 'beginner', 'Basic prompts', 'intermediate', 'Structured prompts', 'masteryTarget', 'Complex AI workflows'),
        jsonb_build_object('competency', 'Generative AI', 'beginner', 'Generate content', 'intermediate', 'Control outputs', 'masteryTarget', 'Build repeatable workflows'),
        jsonb_build_object('competency', 'AI Evaluation', 'beginner', 'Identify errors', 'intermediate', 'Verify outputs', 'masteryTarget', 'Develop evaluation criteria'),
        jsonb_build_object('competency', 'AI Automation', 'beginner', 'Understand workflows', 'intermediate', 'Design workflows', 'masteryTarget', 'Create AI-assisted processes'),
        jsonb_build_object('competency', 'Responsible AI', 'beginner', 'Recognize risks', 'intermediate', 'Apply safeguards', 'masteryTarget', 'Design responsible AI usage')
      ),
      'assessmentWeights', jsonb_build_array(
        jsonb_build_object('component', 'Lesson Knowledge Checks', 'weightPercent', 10),
        jsonb_build_object('component', 'Module Assessments', 'weightPercent', 20),
        jsonb_build_object('component', 'Practical Assignments', 'weightPercent', 20),
        jsonb_build_object('component', 'Prompt Engineering Portfolio', 'weightPercent', 10),
        jsonb_build_object('component', 'AI Workflow Project', 'weightPercent', 10),
        jsonb_build_object('component', 'AI Solution Blueprint', 'weightPercent', 10),
        jsonb_build_object('component', 'Final Capstone', 'weightPercent', 20)
      ),
      'passingRequirements', jsonb_build_object(
        'overallScorePercent', 70,
        'finalAssessmentPercent', 70,
        'capstonePercent', 70,
        'practicalProjectsRequired', true,
        'noCriticalAcademicIntegrityViolations', true
      ),
      'masteryLevels', jsonb_build_array(
        jsonb_build_object('level', 1, 'title', 'AI Explorer', 'description', 'Understands basic terminology.'),
        jsonb_build_object('level', 2, 'title', 'AI User', 'description', 'Can effectively use Generative AI tools.'),
        jsonb_build_object('level', 3, 'title', 'AI Practitioner', 'description', 'Can create structured AI workflows.'),
        jsonb_build_object('level', 4, 'title', 'AI Solution Designer', 'description', 'Can design AI solutions for real-world problems.'),
        jsonb_build_object('level', 5, 'title', 'AI Specialist', 'description', 'Can independently evaluate, optimize, and implement sophisticated AI workflows.')
      ),
      'certificate', jsonb_build_object(
        'designation', 'Professional Certificate in Artificial Intelligence and Generative AI',
        'requirements', jsonb_build_array(
          'At least 70 percent overall score',
          'At least 70 percent final assessment score',
          'Capstone completed',
          'Required practical projects completed',
          'Required modules completed'
        )
      ),
      'progression', jsonb_build_array(
        'AI Fundamentals',
        'Machine Learning',
        'Deep Learning',
        'Generative AI',
        'Prompt Engineering',
        'AI Productivity',
        'Multimodal AI',
        'AI for Business',
        'AI Automation',
        'Responsible AI',
        'AI Solution Design',
        'Capstone',
        'Professional Certificate'
      )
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
    ('66c48762-385e-45db-b1c4-c955e56f0b5d', '10f9f819-df5a-4f4e-9be2-8254e3f563a1', 'Module 1 - Introduction to Artificial Intelligence', 1, jsonb_build_object('estimatedHours', 5, 'assessment', '20-question AI Fundamentals Assessment', 'passingScorePercent', 70)),
    ('2e98d5f9-9e61-4f08-b3ef-a6e04f456b2b', '10f9f819-df5a-4f4e-9be2-8254e3f563a1', 'Module 2 - Machine Learning Fundamentals', 2, jsonb_build_object('estimatedHours', 6, 'assessment', 'Scenario-based ML assessment')),
    ('ef8b956d-cbf6-4e9d-a244-e4ff4dbf2b7c', '10f9f819-df5a-4f4e-9be2-8254e3f563a1', 'Module 3 - Deep Learning and Modern AI', 3, jsonb_build_object('estimatedHours', 5, 'project', 'AI Technology Classification Project')),
    ('4cf5abec-611f-46d1-b8ab-f7549f17fcd9', '10f9f819-df5a-4f4e-9be2-8254e3f563a1', 'Module 4 - Generative AI Fundamentals', 4, jsonb_build_object('estimatedHours', 6)),
    ('a07a0eb1-b98c-4f2e-84a4-2bc8f49f1302', '10f9f819-df5a-4f4e-9be2-8254e3f563a1', 'Module 5 - Prompt Engineering', 5, jsonb_build_object('estimatedHours', 7, 'majorAssignment', 'Professional Prompt Engineering Portfolio')),
    ('7c4a32f4-64a2-4ef9-a57e-626f04f4ab27', '10f9f819-df5a-4f4e-9be2-8254e3f563a1', 'Module 6 - Generative AI for Text and Knowledge Work', 6, jsonb_build_object('estimatedHours', 6, 'project', 'AI Productivity Workflow')),
    ('995dd2bb-0cc5-4182-93d7-89e32f50e09f', '10f9f819-df5a-4f4e-9be2-8254e3f563a1', 'Module 7 - Generative AI for Images, Audio and Video', 7, jsonb_build_object('estimatedHours', 5, 'project', 'AI-generated multimedia campaign')),
    ('6f2876c5-3352-4a9d-8062-22cb7ee95be3', '10f9f819-df5a-4f4e-9be2-8254e3f563a1', 'Module 8 - AI for Business and Professional Work', 8, jsonb_build_object('estimatedHours', 6, 'exercise', 'Business process AI opportunity analysis')),
    ('1daf6c3d-bb2d-4cb6-b947-3a7f4fa48493', '10f9f819-df5a-4f4e-9be2-8254e3f563a1', 'Module 9 - AI Automation and AI Workflows', 9, jsonb_build_object('estimatedHours', 5, 'project', 'Design an automated AI workflow')),
    ('f98a44ce-ef27-4e65-9865-e2c9c14f0735', '10f9f819-df5a-4f4e-9be2-8254e3f563a1', 'Module 10 - AI Limitations, Ethics and Responsible AI', 10, jsonb_build_object('estimatedHours', 5, 'assessment', 'AI-risk scenario assessment')),
    ('8a35f632-430d-4f32-81ff-9cbe7fce02de', '10f9f819-df5a-4f4e-9be2-8254e3f563a1', 'Module 11 - Building AI Solutions', 11, jsonb_build_object('estimatedHours', 6, 'project', 'AI Solution Blueprint')),
    ('38035d61-5c7a-4d54-b1d4-f570f8668196', '10f9f819-df5a-4f4e-9be2-8254e3f563a1', 'Module 12 - Final Capstone', 12, jsonb_build_object('estimatedHours', 9, 'capstone', 'Design an AI-Powered Solution'))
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
      '3a0b56bd-c66d-4ad6-a90b-cb4f823f9ebf',
      '66c48762-385e-45db-b1c4-c955e56f0b5d',
      'article',
      'Module 1 Overview and Activities',
      NULL,
      18000,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '1.1 What Is Artificial Intelligence?',
          '1.2 Evolution of Artificial Intelligence',
          '1.3 Types of AI',
          '1.4 AI in the Real World'
        ),
        'activities', jsonb_build_array('Identify 10 AI systems encountered in daily life.', 'Create an AI timeline.', 'Identify three AI opportunities in learner profession.'),
        'assessment', '20-question AI Fundamentals Assessment (70% pass)'
      )
    ),
    (
      'feec1f63-0de5-4317-a8ef-fd38f18f4af3',
      '2e98d5f9-9e61-4f08-b3ef-a6e04f456b2b',
      'article',
      'Module 2 Overview and Activities',
      NULL,
      21600,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '2.1 What Is Machine Learning?',
          '2.2 Data and Features',
          '2.3 Supervised Learning',
          '2.4 Unsupervised Learning',
          '2.5 Reinforcement Learning',
          '2.6 Training, Validation and Testing',
          '2.7 Model Accuracy and Evaluation'
        ),
        'practicalActivity', 'Analyze a simplified dataset and identify features, target variable, training/testing split, and suitable ML approach.',
        'assessment', 'Scenario-based ML assessment'
      )
    ),
    (
      '8c260d05-4ebe-4f9f-9317-9db205f9fcb9',
      'ef8b956d-cbf6-4e9d-a244-e4ff4dbf2b7c',
      'article',
      'Module 3 Overview and Activities',
      NULL,
      18000,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '3.1 Neural Networks',
          '3.2 Neurons and Layers',
          '3.3 Training Neural Networks',
          '3.4 Deep Learning',
          '3.5 Computer Vision',
          '3.6 Natural Language Processing',
          '3.7 Speech and Multimodal AI'
        ),
        'practicalActivity', 'Classify AI applications by technology involved.',
        'project', 'AI Technology Classification Project'
      )
    ),
    (
      'afbf2f57-dd73-48cf-9fcf-64cb11ce2635',
      '4cf5abec-611f-46d1-b8ab-f7549f17fcd9',
      'article',
      'Module 4 Overview and Activities',
      NULL,
      21600,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '4.1 What Is Generative AI?',
          '4.2 Generative AI vs Traditional AI',
          '4.3 Foundation Models',
          '4.4 Large Language Models',
          '4.5 How LLMs Process Language',
          '4.6 Tokens and Context',
          '4.7 Training and Fine-Tuning',
          '4.8 Multimodal AI',
          '4.9 AI Agents and Agentic Systems'
        ),
        'practicalActivity', 'Classify tasks by traditional software, ML, Generative AI, or AI agents.'
      )
    ),
    (
      'ac34bf2f-c2d6-42bf-a95b-db4f2fd9f349',
      'a07a0eb1-b98c-4f2e-84a4-2bc8f49f1302',
      'article',
      'Module 5 Overview and Activities',
      NULL,
      25200,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '5.1 What Is Prompt Engineering?',
          '5.2 Anatomy of an Effective Prompt',
          '5.3 Role and Context',
          '5.4 Clear Instructions',
          '5.5 Constraints',
          '5.6 Examples and Few-Shot Prompting',
          '5.7 Structured Output',
          '5.8 Chain-of-Thought-Safe Task Structuring',
          '5.9 Prompt Iteration',
          '5.10 Prompt Testing and Evaluation'
        ),
        'promptFramework', 'ROLE + CONTEXT + OBJECTIVE + INPUT + CONSTRAINTS + OUTPUT FORMAT + QUALITY CRITERIA',
        'practicalTasks', jsonb_build_array('Research', 'Writing', 'Summarization', 'Data analysis', 'Marketing', 'Customer service', 'Education', 'Business planning', 'Document generation', 'Coding assistance'),
        'majorAssignment', 'Professional Prompt Engineering Portfolio: 10 reusable professional prompts.'
      )
    ),
    (
      '34bf5de9-533f-4b14-b988-6e8f08578f88',
      '7c4a32f4-64a2-4ef9-a57e-626f04f4ab27',
      'article',
      'Module 6 Overview and Activities',
      NULL,
      21600,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '6.1 AI-Assisted Writing',
          '6.2 Research and Information Extraction',
          '6.3 Summarization',
          '6.4 Translation',
          '6.5 Brainstorming',
          '6.6 Business Documents',
          '6.7 AI-Assisted Analysis',
          '6.8 AI for Productivity',
          '6.9 Building Reusable AI Workflows'
        ),
        'project', 'AI Productivity Workflow for a real recurring task.'
      )
    ),
    (
      '15440fb9-cc50-40fd-b1ad-85eaeb191f7e',
      '995dd2bb-0cc5-4182-93d7-89e32f50e09f',
      'article',
      'Module 7 Overview and Activities',
      NULL,
      18000,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '7.1 Text-to-Image Generation',
          '7.2 Image Prompting',
          '7.3 Image Editing',
          '7.4 AI Voice and Speech',
          '7.5 Music and Audio Generation',
          '7.6 AI Video Generation',
          '7.7 Multimodal Content Creation',
          '7.8 Copyright and Synthetic Media'
        ),
        'project', 'Create multimedia campaign: written concept, image, audio component, and short video concept.'
      )
    ),
    (
      '08eeb4a2-f01c-4903-89ed-4df44691f87f',
      '6f2876c5-3352-4a9d-8062-22cb7ee95be3',
      'article',
      'Module 8 Overview and Activities',
      NULL,
      21600,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '8.1 AI in Business',
          '8.2 AI for Marketing',
          '8.3 AI for Sales',
          '8.4 AI for Customer Support',
          '8.5 AI for Research',
          '8.6 AI for Human Resources',
          '8.7 AI for Operations',
          '8.8 AI for Finance',
          '8.9 AI for Education',
          '8.10 AI for Entrepreneurship'
        ),
        'practicalExercise', 'Select a process, document problems, define AI opportunity, tools, benefits, risks, and implementation plan.'
      )
    ),
    (
      'fa2fe0f9-c3f6-4f4b-9a08-cf9c87e45bc0',
      '1daf6c3d-bb2d-4cb6-b947-3a7f4fa48493',
      'article',
      'Module 9 Overview and Activities',
      NULL,
      18000,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '9.1 What Is AI Automation?',
          '9.2 AI Workflow Architecture',
          '9.3 Inputs to AI Processing to Outputs',
          '9.4 APIs and AI Services',
          '9.5 No-Code AI Automation',
          '9.6 AI plus Business Applications',
          '9.7 AI Agents',
          '9.8 Human-in-the-Loop Systems'
        ),
        'project', 'Design an automated AI workflow with human approval and record update loop.'
      )
    ),
    (
      '7d562190-89fd-4f31-bf6a-2bf9592626c8',
      'f98a44ce-ef27-4e65-9865-e2c9c14f0735',
      'article',
      'Module 10 Overview and Activities',
      NULL,
      18000,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '10.1 AI Hallucinations',
          '10.2 Bias',
          '10.3 Privacy',
          '10.4 Data Security',
          '10.5 Copyright',
          '10.6 Deepfakes and Synthetic Media',
          '10.7 Misinformation',
          '10.8 AI Safety',
          '10.9 Human Oversight',
          '10.10 Responsible AI Frameworks'
        ),
        'scenarioAssessment', 'For each AI-risk case define risk, impact, mitigation, and human-review requirement.'
      )
    ),
    (
      'c1efd591-eac5-4121-9ca1-7eb859ce0874',
      '8a35f632-430d-4f32-81ff-9cbe7fce02de',
      'article',
      'Module 11 Overview and Activities',
      NULL,
      21600,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '11.1 Identifying an AI Problem',
          '11.2 Defining Requirements',
          '11.3 Choosing an AI Approach',
          '11.4 Choosing AI Models and Tools',
          '11.5 Designing Inputs and Outputs',
          '11.6 Knowledge Bases and Retrieval',
          '11.7 AI Evaluation',
          '11.8 Human Oversight',
          '11.9 Deployment Considerations',
          '11.10 Cost and Scalability'
        ),
        'project', 'AI Solution Blueprint with problem, users, inputs, AI component, outputs, human intervention, risks, evaluation, cost, and roadmap.'
      )
    ),
    (
      'fdb9ab31-0594-4640-833a-c0061ce2646a',
      '38035d61-5c7a-4d54-b1d4-f570f8668196',
      'assignment',
      'Module 12 Final Capstone - AI-Powered Solution',
      NULL,
      32400,
      jsonb_build_object('submissionRequired', true, 'minimumScorePercent', 70),
      1,
      jsonb_build_object(
        'deliverables', jsonb_build_array(
          'Problem statement',
          'Target users',
          'Current process',
          'Proposed AI solution',
          'AI workflow',
          'Required inputs',
          'Expected outputs',
          'Prompt strategy',
          'Evaluation strategy',
          'Risk analysis',
          'Human oversight strategy',
          'Implementation roadmap',
          'Prototype or demonstration',
          'Final presentation'
        ),
        'exampleTopics', jsonb_build_array(
          'AI customer-support assistant',
          'AI marketing assistant',
          'AI research assistant',
          'AI education assistant',
          'AI procurement assistant',
          'AI HR assistant',
          'AI sales assistant',
          'AI content-generation workflow',
          'AI document-processing system',
          'AI business intelligence assistant'
        )
      )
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
    '5f32cd4b-2ccf-40b7-a9a1-727318cbf3aa',
    '3a0b56bd-c66d-4ad6-a90b-cb4f823f9ebf',
    '10f9f819-df5a-4f4e-9be2-8254e3f563a1',
    'AI Fundamentals Assessment',
    70,
    3,
    jsonb_build_object('questionCount', 20, 'format', 'mixed'),
    'published',
    jsonb_build_object('seeded', true, 'seedKey', 'wmcs_ai_genai_course')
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
  VALUES
    (
      'd0a93715-c67e-4dad-8ed1-8497aa0831e6',
      'ac34bf2f-c2d6-42bf-a95b-db4f2fd9f349',
      '10f9f819-df5a-4f4e-9be2-8254e3f563a1',
      'Professional Prompt Engineering Portfolio',
      'Create 10 reusable professional prompts and include use case, constraints, expected output format, and quality criteria for each.',
      jsonb_build_object('criteria', jsonb_build_array('clarity', 'structure', 'reusability', 'evaluation_quality'), 'passingScore', 70),
      100,
      'published',
      jsonb_build_object('seeded', true, 'seedKey', 'wmcs_ai_genai_course')
    ),
    (
      '3f8e8f09-249b-4895-8f3e-f6835b386b42',
      'c1efd591-eac5-4121-9ca1-7eb859ce0874',
      '10f9f819-df5a-4f4e-9be2-8254e3f563a1',
      'AI Solution Blueprint',
      'Design a solution blueprint including users, inputs, processing, outputs, human oversight, risks, evaluation metrics, and implementation roadmap.',
      jsonb_build_object('criteria', jsonb_build_array('problem_definition', 'design_quality', 'risk_mitigation', 'evaluation_plan'), 'passingScore', 70),
      100,
      'published',
      jsonb_build_object('seeded', true, 'seedKey', 'wmcs_ai_genai_course')
    ),
    (
      '685789cb-8556-4686-a8a1-2c9f95745f52',
      'fdb9ab31-0594-4640-833a-c0061ce2646a',
      '10f9f819-df5a-4f4e-9be2-8254e3f563a1',
      'Final Capstone Submission',
      'Submit the final capstone package with all required deliverables and present a prototype or demonstration.',
      jsonb_build_object('criteria', jsonb_build_array('completeness', 'real_world_relevance', 'feasibility', 'responsible_ai_controls'), 'passingScore', 70),
      100,
      'published',
      jsonb_build_object('seeded', true, 'seedKey', 'wmcs_ai_genai_course')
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
    '5d8c85ff-1591-4bcd-b35f-4f6eff59b29c',
    NULL,
    '10f9f819-df5a-4f4e-9be2-8254e3f563a1',
    'Artificial Intelligence and Generative AI Final Assessment',
    'Complete a mixed-format assessment covering AI fundamentals, responsible AI, workflow design, and practical solution evaluation.',
    70,
    2,
    60,
    jsonb_build_object('format', 'mixed', 'recommendedQuestionCount', 40),
    'published',
    jsonb_build_object('seeded', true, 'seedKey', 'wmcs_ai_genai_course')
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
