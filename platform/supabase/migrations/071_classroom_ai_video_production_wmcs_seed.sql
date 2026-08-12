-- 071_classroom_ai_video_production_wmcs_seed.sql
-- Seed an editable AI Video Production curriculum for WORLDWIDE MISSIONARY CHAPLAINCY SCHOOL.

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
      'seedKey', 'wmcs_ai_video_production_course',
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
    jsonb_build_object('source', 'phase_21_seed', 'seedKey', 'wmcs_ai_video_production_course')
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
    '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4',
    provider_id,
    category_ai_id,
    'AI Video Production',
    'A beginner-to-professional practical production course focused on planning, scripting, generating, editing, and publishing professional AI-assisted video content.',
    'beginner_intermediate',
    'en',
    2700,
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
      'seedKey', 'wmcs_ai_video_production_course',
      'seedVersion', '2026-08-12',
      'editable', true,
      'providerName', 'WORLDWIDE MISSIONARY CHAPLAINCY SCHOOL',
      'level', 'Beginner to Professional',
      'recommendedDurationWeeks', 8,
      'estimatedLearningHours', jsonb_build_array(40, 50),
      'delivery', 'Self-paced online learning',
      'category', 'Artificial Intelligence / Digital Media / Content Creation',
      'modules', 10,
      'lessons', 40,
      'practicalProjects', 6,
      'capstoneProjects', 1,
      'targetLearners', jsonb_build_array(
        'Beginners interested in AI video creation',
        'Content creators',
        'Social media managers',
        'Digital marketers',
        'Entrepreneurs',
        'Freelancers',
        'Educators',
        'Small business owners',
        'YouTube creators',
        'Advertising professionals',
        'Video editors who want to incorporate AI',
        'Professionals seeking AI-powered content-production skills'
      ),
      'careerApplications', jsonb_build_array(
        'AI Video Creator',
        'Content Creator',
        'Social Media Content Specialist',
        'Digital Marketing Specialist',
        'AI Content Producer',
        'Video Editor',
        'Marketing Video Producer',
        'Creative AI Specialist',
        'YouTube Content Producer',
        'Freelance Video Production Specialist'
      ),
      'prerequisitesRequired', jsonb_build_array(
        'Basic computer literacy',
        'Ability to browse the internet',
        'Ability to manage files and folders'
      ),
      'prerequisitesNotRequired', jsonb_build_array(
        'Professional video-editing experience',
        'Coding knowledge',
        'Graphic-design experience',
        'Film-school experience',
        'Previous AI experience'
      ),
      'learningOutcomes', jsonb_build_array(
        'Explain the fundamentals of AI-assisted video production.',
        'Develop professional video concepts from a creative brief.',
        'Write effective AI-assisted scripts and storyboards.',
        'Create structured prompts for AI-generated video assets.',
        'Generate and select appropriate AI visual assets.',
        'Produce AI-assisted voiceovers and audio.',
        'Combine AI-generated assets into coherent video sequences.',
        'Edit videos using professional post-production principles.',
        'Optimize videos for different platforms and audiences.',
        'Evaluate AI-generated content for quality, consistency, accuracy, and ethical concerns.',
        'Develop repeatable AI video-production workflows.',
        'Produce a complete professional AI-assisted video project.'
      ),
      'competencyFramework', jsonb_build_array(
        jsonb_build_object('competency', 'AI fundamentals', 'beginner', true, 'intermediate', false, 'professional', false),
        jsonb_build_object('competency', 'Prompt engineering', 'beginner', true, 'intermediate', true, 'professional', true),
        jsonb_build_object('competency', 'Storytelling', 'beginner', true, 'intermediate', true, 'professional', true),
        jsonb_build_object('competency', 'Visual generation', 'beginner', true, 'intermediate', true, 'professional', true),
        jsonb_build_object('competency', 'Audio production', 'beginner', true, 'intermediate', true, 'professional', false),
        jsonb_build_object('competency', 'Video editing', 'beginner', true, 'intermediate', true, 'professional', true),
        jsonb_build_object('competency', 'Production workflow', 'beginner', false, 'intermediate', true, 'professional', true),
        jsonb_build_object('competency', 'Content optimization', 'beginner', false, 'intermediate', true, 'professional', true),
        jsonb_build_object('competency', 'Quality control', 'beginner', false, 'intermediate', true, 'professional', true),
        jsonb_build_object('competency', 'Professional production', 'beginner', false, 'intermediate', false, 'professional', true)
      ),
      'capstoneRubric', jsonb_build_array(
        jsonb_build_object('category', 'Creative concept', 'weightPercent', 10),
        jsonb_build_object('category', 'Storytelling', 'weightPercent', 15),
        jsonb_build_object('category', 'Script quality', 'weightPercent', 10),
        jsonb_build_object('category', 'AI prompting', 'weightPercent', 10),
        jsonb_build_object('category', 'Visual quality', 'weightPercent', 15),
        jsonb_build_object('category', 'Audio quality', 'weightPercent', 10),
        jsonb_build_object('category', 'Editing', 'weightPercent', 15),
        jsonb_build_object('category', 'Platform optimization', 'weightPercent', 5),
        jsonb_build_object('category', 'Professional presentation', 'weightPercent', 5),
        jsonb_build_object('category', 'Ethics and compliance', 'weightPercent', 5)
      ),
      'grading', jsonb_build_array(
        jsonb_build_object('component', 'Lesson knowledge checks', 'weightPercent', 10),
        jsonb_build_object('component', 'Module assessments', 'weightPercent', 15),
        jsonb_build_object('component', 'Practical assignments', 'weightPercent', 20),
        jsonb_build_object('component', 'Production projects', 'weightPercent', 25),
        jsonb_build_object('component', 'Final examination', 'weightPercent', 10),
        jsonb_build_object('component', 'Capstone', 'weightPercent', 20)
      ),
      'masterySystem', jsonb_build_array(
        jsonb_build_object('status', 'Not Started', 'definition', 'Learner has not opened the lesson.'),
        jsonb_build_object('status', 'In Progress', 'definition', 'Learner has accessed learning material.'),
        jsonb_build_object('status', 'Completed', 'definition', 'Learner has completed required learning activities.'),
        jsonb_build_object('status', 'Competent', 'definition', 'Learner achieves the required assessment threshold.'),
        jsonb_build_object('status', 'Mastered', 'definition', 'Learner demonstrates advanced practical competency through projects or capstone.')
      ),
      'skillsAwarded', jsonb_build_array(
        'AI Video Fundamentals',
        'Creative Brief Development',
        'Video Storytelling',
        'AI Scriptwriting',
        'Prompt Engineering',
        'AI Image Generation',
        'AI Video Generation',
        'Character Consistency',
        'AI Voice Production',
        'Audio Editing',
        'Video Editing',
        'Cinematography Fundamentals',
        'Storyboarding',
        'Video Marketing',
        'Social Video Optimization',
        'AI Content Strategy',
        'AI Quality Control',
        'Responsible AI',
        'Professional Video Production'
      ),
      'rewardIntegration', jsonb_build_array(
        jsonb_build_object('activity', 'Complete lesson', 'rewardType', 'XP'),
        jsonb_build_object('activity', 'Pass knowledge check', 'rewardType', 'XP'),
        jsonb_build_object('activity', 'Complete practical exercise', 'rewardType', 'XP + skill progress'),
        jsonb_build_object('activity', 'Submit project', 'rewardType', 'XP'),
        jsonb_build_object('activity', 'Pass project', 'rewardType', 'Skill achievement'),
        jsonb_build_object('activity', 'Complete module', 'rewardType', 'Milestone reward'),
        jsonb_build_object('activity', 'Pass final assessment', 'rewardType', 'Certificate eligibility'),
        jsonb_build_object('activity', 'Pass capstone', 'rewardType', 'Professional competency'),
        jsonb_build_object('activity', 'Complete entire course', 'rewardType', 'Certificate + completion reward')
      ),
      'completionRequirements', jsonb_build_object(
        'certificate', jsonb_build_object(
          'lessonCompletionPercent', 90,
          'allRequiredProjectsSubmitted', true,
          'minimumCourseGradePercent', 70,
          'minimumFinalAssessmentPercent', 70,
          'capstoneCompleted', true,
          'minimumCapstoneScorePercent', 70,
          'noMandatoryModuleIncomplete', true
        ),
        'competencyCertificate', jsonb_build_object(
          'minimumOverallGradePercent', 80,
          'minimumCapstonePercent', 80,
          'practicalSkillsDemonstrationRequired', true
        )
      ),
      'certificate', jsonb_build_object(
        'primary', 'Certificate of Completion',
        'competency', 'AI Video Production Competency Certificate upon passing competency requirements'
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
    ('a111d1aa-2e1d-4fcb-a342-d5f05ad11101', '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4', 'Module 1 - Introduction to AI Video Production', 1, jsonb_build_object('estimatedHours', 3, 'moduleOutcome', jsonb_build_array('Explain AI-assisted video production', 'Identify major production stages', 'Distinguish traditional and AI-assisted workflows', 'Identify appropriate AI tools by production task'), 'activity', 'AI Video Production Workflow Mapping', 'assessment', '10-question foundational quiz')),
    ('b222e2bb-3f2e-48dc-b453-e6f16be22202', '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4', 'Module 2 - Creative Development and Video Concepts', 2, jsonb_build_object('estimatedHours', 4, 'practicalAssignment', 'Create a Professional Video Brief for a 60-90 second video')),
    ('c333f3cc-4a3f-49ed-c564-f7f27cf33303', '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4', 'Module 3 - AI Scriptwriting and Storytelling', 3, jsonb_build_object('estimatedHours', 5, 'practicalAssignment', 'Create a 90-second AI-assisted script with hook, scenes, narration, visual and sound directions, and CTA')),
    ('d444a4dd-5b40-4afe-d675-a8f38da44404', '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4', 'Module 4 - AI Prompt Engineering for Video', 4, jsonb_build_object('estimatedHours', 5, 'practicalAssignment', 'Create 10 production-ready AI video prompts')),
    ('e555b5ee-6c51-4b0f-e786-b9f49eb55505', '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4', 'Module 5 - AI Visual Production', 5, jsonb_build_object('estimatedHours', 6, 'project', 'Project 1 - AI Visual Story')),
    ('f666c6ff-7d62-4c10-f897-c0f50fc66606', '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4', 'Module 6 - AI Voice, Music and Sound Design', 6, jsonb_build_object('estimatedHours', 4, 'project', 'Project 2 - AI Audio Package')),
    ('0777d700-8e73-4d21-90a8-d1f610d77707', '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4', 'Module 7 - AI Video Editing and Post-Production', 7, jsonb_build_object('estimatedHours', 6, 'project', 'Project 3 - Complete 60-Second Edited Video')),
    ('1888e811-9f84-4e32-a1b9-e2f721e88808', '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4', 'Module 8 - Professional AI Video Production', 8, jsonb_build_object('estimatedHours', 5, 'focus', 'Repeatable production workflow design')),
    ('2999f922-a095-4f43-b2ca-f30832f99909', '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4', 'Module 9 - Platform Optimization and Content Strategy', 9, jsonb_build_object('estimatedHours', 4, 'project', 'Project 4 - Multi-Platform Video Versions')),
    ('3aa0a033-b1a6-4054-c3db-0419430aa010', '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4', 'Module 10 - Ethics, Copyright and Professional Standards', 10, jsonb_build_object('estimatedHours', 3, 'assessment', 'Scenario-based ethics assessment'))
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
      '4bb1b144-1101-4ec1-9df1-58f43bf11111',
      'a111d1aa-2e1d-4fcb-a342-d5f05ad11101',
      'article',
      'Module 1 Overview and Activities',
      NULL,
      10800,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '1. What Is AI Video Production?',
          '2. The Modern AI Video Production Workflow',
          '3. Video Production Fundamentals',
          '4. AI Video Tools and Production Ecosystems'
        ),
        'activity', 'Idea to publish workflow map: Idea -> Script -> Storyboard -> Assets -> Voice -> Edit -> Enhancement -> Export',
        'assessment', '10-question foundational quiz'
      )
    ),
    (
      '5cc2c255-2202-4fd2-aef2-69a54ca22222',
      'b222e2bb-3f2e-48dc-b453-e6f16be22202',
      'article',
      'Module 2 Overview and Practical Brief',
      NULL,
      14400,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '5. Finding Video Ideas',
          '6. Understanding the Target Audience',
          '7. Creating a Creative Brief',
          '8. Developing Video Concepts'
        ),
        'learnerPractice', jsonb_build_array('Target audience', 'Video objective', 'Core message', 'Tone', 'Platform', 'Call-to-action', 'Video concept'),
        'practicalAssignment', 'Create a complete creative brief for a 60-90 second video.'
      )
    ),
    (
      '6dd3d366-3303-40e3-b0f3-70a65da33333',
      'c333f3cc-4a3f-49ed-c564-f7f27cf33303',
      'article',
      'Module 3 Overview and Script Assignment',
      NULL,
      18000,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '9. Fundamentals of Video Storytelling',
          '10. Writing Hooks',
          '11. AI-Assisted Scriptwriting',
          '12. Scene Development',
          '13. Storyboarding'
        ),
        'keyConcepts', jsonb_build_array('Hook', 'Problem', 'Development', 'Conflict', 'Resolution', 'CTA', 'Narrative pacing', 'Scene transitions', 'Visual storytelling'),
        'practicalAssignment', 'Create a 90-second AI-assisted script with opening hook, scene descriptions, narration, dialogue where appropriate, visual directions, sound directions, and CTA.'
      )
    ),
    (
      '7ee4e477-4404-41f4-c1a4-81a76ea44444',
      'd444a4dd-5b40-4afe-d675-a8f38da44404',
      'article',
      'Module 4 Overview and Prompt Lab',
      NULL,
      18000,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '14. Fundamentals of AI Prompting',
          '15. Text-to-Image Prompts',
          '16. Text-to-Video Prompts',
          '17. Character and Style Consistency',
          '18. Camera and Cinematography Prompts'
        ),
        'promptFramework', 'Subject + Action + Environment + Camera + Lighting + Style + Composition + Motion + Duration + Constraints',
        'practicalAssignment', 'Create 10 production-ready AI video prompts.'
      )
    ),
    (
      '8ff5f588-5505-42a5-d2a5-92a87fa55555',
      'e555b5ee-6c51-4b0f-e786-b9f49eb55505',
      'article',
      'Module 5 Overview and Project 1',
      NULL,
      21600,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '19. Generating AI Images for Video',
          '20. Generating AI Video Clips',
          '21. Character Consistency',
          '22. Environment and Scene Consistency',
          '23. Camera Movement',
          '24. Visual Quality Control'
        ),
        'practicalExercises', jsonb_build_array('Establishing shot', 'Character shot', 'Product shot', 'Close-up', 'Action sequence', 'Transition shot'),
        'project', 'Project 1 - AI Visual Story: Create a 30-45 second sequence using multiple AI-generated visual assets.'
      )
    ),
    (
      '9006a699-6606-43a6-e3a6-a3a98aa66666',
      'f666c6ff-7d62-4c10-f897-c0f50fc66606',
      'article',
      'Module 6 Overview and Project 2',
      NULL,
      14400,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '25. AI Voice Generation',
          '26. Voice Direction and Performance',
          '27. Background Music',
          '28. Sound Effects and Audio Mixing'
        ),
        'audioQualityCriteria', jsonb_build_array('Clarity', 'Volume consistency', 'Timing', 'Emotional delivery', 'Noise', 'Music-to-voice balance'),
        'project', 'Project 2 - AI Audio Package: Produce narration, character voice, background music, sound effects, and basic audio mix.'
      )
    ),
    (
      'a117b7aa-7707-44a7-f4a7-b4a09ab77777',
      '0777d700-8e73-4d21-90a8-d1f610d77707',
      'article',
      'Module 7 Overview and Project 3',
      NULL,
      21600,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '29. Video Editing Fundamentals',
          '30. Timeline Editing',
          '31. Cutting and Pacing',
          '32. Transitions',
          '33. Text and Captions',
          '34. Color and Visual Enhancement'
        ),
        'coreSkills', jsonb_build_array('Cutting clips', 'Arranging scenes', 'Synchronizing audio', 'Adding captions', 'Adding graphics', 'Applying transitions', 'Adjusting timing', 'Correcting visual inconsistencies'),
        'project', 'Project 3 - Complete 60-Second Edited Video: combine visuals, voiceover, music, SFX, captions, and transitions.'
      )
    ),
    (
      'b228c8bb-8808-45a8-a5b8-c5a10ac88888',
      '1888e811-9f84-4e32-a1b9-e2f721e88808',
      'article',
      'Module 8 Professional Workflow Studio',
      NULL,
      18000,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '35. Building Repeatable Production Workflows',
          '36. Maintaining Visual Consistency',
          '37. AI-Assisted Quality Control',
          '38. Human Creativity vs AI Automation'
        ),
        'workflow', jsonb_build_array('Creative Brief', 'Script', 'Storyboard', 'Prompt Library', 'Asset Generation', 'Voice Production', 'Editing', 'Quality Control', 'Export', 'Publishing')
      )
    ),
    (
      'c339d9cc-9909-46a9-b6c9-d6a21ad99999',
      '2999f922-a095-4f43-b2ca-f30832f99909',
      'article',
      'Module 9 Optimization and Distribution',
      NULL,
      14400,
      jsonb_build_object('watchCompletionPercent', 80),
      1,
      jsonb_build_object(
        'lessons', jsonb_build_array(
          '39. YouTube Video Optimization',
          '40. Short-Form Video Optimization',
          '41. Social Media Video Strategy',
          '42. Thumbnails, Titles and Hooks'
        ),
        'platforms', jsonb_build_array('YouTube', 'TikTok', 'Instagram Reels', 'Facebook', 'LinkedIn', 'Advertising videos'),
        'project', 'Project 4 - Multi-Platform Video: create three platform-specific versions from one source video.'
      )
    ),
    (
      'd440e0dd-a10a-47a0-c7d0-e7a32ae00000',
      '3aa0a033-b1a6-4054-c3db-0419430aa010',
      'assignment',
      'Module 10 Ethics and Professional Standards Assessment',
      NULL,
      10800,
      jsonb_build_object('submissionRequired', true, 'minimumScorePercent', 70),
      1,
      jsonb_build_object(
        'topics', jsonb_build_array('AI-generated content disclosure', 'Copyright', 'Intellectual property', 'Voice cloning', 'Digital likeness', 'Deepfakes', 'Misleading content', 'Synthetic media', 'Brand safety', 'Misinformation', 'Responsible AI production'),
        'assessment', 'Scenario-based ethics assessment'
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
  VALUES
    (
      'e551f1ee-b21b-48a1-d8e1-f8a43af11111',
      '4bb1b144-1101-4ec1-9df1-58f43bf11111',
      '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4',
      'AI Video Production Foundations Quiz',
      70,
      3,
      jsonb_build_object('questionCount', 10, 'format', 'mixed'),
      'published',
      jsonb_build_object('seeded', true, 'seedKey', 'wmcs_ai_video_production_course')
    ),
    (
      'f66202ff-c32c-49a2-e9f2-a9a54ba22222',
      'd440e0dd-a10a-47a0-c7d0-e7a32ae00000',
      '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4',
      'AI Video Ethics Scenario Quiz',
      70,
      3,
      jsonb_build_object('questionCount', 12, 'format', 'scenario_based'),
      'published',
      jsonb_build_object('seeded', true, 'seedKey', 'wmcs_ai_video_production_course')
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
      '06671300-d43d-4aa3-f0a3-b0a65ca33333',
      '8ff5f588-5505-42a5-d2a5-92a87fa55555',
      '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4',
      'Project 1 - AI Visual Story',
      'Create a 30-45 second sequence using multiple AI-generated visual assets including establishing, character, product, close-up, action, and transition shots.',
      jsonb_build_object('criteria', jsonb_build_array('visual_coherence', 'character_consistency', 'composition', 'sequence_flow'), 'passingScore', 70),
      100,
      'published',
      jsonb_build_object('seeded', true, 'seedKey', 'wmcs_ai_video_production_course', 'difficulty', 'beginner')
    ),
    (
      '17782411-e54e-4bb4-a1b4-c1a76db44444',
      '9006a699-6606-43a6-e3a6-a3a98aa66666',
      '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4',
      'Project 2 - AI Audio Package',
      'Produce narration, character voice, background music, sound effects, and a basic mix for a short video.',
      jsonb_build_object('criteria', jsonb_build_array('voice_clarity', 'mix_balance', 'timing', 'emotional_delivery'), 'passingScore', 70),
      100,
      'published',
      jsonb_build_object('seeded', true, 'seedKey', 'wmcs_ai_video_production_course', 'difficulty', 'beginner_intermediate')
    ),
    (
      '28893522-f65f-4cc5-b2c5-d2a87ec55555',
      'a117b7aa-7707-44a7-f4a7-b4a09ab77777',
      '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4',
      'Project 3 - Complete Short Video',
      'Produce a 60-second finished video combining visuals, voiceover, music, sound effects, captions, and transitions.',
      jsonb_build_object('criteria', jsonb_build_array('editing_quality', 'story_pacing', 'audio_sync', 'caption_quality'), 'passingScore', 70),
      100,
      'published',
      jsonb_build_object('seeded', true, 'seedKey', 'wmcs_ai_video_production_course', 'difficulty', 'intermediate')
    ),
    (
      '399a4633-0760-4dd6-c3d6-e3a98fd66666',
      'c339d9cc-9909-46a9-b6c9-d6a21ad99999',
      '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4',
      'Project 4 - Multi-Platform Video',
      'Take one video and create three optimized versions: YouTube, short-form, and social-media promotional.',
      jsonb_build_object('criteria', jsonb_build_array('platform_fit', 'format_optimization', 'retention_hook', 'distribution_readiness'), 'passingScore', 70),
      100,
      'published',
      jsonb_build_object('seeded', true, 'seedKey', 'wmcs_ai_video_production_course', 'difficulty', 'intermediate')
    ),
    (
      '4aab5744-1871-4ee7-d4e7-f4a09ae77777',
      'b228c8bb-8808-45a8-a5b8-c5a10ac88888',
      '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4',
      'Project 5 - Commercial Video',
      'Create a 30-60 second promotional video for a fictional brand with a clear product value proposition and CTA.',
      jsonb_build_object('criteria', jsonb_build_array('brand_alignment', 'commercial_storytelling', 'visual_quality', 'call_to_action_strength'), 'passingScore', 70),
      100,
      'published',
      jsonb_build_object('seeded', true, 'seedKey', 'wmcs_ai_video_production_course', 'difficulty', 'advanced')
    ),
    (
      '5bbc6855-2982-4ff8-e5f8-a5a10bf88888',
      'b228c8bb-8808-45a8-a5b8-c5a10ac88888',
      '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4',
      'Project 6 - Educational Video',
      'Create a 2-3 minute educational video demonstrating effective storytelling and instructional design.',
      jsonb_build_object('criteria', jsonb_build_array('instructional_clarity', 'story_structure', 'audience_fit', 'technical_execution'), 'passingScore', 70),
      100,
      'published',
      jsonb_build_object('seeded', true, 'seedKey', 'wmcs_ai_video_production_course', 'difficulty', 'advanced')
    ),
    (
      '6ccd7966-3a93-4aa9-f6a9-b6a21cf99999',
      'd440e0dd-a10a-47a0-c7d0-e7a32ae00000',
      '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4',
      'Capstone - Professional AI Video Production Project',
      'Deliver a full professional package: creative brief, target audience, concept, script, storyboard, prompt sheet, raw AI assets, narration, music and SFX mix, final video, short-form version, thumbnail, title, description, and production reflection.',
      jsonb_build_object(
        'criteria', jsonb_build_array('creative_concept', 'storytelling', 'script_quality', 'ai_prompting', 'visual_quality', 'audio_quality', 'editing', 'platform_optimization', 'professional_presentation', 'ethics_compliance'),
        'passingScore', 70,
        'competencyScore', 80,
        'masteryScore', 90
      ),
      100,
      'published',
      jsonb_build_object('seeded', true, 'seedKey', 'wmcs_ai_video_production_course', 'isCapstone', true)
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
    '7dde8a77-4ba4-4bb0-a7b0-c7a32da00000',
    NULL,
    '2d3e4f50-7f36-42aa-9b66-bf71f0f1b9c4',
    'AI Video Production Final Examination',
    'Complete a mixed-format final exam covering AI workflow design, script and prompt strategy, production quality controls, optimization, and ethics.',
    70,
    2,
    60,
    jsonb_build_object('format', 'mixed', 'recommendedQuestionCount', 40),
    'published',
    jsonb_build_object('seeded', true, 'seedKey', 'wmcs_ai_video_production_course')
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
