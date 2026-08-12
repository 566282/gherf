import { supabase } from '@/services/supabase/client';

const CAMPAIGN_MEDIA_BUCKET = 'campaign-media';
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;

export interface CampaignMediaAsset {
  path: string;
  url: string;
  name: string;
  createdAt: string | null;
  updatedAt: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
}

function sanitizeFileName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '') || 'asset';
}

function inferMimeType(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null;
  const metadata = raw as { mimetype?: unknown; mimeType?: unknown };

  if (typeof metadata.mimetype === 'string') {
    return metadata.mimetype;
  }

  if (typeof metadata.mimeType === 'string') {
    return metadata.mimeType;
  }

  return null;
}

function inferSize(raw: unknown): number | null {
  if (!raw || typeof raw !== 'object') return null;
  const metadata = raw as { size?: unknown };
  if (typeof metadata.size === 'number' && Number.isFinite(metadata.size)) {
    return metadata.size;
  }

  return null;
}

export async function listCampaignMediaAssets(userId: string): Promise<CampaignMediaAsset[]> {
  const ownerId = userId.trim();
  if (!ownerId) {
    return [];
  }

  const { data, error } = await supabase.storage.from(CAMPAIGN_MEDIA_BUCKET).list(ownerId, {
    limit: 200,
    sortBy: { column: 'created_at', order: 'desc' },
  });

  if (error) {
    throw error;
  }

  return (data ?? [])
    .filter((entry) => Boolean(entry.name) && entry.name !== '.emptyFolderPlaceholder')
    .map((entry) => {
      const assetPath = `${ownerId}/${entry.name}`;
      const { data: publicData } = supabase.storage.from(CAMPAIGN_MEDIA_BUCKET).getPublicUrl(assetPath);

      return {
        path: assetPath,
        url: publicData.publicUrl,
        name: entry.name,
        createdAt: entry.created_at ?? null,
        updatedAt: entry.updated_at ?? null,
        mimeType: inferMimeType(entry.metadata),
        sizeBytes: inferSize(entry.metadata),
      };
    })
    .filter((entry) => !entry.mimeType || entry.mimeType.startsWith('image/'));
}

export async function uploadCampaignMediaImage(userId: string, file: File): Promise<CampaignMediaAsset> {
  const ownerId = userId.trim();
  if (!ownerId) {
    throw new Error('Unable to upload image because no authenticated owner was found.');
  }

  if (!file.type.startsWith('image/')) {
    throw new Error('Only image uploads are supported for campaign assets.');
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error('Image size exceeds 10MB. Please upload a smaller file.');
  }

  const normalizedName = sanitizeFileName(file.name);
  const path = `${ownerId}/${Date.now()}-${normalizedName}`;

  const { error } = await supabase.storage.from(CAMPAIGN_MEDIA_BUCKET).upload(path, file, {
    upsert: false,
    contentType: file.type,
  });

  if (error) {
    throw error;
  }

  const { data: publicData } = supabase.storage.from(CAMPAIGN_MEDIA_BUCKET).getPublicUrl(path);

  return {
    path,
    url: publicData.publicUrl,
    name: normalizedName,
    createdAt: null,
    updatedAt: null,
    mimeType: file.type,
    sizeBytes: file.size,
  };
}
