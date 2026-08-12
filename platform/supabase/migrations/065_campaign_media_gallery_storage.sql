-- 065_campaign_media_gallery_storage.sql
-- Adds a dedicated storage bucket for campaign media assets and user-scoped policies.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
SELECT
  'campaign-media',
  'campaign-media',
  TRUE,
  10485760,
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif']
WHERE NOT EXISTS (
  SELECT 1
  FROM storage.buckets
  WHERE id = 'campaign-media'
);

DROP POLICY IF EXISTS campaign_media_objects_select_scoped ON storage.objects;
CREATE POLICY campaign_media_objects_select_scoped ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'campaign-media'
    AND (
      owner = auth.uid()
      OR EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role IN ('super_admin', 'campaign_manager', 'moderator')
      )
    )
  );

DROP POLICY IF EXISTS campaign_media_objects_insert_owner ON storage.objects;
CREATE POLICY campaign_media_objects_insert_owner ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'campaign-media'
    AND owner = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('super_admin', 'campaign_manager', 'moderator', 'advertiser')
    )
  );

DROP POLICY IF EXISTS campaign_media_objects_update_scoped ON storage.objects;
CREATE POLICY campaign_media_objects_update_scoped ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'campaign-media'
    AND (
      owner = auth.uid()
      OR EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role IN ('super_admin', 'campaign_manager', 'moderator')
      )
    )
  )
  WITH CHECK (
    bucket_id = 'campaign-media'
    AND (
      owner = auth.uid()
      OR EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role IN ('super_admin', 'campaign_manager', 'moderator')
      )
    )
  );

DROP POLICY IF EXISTS campaign_media_objects_delete_scoped ON storage.objects;
CREATE POLICY campaign_media_objects_delete_scoped ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'campaign-media'
    AND (
      owner = auth.uid()
      OR EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role IN ('super_admin', 'campaign_manager', 'moderator')
      )
    )
  );
