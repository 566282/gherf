import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NotificationCenterPage } from '@/features/admin/pages/NotificationCenterPage';

const apiState = vi.hoisted(() => ({
  listCommunicationConfig: vi.fn(),
  listCommunicationTemplates: vi.fn(),
  listNotificationQueue: vi.fn(),
  listNotificationRetryHistory: vi.fn(),
  listNotificationDeliveryReceipts: vi.fn(),
  listNotificationChannelRetryPolicies: vi.fn(),
  processNotificationQueue: vi.fn(),
  retryNotificationQueueItem: vi.fn(),
  requeueNotificationDeadLetter: vi.fn(),
  cancelNotificationQueueItem: vi.fn(),
  sendInternalMessage: vi.fn(),
  publishLiveAnnouncement: vi.fn(),
  sendPromotionalNotification: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  listUsers: vi.fn(),
}));

vi.mock('@/services/api/communications', () => ({
  communicationChannels: ['in_app', 'email', 'push', 'sms', 'whatsapp', 'telegram'],
  listCommunicationConfig: apiState.listCommunicationConfig,
  listCommunicationTemplates: apiState.listCommunicationTemplates,
  listNotificationQueue: apiState.listNotificationQueue,
  listNotificationRetryHistory: apiState.listNotificationRetryHistory,
  listNotificationDeliveryReceipts: apiState.listNotificationDeliveryReceipts,
  listNotificationChannelRetryPolicies: apiState.listNotificationChannelRetryPolicies,
  processNotificationQueue: apiState.processNotificationQueue,
  retryNotificationQueueItem: apiState.retryNotificationQueueItem,
  requeueNotificationDeadLetter: apiState.requeueNotificationDeadLetter,
  cancelNotificationQueueItem: apiState.cancelNotificationQueueItem,
  sendInternalMessage: apiState.sendInternalMessage,
  publishLiveAnnouncement: apiState.publishLiveAnnouncement,
  sendPromotionalNotification: apiState.sendPromotionalNotification,
}));

vi.mock('@/services/api/auth', () => ({
  listUsers: authState.listUsers,
}));

describe('NotificationCenterPage', () => {
  beforeEach(() => {
    apiState.listCommunicationConfig.mockResolvedValue({
      timezone: 'UTC',
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
      emailEnabled: true,
      pushEnabled: true,
      smsEnabled: false,
      promotionalEnabled: true,
      liveAnnouncementsEnabled: true,
      templates: {},
    });

    apiState.listCommunicationTemplates.mockResolvedValue([
      { key: 'reward_update', name: 'Reward update', description: 'Reward notification', channels: ['in_app'], subject: 'Subject', body: 'Body', enabled: true },
    ]);

    apiState.listNotificationQueue.mockResolvedValue([
      {
        id: 'queue-1',
        user_id: 'user-1',
        title: 'Withdrawal restriction',
        message: 'Withdrawals are not allowed until Jul 10, 2026.',
        type: 'info',
        channel: 'in_app',
        category: 'transactional',
        template_key: null,
        status: 'failed',
        scheduled_for: '2026-07-10T00:00:00.000Z',
        sent_at: null,
        retry_count: 3,
        max_retries: 3,
        last_error: 'Temporary error',
        next_attempt_at: null,
        dead_lettered_at: '2026-07-05T12:00:00.000Z',
        last_delivery_status: 'failed',
        metadata: { withdrawalRequestId: 'withdrawal-1' },
        created_at: '2026-07-05T12:00:00.000Z',
        updated_at: '2026-07-05T12:00:00.000Z',
      },
    ]);

    apiState.listNotificationRetryHistory.mockResolvedValue([]);
    apiState.listNotificationDeliveryReceipts.mockResolvedValue([
      {
        id: 'receipt-1',
        queueId: 'queue-1',
        userId: 'user-1',
        channel: 'email',
        receiptType: 'delivered',
        providerEventId: 'evt-1',
        providerMessageId: 'msg-1',
        errorMessage: null,
        metadata: {},
        occurredAt: '2026-07-05T12:05:00.000Z',
      },
    ]);
    apiState.listNotificationChannelRetryPolicies.mockResolvedValue([
      {
        channel: 'email',
        maxRetries: 5,
        baseDelaySeconds: 60,
        backoffMultiplier: 2,
        maxDelaySeconds: 3600,
        isEnabled: true,
        updatedAt: '2026-07-05T12:00:00.000Z',
      },
    ]);
    apiState.processNotificationQueue.mockResolvedValue(1);
    apiState.retryNotificationQueueItem.mockResolvedValue(undefined);
    apiState.requeueNotificationDeadLetter.mockResolvedValue(undefined);
    apiState.cancelNotificationQueueItem.mockResolvedValue(undefined);
    apiState.sendInternalMessage.mockResolvedValue(1);
    apiState.publishLiveAnnouncement.mockResolvedValue(1);
    apiState.sendPromotionalNotification.mockResolvedValue(1);

    authState.listUsers.mockResolvedValue([
      { id: 'user-1', fullName: 'Test User', email: 'user@example.com' },
    ]);
  });

  it('inspects a queue row and allows retry or cancel actions', async () => {
    render(<NotificationCenterPage />);

    await screen.findByText('Notification center');
    await userEvent.click(screen.getByRole('button', { name: 'Inspect' }));

    expect(screen.getByText('Selected queue item')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Withdrawal restriction' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Retry item' }));
    await waitFor(() => expect(apiState.retryNotificationQueueItem).toHaveBeenCalledWith('queue-1'));

    await userEvent.click(screen.getByRole('button', { name: 'Cancel item' }));
    await waitFor(() => expect(apiState.cancelNotificationQueueItem).toHaveBeenCalledWith('queue-1'));
  }, 15000);

  it('shows delivery receipts, retry policies, and requeues dead-letter rows', async () => {
    render(<NotificationCenterPage />);

    await screen.findByText('Notification center');
    expect(await screen.findByText('Provider delivery events')).toBeInTheDocument();
    expect(screen.getByText('delivered')).toBeInTheDocument();
    expect(screen.getByText('Per-channel backoff')).toBeInTheDocument();
    expect(screen.getByText('x2 (max 3600s)')).toBeInTheDocument();

    await userEvent.click(await screen.findByRole('button', { name: 'Requeue' }));

    await waitFor(() => expect(apiState.requeueNotificationDeadLetter).toHaveBeenCalledWith('queue-1'));
  }, 15000);

  it('processes due notifications from the queue control', async () => {
    render(<NotificationCenterPage />);

    await screen.findByText('Notification center');
    await userEvent.click(screen.getByRole('button', { name: 'Process due notifications' }));

    await waitFor(() => expect(apiState.processNotificationQueue).toHaveBeenCalledWith(25));
  });

  it('sends an internal message from the phase 1 composer', async () => {
    render(<NotificationCenterPage />);

    await screen.findByText('Notification center');
    await userEvent.click(screen.getByRole('button', { name: 'Send internal message' }));

    await waitFor(() =>
      expect(apiState.sendInternalMessage).toHaveBeenCalledWith({
        recipientIds: ['user-1'],
        title: 'Important account update',
        body: 'Your account settings were reviewed. Visit profile to confirm details.',
        templateKey: 'internal_message',
      }),
    );
  });
});