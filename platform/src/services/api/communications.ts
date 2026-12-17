import { supabase } from '@/services/supabase/client';

export const communicationChannels = ['in_app', 'email', 'push', 'sms', 'whatsapp', 'telegram'] as const;

export type CommunicationChannel = (typeof communicationChannels)[number];

export const communicationTemplateKeys = [
  'internal_message',
  'email_verification',
  'password_reset',
  'reward_update',
  'live_announcement',
  'promotional_blast',
  'compliance_withdrawal_held',
  'compliance_withdrawal_approved',
  'compliance_verification_review_required',
  'compliance_enforcement_applied',
  'compliance_appeal_submitted',
  'compliance_appeal_decided',
  'compliance_ops_alert',
  'classroom_ops_alert',
  'reward_vault_step_remaining',
  'reward_vault_expiring_soon',
  'reward_vault_unlocked',
] as const;

export type CommunicationTemplateKey = (typeof communicationTemplateKeys)[number];

export const communicationCategories = ['internal', 'transactional', 'live_announcement', 'promotional', 'compliance', 'classroom'] as const;

export type CommunicationCategory = (typeof communicationCategories)[number];

export interface CommunicationTemplate {
  key: CommunicationTemplateKey;
  name: string;
  description: string;
  channels: CommunicationChannel[];
  subject: string;
  body: string;
  pushTitle: string;
  pushBody: string;
  smsBody: string;
  enabled: boolean;
}

export interface CommunicationConfig {
  timezone: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  emailEnabled: boolean;
  pushEnabled: boolean;
  smsEnabled: boolean;
  promotionalEnabled: boolean;
  liveAnnouncementsEnabled: boolean;
  templates: Record<CommunicationTemplateKey, CommunicationTemplate>;
}

type SettingRow = {
  key: string;
  value: unknown;
};

type CommunicationTemplateRow = {
  key: string;
  name: string;
  description: string;
  channels: string[];
  subject: string;
  body: string;
  push_title: string | null;
  push_body: string | null;
  sms_body: string | null;
  is_enabled: boolean;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

type NotificationQueueRow = {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: string;
  channel: string;
  category: string;
  template_key: string | null;
  status: string;
  scheduled_for: string | null;
  sent_at: string | null;
  retry_count: number;
  max_retries: number;
  last_error: string | null;
  next_attempt_at?: string | null;
  dead_lettered_at?: string | null;
  last_delivery_status?: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

export type NotificationReceiptType = 'sent' | 'delivered' | 'bounced' | 'failed' | 'opened' | 'clicked';

export interface NotificationDeliveryReceipt {
  id: string;
  queueId: string | null;
  userId: string;
  channel: CommunicationChannel;
  receiptType: NotificationReceiptType;
  providerEventId: string | null;
  providerMessageId: string | null;
  errorMessage: string | null;
  metadata: Record<string, unknown>;
  occurredAt: string;
}

export interface NotificationChannelRetryPolicy {
  channel: CommunicationChannel;
  maxRetries: number;
  baseDelaySeconds: number;
  backoffMultiplier: number;
  maxDelaySeconds: number;
  isEnabled: boolean;
  updatedAt: string;
}

type NotificationDeliveryReceiptRow = {
  id: string;
  queue_id: string | null;
  user_id: string;
  channel: string;
  receipt_type: NotificationReceiptType;
  provider_event_id: string | null;
  provider_message_id: string | null;
  error_message: string | null;
  metadata: Record<string, unknown> | null;
  occurred_at: string;
};

type NotificationChannelRetryPolicyRow = {
  channel: string;
  max_retries: number;
  base_delay_seconds: number;
  backoff_multiplier: number | string;
  max_delay_seconds: number;
  is_enabled: boolean;
  updated_at: string;
};

type NotificationRetryRow = {
  id: string;
  queue_id: string;
  attempt_number: number;
  status: string;
  error_message: string | null;
  metadata: Record<string, unknown> | null;
  attempted_at: string;
};

type NotificationInsert = {
  user_id: string;
  title: string;
  message: string;
  type: string;
  channel?: CommunicationChannel;
  category?: CommunicationCategory;
  template_key?: CommunicationTemplateKey;
  is_promotional?: boolean;
  metadata?: Record<string, unknown>;
};

type NotificationPayload = {
  title: string;
  message: string;
  type?: string;
  channel?: CommunicationChannel;
  category?: CommunicationCategory;
  templateKey?: CommunicationTemplateKey;
  deliverAt?: string;
  metadata?: Record<string, unknown>;
};

const COMMUNICATION_SETTING_KEY = 'communication_config';
const EMAIL_DISPATCH_FUNCTION = 'notification-email-dispatch';
const PUSH_DISPATCH_FUNCTION = 'notification-push-dispatch';
const SMS_DISPATCH_FUNCTION = 'notification-sms-dispatch';

type ChannelDispatchPayload = {
  notifications: Array<{
    userId: string;
    title: string;
    message: string;
    channel?: CommunicationChannel;
    category?: CommunicationCategory;
    templateKey?: CommunicationTemplateKey;
    metadata?: Record<string, unknown>;
  }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isChannelArray(value: unknown): value is CommunicationChannel[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string' && communicationChannels.includes(entry as CommunicationChannel));
}

function toChannelArray(value: string[] | null): CommunicationChannel[] {
  if (!Array.isArray(value)) {
    return ['in_app'];
  }

  return value.filter((entry): entry is CommunicationChannel => communicationChannels.includes(entry as CommunicationChannel));
}

function isTemplateKey(value: string): value is CommunicationTemplateKey {
  return communicationTemplateKeys.includes(value as CommunicationTemplateKey);
}

function buildDefaultTemplate(key: CommunicationTemplateKey): CommunicationTemplate {
  if (key === 'internal_message') {
    return {
      key,
      name: 'Internal message',
      description: 'Direct in-app messages from admins to selected users.',
      channels: ['in_app'],
      subject: 'Message from support',
      body: 'Hello {{full_name}},\n\n{{message_body}}\n\nRegards,\n{{sender_name}}',
      pushTitle: 'New internal message',
      pushBody: 'You received a new message from the admin team.',
      smsBody: 'New internal message in your Campaign Reward inbox.',
      enabled: true,
    };
  }

  if (key === 'email_verification') {
    return {
      key,
      name: 'Email verification',
      description: 'Transactional verification email copy.',
      channels: ['email'],
      subject: 'Verify your account',
      body: 'Hi {{full_name}},\n\nPlease verify your email to activate your account: {{verification_link}}',
      pushTitle: 'Verify your account',
      pushBody: 'Finish account setup by verifying your email.',
      smsBody: 'Verify your account: {{verification_link}}',
      enabled: true,
    };
  }

  if (key === 'password_reset') {
    return {
      key,
      name: 'Password reset',
      description: 'Recovery message sent when password reset is requested.',
      channels: ['email', 'sms'],
      subject: 'Reset your password',
      body: 'Hi {{full_name}},\n\nUse this secure link to reset your password: {{reset_link}}',
      pushTitle: 'Password reset requested',
      pushBody: 'A password reset was requested for your account.',
      smsBody: 'Reset your password using this link: {{reset_link}}',
      enabled: true,
    };
  }

  if (key === 'reward_update') {
    return {
      key,
      name: 'Reward update',
      description: 'Notifications for reward approvals and wallet changes.',
      channels: ['in_app', 'email', 'push'],
      subject: 'Your reward was updated',
      body: 'Hi {{full_name}},\n\nYour reward status changed to {{reward_status}}. Amount: {{amount}}.',
      pushTitle: 'Reward update',
      pushBody: 'Your reward status changed to {{reward_status}}.',
      smsBody: 'Reward update: status {{reward_status}}, amount {{amount}}.',
      enabled: true,
    };
  }

  if (key === 'live_announcement') {
    return {
      key,
      name: 'Live announcement',
      description: 'Urgent or time-sensitive announcements shown live in-app.',
      channels: ['in_app', 'push'],
      subject: 'Live platform announcement',
      body: '{{announcement_title}}\n\n{{announcement_body}}',
      pushTitle: '{{announcement_title}}',
      pushBody: '{{announcement_body}}',
      smsBody: 'Announcement: {{announcement_title}}',
      enabled: true,
    };
  }

  if (key === 'compliance_withdrawal_held') {
    return {
      key,
      name: 'Compliance withdrawal hold',
      description: 'Sent when a withdrawal is held for manual compliance review.',
      channels: ['in_app', 'email', 'push'],
      subject: 'Withdrawal placed on compliance hold',
      body: 'Hi {{full_name}},\n\nYour withdrawal is temporarily held while compliance checks are completed. We will notify you after review.',
      pushTitle: 'Withdrawal on hold',
      pushBody: 'Your withdrawal needs additional compliance review.',
      smsBody: 'Withdrawal on hold for compliance review. Check your dashboard for updates.',
      enabled: true,
    };
  }

  if (key === 'compliance_withdrawal_approved') {
    return {
      key,
      name: 'Compliance withdrawal approved',
      description: 'Sent when a withdrawal clears automated compliance precheck.',
      channels: ['in_app', 'email', 'push'],
      subject: 'Withdrawal passed compliance checks',
      body: 'Hi {{full_name}},\n\nYour withdrawal passed compliance checks and is now in the normal payout flow.',
      pushTitle: 'Withdrawal approved',
      pushBody: 'Your withdrawal passed compliance review.',
      smsBody: 'Withdrawal passed compliance review and moved to payout queue.',
      enabled: true,
    };
  }

  if (key === 'compliance_verification_review_required') {
    return {
      key,
      name: 'Compliance verification manual review',
      description: 'Sent when task verification requires manual reviewer action.',
      channels: ['in_app', 'email'],
      subject: 'Task verification needs manual review',
      body: 'Hi {{full_name}},\n\nYour task verification needs manual review before a final decision is made.',
      pushTitle: 'Verification in manual review',
      pushBody: 'Your verification is waiting for reviewer confirmation.',
      smsBody: 'Task verification requires manual review. Check your dashboard for updates.',
      enabled: true,
    };
  }

  if (key === 'compliance_enforcement_applied') {
    return {
      key,
      name: 'Compliance enforcement applied',
      description: 'Sent when a compliance enforcement action is executed.',
      channels: ['in_app', 'email', 'push'],
      subject: 'Compliance action applied to your account',
      body: 'Hi {{full_name}},\n\nA compliance enforcement action was applied to your account. Please review the compliance notice for details and appeal options.',
      pushTitle: 'Compliance action applied',
      pushBody: 'An enforcement action was applied to your account.',
      smsBody: 'A compliance action was applied. Review your account notices.',
      enabled: true,
    };
  }

  if (key === 'compliance_appeal_submitted') {
    return {
      key,
      name: 'Compliance appeal submitted',
      description: 'Sent after a user submits a compliance appeal.',
      channels: ['in_app', 'email'],
      subject: 'Your compliance appeal was submitted',
      body: 'Hi {{full_name}},\n\nYour compliance appeal has been submitted and queued for reviewer processing.',
      pushTitle: 'Appeal submitted',
      pushBody: 'Your compliance appeal is now in the review queue.',
      smsBody: 'Your compliance appeal was submitted successfully.',
      enabled: true,
    };
  }

  if (key === 'compliance_appeal_decided') {
    return {
      key,
      name: 'Compliance appeal decided',
      description: 'Sent when a reviewer records a final appeal decision.',
      channels: ['in_app', 'email', 'push'],
      subject: 'Your compliance appeal was decided',
      body: 'Hi {{full_name}},\n\nA decision has been recorded on your compliance appeal. Open your appeal center to view details.',
      pushTitle: 'Appeal decision available',
      pushBody: 'A decision was recorded for your compliance appeal.',
      smsBody: 'Your compliance appeal decision is available in your dashboard.',
      enabled: true,
    };
  }

  if (key === 'compliance_ops_alert') {
    return {
      key,
      name: 'Compliance operations alert',
      description: 'Admin-only alert for queue failures, backlog spikes, and SLA breaches.',
      channels: ['in_app', 'email', 'push'],
      subject: 'Compliance operations alert',
      body: '{{message_body}}',
      pushTitle: 'Compliance operations alert',
      pushBody: '{{message_body}}',
      smsBody: 'Compliance ops alert: check admin dashboard for details.',
      enabled: true,
    };
  }

  if (key === 'classroom_ops_alert') {
    return {
      key,
      name: 'Classroom operations alert',
      description: 'Admin-only alert for classroom risk review spikes, blocked sessions, held rewards, and blocked tutor traffic.',
      channels: ['in_app'],
      subject: 'Classroom operations alert',
      body: '{{message_body}}',
      pushTitle: 'Classroom operations alert',
      pushBody: '{{message_body}}',
      smsBody: '',
      enabled: true,
    };
  }

  if (key === 'reward_vault_step_remaining') {
    return {
      key,
      name: 'Reward vault step remaining',
      description: 'Sent when a promotional reward is one unlock step away.',
      channels: ['in_app', 'email', 'push'],
      subject: 'One step left to unlock your reward',
      body: 'Hi {{full_name}},\n\nYour reward is almost unlocked. Complete the remaining step to release it.',
      pushTitle: 'One step left',
      pushBody: 'Complete the last step to unlock your reward.',
      smsBody: 'One step left to unlock your reward. Open your reward vault for details.',
      enabled: true,
    };
  }

  if (key === 'reward_vault_expiring_soon') {
    return {
      key,
      name: 'Reward vault expiring soon',
      description: 'Sent when a pending promotional reward is close to expiry.',
      channels: ['in_app', 'email', 'push'],
      subject: 'Your reserved reward expires soon',
      body: 'Hi {{full_name}},\n\nYour reserved reward expires soon. Finish the remaining steps before the countdown ends.',
      pushTitle: 'Reward expiring soon',
      pushBody: 'Finish your remaining steps before the reward expires.',
      smsBody: 'Your reserved reward expires soon. Open your reward vault to finish the steps.',
      enabled: true,
    };
  }

  if (key === 'reward_vault_unlocked') {
    return {
      key,
      name: 'Reward vault unlocked',
      description: 'Sent when a promotional reward is released to the wallet.',
      channels: ['in_app', 'email', 'push'],
      subject: 'Your reward is unlocked',
      body: 'Hi {{full_name}},\n\nYour reward passed all unlock requirements and was released to your wallet.',
      pushTitle: 'Reward unlocked',
      pushBody: 'Your reward was released to your wallet.',
      smsBody: 'Your reward is unlocked and released to your wallet.',
      enabled: true,
    };
  }

  return {
    key: 'promotional_blast',
    name: 'Promotional blast',
    description: 'Marketing promotions and campaign incentives.',
    channels: ['in_app', 'email', 'push', 'sms', 'whatsapp', 'telegram'],
    subject: 'New promotion is live',
    body: 'Hi {{full_name}},\n\n{{promo_headline}}\n\n{{promo_body}}\n\nClaim now: {{cta_link}}',
    pushTitle: '{{promo_headline}}',
    pushBody: '{{promo_body}}',
    smsBody: '{{promo_headline}} - {{cta_link}}',
    enabled: true,
  };
}

export function buildDefaultCommunicationConfig(): CommunicationConfig {
  return {
    timezone: 'UTC',
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00',
    emailEnabled: true,
    pushEnabled: true,
    smsEnabled: false,
    promotionalEnabled: true,
    liveAnnouncementsEnabled: true,
    templates: Object.fromEntries(
      communicationTemplateKeys.map((key) => [key, buildDefaultTemplate(key)]),
    ) as Record<CommunicationTemplateKey, CommunicationTemplate>,
  };
}

function mapTemplatesToRecord(
  templates: CommunicationTemplate[],
  fallback: Record<CommunicationTemplateKey, CommunicationTemplate>,
): Record<CommunicationTemplateKey, CommunicationTemplate> {
  const fromTable = Object.fromEntries(
    templates
      .filter((template) => isTemplateKey(template.key))
      .map((template) => [template.key, template]),
  ) as Partial<Record<CommunicationTemplateKey, CommunicationTemplate>>;

  return Object.fromEntries(
    communicationTemplateKeys.map((key) => [key, fromTable[key] ?? fallback[key] ?? buildDefaultTemplate(key)]),
  ) as Record<CommunicationTemplateKey, CommunicationTemplate>;
}

function mergeTemplate(key: CommunicationTemplateKey, value: unknown): CommunicationTemplate {
  const fallback = buildDefaultTemplate(key);

  if (!isRecord(value)) {
    return fallback;
  }

  return {
    key,
    name: typeof value.name === 'string' && value.name.trim() ? value.name.trim() : fallback.name,
    description:
      typeof value.description === 'string' && value.description.trim() ? value.description.trim() : fallback.description,
    channels: isChannelArray(value.channels) && value.channels.length ? value.channels : fallback.channels,
    subject: typeof value.subject === 'string' && value.subject.trim() ? value.subject : fallback.subject,
    body: typeof value.body === 'string' && value.body.trim() ? value.body : fallback.body,
    pushTitle: typeof value.pushTitle === 'string' && value.pushTitle.trim() ? value.pushTitle : fallback.pushTitle,
    pushBody: typeof value.pushBody === 'string' && value.pushBody.trim() ? value.pushBody : fallback.pushBody,
    smsBody: typeof value.smsBody === 'string' && value.smsBody.trim() ? value.smsBody : fallback.smsBody,
    enabled: typeof value.enabled === 'boolean' ? value.enabled : fallback.enabled,
  };
}

function mergeCommunicationConfig(value: unknown): CommunicationConfig {
  const fallback = buildDefaultCommunicationConfig();

  if (!isRecord(value)) {
    return fallback;
  }

  const templates = isRecord(value.templates) ? value.templates : {};

  return {
    timezone: typeof value.timezone === 'string' && value.timezone.trim() ? value.timezone : fallback.timezone,
    quietHoursStart:
      typeof value.quietHoursStart === 'string' && value.quietHoursStart.trim() ? value.quietHoursStart : fallback.quietHoursStart,
    quietHoursEnd:
      typeof value.quietHoursEnd === 'string' && value.quietHoursEnd.trim() ? value.quietHoursEnd : fallback.quietHoursEnd,
    emailEnabled: typeof value.emailEnabled === 'boolean' ? value.emailEnabled : fallback.emailEnabled,
    pushEnabled: typeof value.pushEnabled === 'boolean' ? value.pushEnabled : fallback.pushEnabled,
    smsEnabled: typeof value.smsEnabled === 'boolean' ? value.smsEnabled : fallback.smsEnabled,
    promotionalEnabled: typeof value.promotionalEnabled === 'boolean' ? value.promotionalEnabled : fallback.promotionalEnabled,
    liveAnnouncementsEnabled:
      typeof value.liveAnnouncementsEnabled === 'boolean'
        ? value.liveAnnouncementsEnabled
        : fallback.liveAnnouncementsEnabled,
    templates: Object.fromEntries(
      communicationTemplateKeys.map((key) => [key, mergeTemplate(key, templates[key])]),
    ) as Record<CommunicationTemplateKey, CommunicationTemplate>,
  };
}

export async function listCommunicationConfig(): Promise<CommunicationConfig> {
  const [settingsResult, templates] = await Promise.all([
    supabase
      .from('platform_settings')
      .select('key,value')
      .eq('key', COMMUNICATION_SETTING_KEY)
      .single(),
    listCommunicationTemplates(),
  ]);

  const { data, error } = settingsResult;
  const baseConfig = error || !data
    ? buildDefaultCommunicationConfig()
    : mergeCommunicationConfig((data as SettingRow).value);

  return {
    ...baseConfig,
    templates: mapTemplatesToRecord(templates, baseConfig.templates),
  };
}

export async function updateCommunicationConfig(config: CommunicationConfig): Promise<void> {
  const { templates, ...configWithoutTemplates } = config;

  const { error } = await supabase.from('platform_settings').upsert(
    {
      key: COMMUNICATION_SETTING_KEY,
      value: configWithoutTemplates,
      description: 'Communication system settings and global channel controls',
    },
    { onConflict: 'key' },
  );

  if (error) throw error;

  const templateRows = communicationTemplateKeys.map((key) => {
    const template = templates[key] ?? buildDefaultTemplate(key);

    return {
      key,
      name: template.name,
      description: template.description,
      channels: template.channels,
      subject: template.subject,
      body: template.body,
      push_title: template.pushTitle,
      push_body: template.pushBody,
      sms_body: template.smsBody,
      is_enabled: template.enabled,
      metadata: { source: 'admin_template_studio' },
      updated_at: new Date().toISOString(),
    };
  });

  const { error: templateError } = await supabase
    .from('communication_templates')
    .upsert(templateRows, { onConflict: 'key' });

  if (templateError) throw templateError;
}

export async function sendUserNotification(userId: string, payload: NotificationPayload): Promise<void> {
  const row: NotificationInsert = {
    user_id: userId,
    title: payload.title,
    message: payload.message,
    type: payload.type ?? 'info',
    channel: payload.channel ?? 'in_app',
    category: payload.category ?? 'transactional',
    template_key: payload.templateKey,
    is_promotional: false,
    metadata: payload.metadata ?? {},
  };

  const { error } = await supabase.from('user_notifications').insert(row);

  if (error) throw error;

  await dispatchChannelNotifications([row]);
}

export async function enqueueUserNotification(userId: string, payload: NotificationPayload): Promise<string> {
  const { data, error } = await supabase
    .from('notification_queue')
    .insert({
      user_id: userId,
      title: payload.title,
      message: payload.message,
      type: payload.type ?? 'info',
      channel: payload.channel ?? 'in_app',
      category: payload.category ?? 'transactional',
      template_key: payload.templateKey,
      status: 'queued',
      scheduled_for: payload.deliverAt ?? null,
      metadata: payload.metadata ?? {},
    })
    .select('id')
    .single<{ id: string }>();

  if (error || !data) throw error ?? new Error('Unable to enqueue notification.');

  return data.id;
}

export async function processNotificationQueue(limit = 25): Promise<number> {
  const { data, error } = await supabase.rpc('process_notification_queue', {
    p_limit: limit,
  });

  if (error) throw error;

  return typeof data === 'number' ? data : Number(data ?? 0);
}

export async function retryNotificationQueueItem(queueId: string): Promise<void> {
  const { error } = await supabase.rpc('retry_notification_queue_item', {
    p_queue_id: queueId,
  });

  if (error) throw error;
}

export async function cancelNotificationQueueItem(queueId: string): Promise<void> {
  const { error } = await supabase
    .from('notification_queue')
    .update({
      status: 'cancelled',
      last_error: 'Cancelled by admin',
      updated_at: new Date().toISOString(),
    })
    .eq('id', queueId);

  if (error) throw error;
}

export async function notifySuperAdmins(payload: NotificationPayload): Promise<number> {
  const { data, error } = await supabase.rpc('notify_super_admins', {
    p_title: payload.title,
    p_message: payload.message,
    p_type: payload.type ?? 'info',
    p_channel: payload.channel ?? 'in_app',
    p_category: payload.category ?? 'transactional',
    p_template_key: payload.templateKey ?? null,
    p_metadata: payload.metadata ?? {},
  });

  if (error) throw error;

  return typeof data === 'number' ? data : Number(data ?? 0);
}

export async function listCommunicationTemplates(): Promise<CommunicationTemplate[]> {
  const { data, error } = await supabase
    .from('communication_templates')
    .select('key,name,description,channels,subject,body,push_title,push_body,sms_body,is_enabled,metadata,created_at,updated_at')
    .order('created_at', { ascending: false });

  if (error || !data) {
    return Object.values(buildDefaultCommunicationConfig().templates);
  }

  return (data as CommunicationTemplateRow[])
    .filter((row) => isTemplateKey(row.key))
    .map((row) => ({
    key: row.key as CommunicationTemplateKey,
    name: row.name,
    description: row.description,
    channels: toChannelArray(row.channels),
    subject: row.subject,
    body: row.body,
    pushTitle: row.push_title ?? '',
    pushBody: row.push_body ?? '',
    smsBody: row.sms_body ?? '',
    enabled: row.is_enabled,
  }));
}

type EmailDispatchPayload = {
  notifications: Array<{
    userId: string;
    title: string;
    message: string;
    category?: CommunicationCategory;
    templateKey?: CommunicationTemplateKey;
    metadata?: Record<string, unknown>;
  }>;
};

function toChannelDispatchPayload(rows: NotificationInsert[]): ChannelDispatchPayload {
  return {
    notifications: rows.map((row) => ({
      userId: row.user_id,
      title: row.title,
      message: row.message,
      channel: row.channel,
      category: row.category,
      templateKey: row.template_key,
      metadata: row.metadata,
    })),
  };
}

async function dispatchEmailChannelNotifications(rows: NotificationInsert[]): Promise<void> {
  const emailRows = rows.filter((row) => row.channel === 'email');
  if (!emailRows.length) return;

  const payload: EmailDispatchPayload = {
    notifications: emailRows.map((row) => ({
      userId: row.user_id,
      title: row.title,
      message: row.message,
      category: row.category,
      templateKey: row.template_key,
      metadata: row.metadata,
    })),
  };

  const { error } = await supabase.functions.invoke(EMAIL_DISPATCH_FUNCTION, {
    body: payload,
  });

  // Phase 9.3 uses best-effort dispatch to keep notification writes reliable.
  if (error) {
    console.warn('Email dispatch adapter failed:', error.message ?? error);
  }
}

async function dispatchPushChannelNotifications(rows: NotificationInsert[]): Promise<void> {
  const pushRows = rows.filter((row) => row.channel === 'push');
  if (!pushRows.length) return;

  const { error } = await supabase.functions.invoke(PUSH_DISPATCH_FUNCTION, {
    body: toChannelDispatchPayload(pushRows),
  });

  // Best-effort adapter to avoid blocking notification persistence.
  if (error) {
    console.warn('Push dispatch adapter failed:', error.message ?? error);
  }
}

async function dispatchSmsChannelNotifications(rows: NotificationInsert[]): Promise<void> {
  const smsRows = rows.filter((row) => row.channel === 'sms' || row.channel === 'whatsapp' || row.channel === 'telegram');
  if (!smsRows.length) return;

  const { error } = await supabase.functions.invoke(SMS_DISPATCH_FUNCTION, {
    body: toChannelDispatchPayload(smsRows),
  });

  // Best-effort adapter to avoid blocking notification persistence.
  if (error) {
    console.warn('SMS dispatch adapter failed:', error.message ?? error);
  }
}

async function dispatchChannelNotifications(rows: NotificationInsert[]): Promise<void> {
  await Promise.all([
    dispatchEmailChannelNotifications(rows),
    dispatchPushChannelNotifications(rows),
    dispatchSmsChannelNotifications(rows),
  ]);
}

async function insertNotificationBatch(rows: NotificationInsert[]): Promise<number> {
  if (!rows.length) return 0;

  const { error } = await supabase.from('user_notifications').insert(rows);
  if (error) throw error;

  await dispatchChannelNotifications(rows);

  return rows.length;
}

export async function sendAdminPaymentNotification(input: {
  amount: number;
  currency?: string;
  source: 'deposit' | 'wallet_credit' | 'payment';
  title?: string;
  message?: string;
  metadata?: Record<string, unknown>;
}): Promise<number> {
  return notifySuperAdmins({
    title: input.title ?? 'User payment recorded',
    message: input.message ?? `A ${input.source.replace(/_/g, ' ')} of ${input.amount.toFixed(2)} ${input.currency ?? 'USD'} was recorded.`,
    type: 'info',
    channel: 'in_app',
    category: 'transactional',
    metadata: {
      source: input.source,
      amount: input.amount,
      currency: input.currency ?? 'USD',
      ...input.metadata,
    },
  });
}

export async function listNotificationQueue(limit = 12, offset = 0): Promise<NotificationQueueRow[]> {
  const { data, error } = await supabase
    .from('notification_queue')
    .select('id,user_id,title,message,type,channel,category,template_key,status,scheduled_for,sent_at,retry_count,max_retries,last_error,next_attempt_at,dead_lettered_at,last_delivery_status,metadata,created_at,updated_at')
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (error || !data) {
    return [];
  }

  return data as NotificationQueueRow[];
}

export async function listNotificationRetryHistory(limit = 12): Promise<NotificationRetryRow[]> {
  const { data, error } = await supabase
    .from('notification_retry_history')
    .select('id,queue_id,attempt_number,status,error_message,metadata,attempted_at')
    .order('attempted_at', { ascending: false })
    .limit(limit);

  if (error || !data) {
    return [];
  }

  return data as NotificationRetryRow[];
}

export function computeNotificationRetryDelaySeconds(
  attemptNumber: number,
  policy: Pick<NotificationChannelRetryPolicy, 'baseDelaySeconds' | 'backoffMultiplier' | 'maxDelaySeconds'>,
): number {
  const exponent = Math.max(0, Math.floor(attemptNumber) - 1);
  const delay = policy.baseDelaySeconds * Math.pow(policy.backoffMultiplier, exponent);
  return Math.round(Math.min(policy.maxDelaySeconds, Math.max(0, delay)));
}

export function buildDefaultRetryPolicies(): NotificationChannelRetryPolicy[] {
  const defaults: Array<[CommunicationChannel, number, number, number, number, boolean]> = [
    ['in_app', 2, 30, 2, 300, true],
    ['email', 5, 60, 2, 3600, true],
    ['push', 4, 30, 2, 1800, true],
    ['sms', 3, 120, 2, 3600, true],
    ['whatsapp', 3, 120, 2, 3600, true],
    ['telegram', 3, 60, 2, 3600, true],
  ];

  return defaults.map(([channel, maxRetries, baseDelaySeconds, backoffMultiplier, maxDelaySeconds, isEnabled]) => ({
    channel,
    maxRetries,
    baseDelaySeconds,
    backoffMultiplier,
    maxDelaySeconds,
    isEnabled,
    updatedAt: new Date(0).toISOString(),
  }));
}

export async function listNotificationDeliveryReceipts(limit = 20): Promise<NotificationDeliveryReceipt[]> {
  const { data, error } = await supabase
    .from('notification_delivery_receipts')
    .select('id,queue_id,user_id,channel,receipt_type,provider_event_id,provider_message_id,error_message,metadata,occurred_at')
    .order('occurred_at', { ascending: false })
    .limit(limit);

  if (error || !data) {
    return [];
  }

  return (data as NotificationDeliveryReceiptRow[]).map((row) => ({
    id: row.id,
    queueId: row.queue_id,
    userId: row.user_id,
    channel: communicationChannels.includes(row.channel as CommunicationChannel)
      ? (row.channel as CommunicationChannel)
      : 'in_app',
    receiptType: row.receipt_type,
    providerEventId: row.provider_event_id,
    providerMessageId: row.provider_message_id,
    errorMessage: row.error_message,
    metadata: isRecord(row.metadata) ? row.metadata : {},
    occurredAt: row.occurred_at,
  }));
}

export async function listNotificationChannelRetryPolicies(): Promise<NotificationChannelRetryPolicy[]> {
  const { data, error } = await supabase
    .from('notification_channel_retry_policies')
    .select('channel,max_retries,base_delay_seconds,backoff_multiplier,max_delay_seconds,is_enabled,updated_at')
    .order('channel', { ascending: true });

  if (error || !data) {
    return buildDefaultRetryPolicies();
  }

  const rows = (data as NotificationChannelRetryPolicyRow[])
    .filter((row) => communicationChannels.includes(row.channel as CommunicationChannel))
    .map((row) => ({
      channel: row.channel as CommunicationChannel,
      maxRetries: Number(row.max_retries ?? 3),
      baseDelaySeconds: Number(row.base_delay_seconds ?? 60),
      backoffMultiplier: Number(row.backoff_multiplier ?? 2),
      maxDelaySeconds: Number(row.max_delay_seconds ?? 3600),
      isEnabled: Boolean(row.is_enabled),
      updatedAt: row.updated_at,
    }));

  return rows.length ? rows : buildDefaultRetryPolicies();
}

export async function requeueNotificationDeadLetter(queueId: string): Promise<void> {
  const { error } = await supabase.rpc('requeue_notification_dead_letter', {
    p_queue_id: queueId,
  });

  if (error) throw error;
}

export async function recordNotificationDeliveryReceipt(input: {
  queueId?: string | null;
  userId: string;
  channel: CommunicationChannel;
  receiptType: NotificationReceiptType;
  providerEventId?: string | null;
  providerMessageId?: string | null;
  errorMessage?: string | null;
  metadata?: Record<string, unknown>;
  occurredAt?: string;
}): Promise<string | null> {
  const response = (await supabase.rpc('record_notification_delivery_receipt', {
    p_queue_id: input.queueId ?? null,
    p_user_id: input.userId,
    p_channel: input.channel,
    p_receipt_type: input.receiptType,
    p_provider_event_id: input.providerEventId ?? null,
    p_provider_message_id: input.providerMessageId ?? null,
    p_error_message: input.errorMessage ?? null,
    p_metadata: input.metadata ?? {},
    p_occurred_at: input.occurredAt ?? new Date().toISOString(),
  })) as { data: unknown; error: Error | null };

  if (response.error) throw response.error;
  return typeof response.data === 'string' ? response.data : null;
}

export async function sendInternalMessage(input: {
  recipientIds: string[];
  title: string;
  body: string;
  templateKey?: CommunicationTemplateKey;
}): Promise<number> {
  const rows: NotificationInsert[] = input.recipientIds.map((userId) => ({
    user_id: userId,
    title: input.title,
    message: input.body,
    type: 'info',
    channel: 'in_app',
    category: 'internal',
    template_key: input.templateKey ?? 'internal_message',
    is_promotional: false,
    metadata: { source: 'internal_messaging' },
  }));

  return insertNotificationBatch(rows);
}

export async function publishLiveAnnouncement(input: {
  recipientIds: string[];
  title: string;
  body: string;
}): Promise<number> {
  const rows: NotificationInsert[] = input.recipientIds.map((userId) => ({
    user_id: userId,
    title: input.title,
    message: input.body,
    type: 'warning',
    channel: 'in_app',
    category: 'live_announcement',
    template_key: 'live_announcement',
    is_promotional: false,
    metadata: { source: 'live_announcements' },
  }));

  return insertNotificationBatch(rows);
}

export async function sendPromotionalNotification(input: {
  recipientIds: string[];
  title: string;
  body: string;
  channels: CommunicationChannel[];
}): Promise<number> {
  const effectiveChannels: CommunicationChannel[] = input.channels.length ? input.channels : ['in_app'];

  const rows: NotificationInsert[] = input.recipientIds.flatMap((userId) =>
    effectiveChannels.map((channel): NotificationInsert => ({
      user_id: userId,
      title: input.title,
      message: input.body,
      type: 'success',
      channel,
      category: 'promotional',
      template_key: 'promotional_blast',
      is_promotional: true,
      metadata: { source: 'promotional_notifications', channel },
    })),
  );

  return insertNotificationBatch(rows);
}
