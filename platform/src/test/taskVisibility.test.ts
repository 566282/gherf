import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listCampaignTasks } from '@/services/api/tasks';

const mockCampaignsIn = vi.fn();
const mockCampaignsSelect = vi.fn();
const mockTasksIn = vi.fn();
const mockTasksOrder = vi.fn();
const mockTasksSelect = vi.fn();

vi.mock('@/services/api/onboardingGate', () => ({
  assertOnboardingModuleAccess: vi.fn(async () => ({ allowed: true })),
}));

vi.mock('@/services/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
  },
}));

import { supabase } from '@/services/supabase/client';

const mockedSupabase = vi.mocked(supabase, true);

describe('task visibility campaign filter', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockCampaignsIn.mockResolvedValue({ data: [], error: null });
    mockCampaignsSelect.mockReturnValue({ in: mockCampaignsIn });

    mockTasksIn.mockResolvedValue({ data: [], error: null });
    mockTasksOrder.mockReturnValue({ in: mockTasksIn });
    mockTasksSelect.mockReturnValue({ order: mockTasksOrder });

    (mockedSupabase.from as any).mockImplementation((table: string) => {
      if (table === 'campaigns') {
        return {
          select: mockCampaignsSelect,
        };
      }

      if (table === 'campaign_tasks') {
        return {
          select: mockTasksSelect,
        };
      }

      return {} as never;
    });
  });

  it('uses scheduled and active campaigns as the visible task source when no campaign id is provided', async () => {
    await listCampaignTasks();

    expect(mockCampaignsIn).toHaveBeenCalledWith('status', ['scheduled', 'active']);
  });
});
