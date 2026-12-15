import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listPublicCampaigns } from '@/services/api/campaigns';

const mockOrder = vi.fn();
const mockIn = vi.fn();
const mockSelect = vi.fn();

vi.mock('@/services/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
  },
}));

import { supabase } from '@/services/supabase/client';

const mockedSupabase = vi.mocked(supabase, true);

describe('public campaign visibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockIn.mockReturnValue({ order: mockOrder });
    mockSelect.mockReturnValue({ in: mockIn });

    (mockedSupabase.from as any).mockImplementation((table: string) => {
      if (table === 'campaigns') {
        return {
          select: mockSelect,
        };
      }

      return {} as never;
    });

    mockOrder.mockResolvedValue({
      data: [
        {
          id: 'campaign-1',
          business_id: '11111111-2222-3333-4444-555555555555',
          title: 'Live campaign',
          description: null,
          banner_url: null,
          campaign_image_url: null,
          video_url: null,
          landing_url: null,
          campaign_type: 'custom_tasks',
          instructions: 'Follow instructions',
          engine_config: {
            campaignType: 'custom_tasks',
            instructions: 'Follow instructions',
            campaignImageUrl: '',
            videoUrl: '',
            landingUrl: '',
            rewardAmount: 1,
            durationValue: 1,
            durationUnit: 'days',
            completionLimit: 10,
            dailyLimit: 1,
            countryRestrictions: [],
            deviceRestrictions: ['any'],
            browserRestrictions: ['any'],
            ageRestrictionMin: null,
            ageRestrictionMax: null,
            verificationMethod: 'manual_review',
            autoApproval: false,
            manualApproval: true,
            budget: 100,
            totalParticipants: 10,
            campaignCategories: [],
            targetAudience: { ageRange: '18-45', interests: [], regions: [], languages: [], tags: [], notes: '' },
            activeFrom: new Date().toISOString(),
            activeTo: new Date(Date.now() + 86400000).toISOString(),
            priority: 0,
            requiredScreenshots: 0,
            requiredProof: '',
            verificationPolicy: {
              primaryMethod: 'manual_review',
              requiredEvidence: [],
              riskChecks: [],
              randomAuditRate: 0,
              fraudThreshold: 100,
              appealWindowHours: 72,
            },
            recurringConfig: {
              enabled: false,
              frequency: 'weekly',
              interval: 1,
              daysOfWeek: [],
              timezone: 'UTC',
              endsAt: null,
            },
            timeDelayBeforeReward: 0,
            cooldownPeriod: 0,
          },
          status: 'active',
          start_date: new Date().toISOString(),
          end_date: new Date(Date.now() + 86400000).toISOString(),
          budget: 100,
          budget_currency: 'USD',
          total_rewards_allocated: 100,
          max_participants: 10,
          age_restriction_min: null,
          age_restriction_max: null,
          campaign_categories: [],
          recurring_config: null,
          current_participants: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ],
      error: null,
    });
  });

  it('queries only scheduled and active campaigns for public surfaces', async () => {
    await listPublicCampaigns();

    expect(mockIn).toHaveBeenCalledWith('status', ['scheduled', 'active']);
  });
});
