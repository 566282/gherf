-- 073_classroom_skill_tree_and_career_roadmaps.sql
-- Phase 19.8: skill tree paths, career roadmaps, and roadmap-to-course mappings.

CREATE TABLE IF NOT EXISTS learning_skill_paths (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  domain TEXT NOT NULL DEFAULT 'general',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS learning_skill_nodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  path_id UUID NOT NULL REFERENCES learning_skill_paths(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  level INTEGER NOT NULL DEFAULT 1 CHECK (level >= 1),
  prerequisite_node_id UUID REFERENCES learning_skill_nodes(id) ON DELETE SET NULL,
  course_id UUID REFERENCES learning_courses(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (path_id, slug)
);

CREATE TABLE IF NOT EXISTS learning_career_roadmaps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT,
  target_role TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS learning_career_roadmap_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  roadmap_id UUID NOT NULL REFERENCES learning_career_roadmaps(id) ON DELETE CASCADE,
  step_order INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  description TEXT,
  skill_node_id UUID REFERENCES learning_skill_nodes(id) ON DELETE SET NULL,
  course_id UUID REFERENCES learning_courses(id) ON DELETE SET NULL,
  estimated_weeks INTEGER NOT NULL DEFAULT 4 CHECK (estimated_weeks >= 0),
  reward_projection NUMERIC(12, 2) NOT NULL DEFAULT 0,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (roadmap_id, step_order)
);

CREATE INDEX IF NOT EXISTS idx_learning_skill_paths_status ON learning_skill_paths(status, domain);
CREATE INDEX IF NOT EXISTS idx_learning_skill_nodes_path_sort ON learning_skill_nodes(path_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_learning_skill_nodes_course ON learning_skill_nodes(course_id);
CREATE INDEX IF NOT EXISTS idx_learning_career_roadmaps_status ON learning_career_roadmaps(status, target_role);
CREATE INDEX IF NOT EXISTS idx_learning_career_roadmap_steps_roadmap ON learning_career_roadmap_steps(roadmap_id, step_order);

DROP TRIGGER IF EXISTS learning_skill_paths_updated_at ON learning_skill_paths;
CREATE TRIGGER learning_skill_paths_updated_at BEFORE UPDATE ON learning_skill_paths
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS learning_skill_nodes_updated_at ON learning_skill_nodes;
CREATE TRIGGER learning_skill_nodes_updated_at BEFORE UPDATE ON learning_skill_nodes
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS learning_career_roadmaps_updated_at ON learning_career_roadmaps;
CREATE TRIGGER learning_career_roadmaps_updated_at BEFORE UPDATE ON learning_career_roadmaps
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS learning_career_roadmap_steps_updated_at ON learning_career_roadmap_steps;
CREATE TRIGGER learning_career_roadmap_steps_updated_at BEFORE UPDATE ON learning_career_roadmap_steps
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE learning_skill_paths ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_skill_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_career_roadmaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_career_roadmap_steps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS learning_skill_paths_read_authenticated ON learning_skill_paths;
CREATE POLICY learning_skill_paths_read_authenticated ON learning_skill_paths
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS learning_skill_paths_manage_admin ON learning_skill_paths;
CREATE POLICY learning_skill_paths_manage_admin ON learning_skill_paths
  FOR ALL USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS learning_skill_nodes_read_authenticated ON learning_skill_nodes;
CREATE POLICY learning_skill_nodes_read_authenticated ON learning_skill_nodes
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS learning_skill_nodes_manage_admin ON learning_skill_nodes;
CREATE POLICY learning_skill_nodes_manage_admin ON learning_skill_nodes
  FOR ALL USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS learning_career_roadmaps_read_authenticated ON learning_career_roadmaps;
CREATE POLICY learning_career_roadmaps_read_authenticated ON learning_career_roadmaps
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS learning_career_roadmaps_manage_admin ON learning_career_roadmaps;
CREATE POLICY learning_career_roadmaps_manage_admin ON learning_career_roadmaps
  FOR ALL USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS learning_career_roadmap_steps_read_authenticated ON learning_career_roadmap_steps;
CREATE POLICY learning_career_roadmap_steps_read_authenticated ON learning_career_roadmap_steps
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS learning_career_roadmap_steps_manage_admin ON learning_career_roadmap_steps;
CREATE POLICY learning_career_roadmap_steps_manage_admin ON learning_career_roadmap_steps
  FOR ALL USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

INSERT INTO learning_skill_paths (slug, name, description, domain, status, metadata)
VALUES
  (
    'programming-foundations',
    'Programming foundations',
    'Progress from Python basics to APIs and a verified certificate.',
    'programming',
    'active',
    '{"source":"phase_19_8_seed"}'::jsonb
  ),
  (
    'data-analytics-foundations',
    'Data analytics foundations',
    'Build spreadsheet, SQL, statistics, and visualization skills.',
    'data',
    'active',
    '{"source":"phase_19_8_seed"}'::jsonb
  )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO learning_skill_nodes (path_id, slug, title, description, level, sort_order, metadata)
SELECT p.id, node.slug, node.title, node.description, node.level, node.sort_order, '{"source":"phase_19_8_seed"}'::jsonb
FROM learning_skill_paths p
CROSS JOIN (VALUES
  ('python-basics', 'Python basics', 'Variables, control flow, and basic data types.', 1, 1),
  ('functions', 'Functions', 'Reusable logic, arguments, and return values.', 2, 2),
  ('oop', 'Object-oriented programming', 'Classes, objects, inheritance, and composition.', 3, 3),
  ('apis', 'APIs', 'HTTP endpoints, JSON payloads, and integrations.', 4, 4),
  ('programming-certificate', 'Programming certificate', 'Capstone project and verified certificate.', 5, 5)
) AS node(slug, title, description, level, sort_order)
WHERE p.slug = 'programming-foundations'
ON CONFLICT (path_id, slug) DO NOTHING;

INSERT INTO learning_skill_nodes (path_id, slug, title, description, level, sort_order, metadata)
SELECT p.id, node.slug, node.title, node.description, node.level, node.sort_order, '{"source":"phase_19_8_seed"}'::jsonb
FROM learning_skill_paths p
CROSS JOIN (VALUES
  ('spreadsheets', 'Spreadsheets', 'Data cleaning, formulas, and tables.', 1, 1),
  ('sql-fundamentals', 'SQL fundamentals', 'Queries, joins, and aggregations.', 2, 2),
  ('statistics-basics', 'Statistics basics', 'Distributions, averages, and hypothesis tests.', 3, 3),
  ('data-visualization', 'Data visualization', 'Charts, dashboards, and storytelling.', 4, 4),
  ('analytics-portfolio', 'Analytics portfolio', 'Case-study portfolio and verification.', 5, 5)
) AS node(slug, title, description, level, sort_order)
WHERE p.slug = 'data-analytics-foundations'
ON CONFLICT (path_id, slug) DO NOTHING;

UPDATE learning_skill_nodes n
SET prerequisite_node_id = (
  SELECT prev.id
  FROM learning_skill_nodes prev
  WHERE prev.path_id = n.path_id
    AND prev.sort_order = n.sort_order - 1
  LIMIT 1
)
WHERE n.prerequisite_node_id IS NULL
  AND EXISTS (
    SELECT 1
    FROM learning_skill_nodes prev
    WHERE prev.path_id = n.path_id
      AND prev.sort_order = n.sort_order - 1
  );

INSERT INTO learning_career_roadmaps (slug, title, description, target_role, status, metadata)
VALUES
  (
    'data-analyst',
    'Data Analyst',
    'Learn to clean, query, and present data for business decisions.',
    'Data Analyst',
    'active',
    '{"source":"phase_19_8_seed"}'::jsonb
  ),
  (
    'software-engineer',
    'Software Engineer',
    'Build application fundamentals from programming basics to APIs.',
    'Software Engineer',
    'active',
    '{"source":"phase_19_8_seed"}'::jsonb
  ),
  (
    'ai-engineer',
    'AI Engineer',
    'Learn generative AI practice and AI video production workflows.',
    'AI Engineer',
    'active',
    '{"source":"phase_19_8_seed"}'::jsonb
  )
ON CONFLICT (slug) DO NOTHING;

INSERT INTO learning_career_roadmap_steps (
  roadmap_id,
  step_order,
  title,
  description,
  skill_node_id,
  course_id,
  estimated_weeks,
  reward_projection,
  metadata
)
SELECT
  r.id,
  step.step_order,
  step.title,
  step.description,
  n.id,
  CASE
    WHEN step.roadmap_slug = 'ai-engineer' AND step.step_order = 1 THEN (
      SELECT id FROM learning_courses WHERE metadata ->> 'seedKey' = 'wmcs_ai_genai_course' LIMIT 1
    )
    WHEN step.roadmap_slug = 'ai-engineer' AND step.step_order = 2 THEN (
      SELECT id FROM learning_courses WHERE metadata ->> 'seedKey' = 'wmcs_ai_video_production_course' LIMIT 1
    )
    ELSE NULL
  END AS course_id,
  step.estimated_weeks,
  step.reward_projection,
  '{"source":"phase_19_8_seed"}'::jsonb
FROM learning_career_roadmaps r
JOIN (VALUES
  ('data-analyst', 1, 'Spreadsheet data basics', 'Clean and organize a dataset.', 'data-analytics-foundations', 'spreadsheets', 2, 40),
  ('data-analyst', 2, 'SQL query practice', 'Write joins and grouped summaries.', 'data-analytics-foundations', 'sql-fundamentals', 3, 60),
  ('data-analyst', 3, 'Statistics and insight', 'Interpret metrics and test assumptions.', 'data-analytics-foundations', 'statistics-basics', 3, 80),
  ('data-analyst', 4, 'Analytics portfolio', 'Publish a dashboard case study.', 'data-analytics-foundations', 'analytics-portfolio', 4, 120),
  ('software-engineer', 1, 'Python basics', 'Write simple scripts and exercises.', 'programming-foundations', 'python-basics', 3, 50),
  ('software-engineer', 2, 'Functions and OOP', 'Structure code into reusable components.', 'programming-foundations', 'functions', 3, 70),
  ('software-engineer', 3, 'APIs and integrations', 'Connect services with HTTP APIs.', 'programming-foundations', 'apis', 4, 90),
  ('software-engineer', 4, 'Programming certificate', 'Complete the capstone and certificate.', 'programming-foundations', 'programming-certificate', 5, 150),
  ('ai-engineer', 1, 'Generative AI foundations', 'Complete the worldwide missionary generative AI course.', NULL, NULL, 4, 100),
  ('ai-engineer', 2, 'AI video production', 'Complete the AI video production course.', NULL, NULL, 5, 140),
  ('ai-engineer', 3, 'AI workflow portfolio', 'Document a verified AI workflow project.', NULL, NULL, 4, 180)
) AS step(roadmap_slug, step_order, title, description, path_slug, node_slug, estimated_weeks, reward_projection)
  ON r.slug = step.roadmap_slug
LEFT JOIN learning_skill_paths p ON p.slug = step.path_slug
LEFT JOIN learning_skill_nodes n ON n.path_id = p.id AND n.slug = step.node_slug
ON CONFLICT (roadmap_id, step_order) DO NOTHING;
