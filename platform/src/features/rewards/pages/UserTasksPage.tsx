import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/hooks/useAuth';
import { defaultFraudThresholds, listFraudDetectionConfig } from '@/services/api/fraud';
import {
  claimRewardVideoSession,
  createRewardVideoSession,
  evaluateRewardVideoClaim,
  listRewardVideoSessions,
  updateRewardVideoSession,
  type RewardVideoCampaignInput,
  type RewardVideoSessionPatch,
  type RewardVideoSessionRow,
} from '@/services/api/rewardVideos';

type VideoProvider = 'self_hosted' | 'youtube' | 'vimeo';

type RewardSessionStatus = 'idle' | 'playing' | 'paused' | 'verified' | 'blocked' | 'claimed';

interface RewardVideoCampaign {
  id: string;
  title: string;
  provider: VideoProvider;
  videoUrl: string;
  description: string;
  durationSeconds: number;
  rewardDelaySeconds: number;
  thresholdPercent: number;
  payout: number;
  xpReward: number;
  frequencyMinutes: number;
  maxViewsPerDay: number;
  sourceLabel: string;
  verificationLabel: string;
  antiCheatLabel: string;
  embedHint: string;
}

interface RewardHistoryRecord {
  sessionId: string;
  campaignId: string;
  provider: VideoProvider;
  status: RewardSessionStatus;
  completedAt: string;
  watchSeconds: number;
  completionPercent: number;
  payout: number;
  xpReward: number;
  heartbeatCount: number;
  hiddenEvents: number;
  focusLossCount: number;
  seekViolations: number;
  antiCheatFlags: string[];
}

interface RewardSession {
  sessionId: string;
  campaignId: string;
  status: RewardSessionStatus;
  startedAt: string | null;
  verifiedAt: string | null;
  claimAvailableAt: string | null;
  watchSeconds: number;
  heartbeatCount: number;
  hiddenEvents: number;
  focusLossCount: number;
  seekViolations: number;
  completionPercent: number;
  antiCheatFlags: string[];
  claimMessage: string;
}

const videoCampaigns: RewardVideoCampaign[] = [
  {
    id: 'self-hosted-premium-spot',
    title: 'Self-hosted premium spot',
    provider: 'self_hosted',
    videoUrl: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
    description: 'HTML5 video with skip locking, seek detection, tab-change enforcement, and heartbeat verification.',
    durationSeconds: 96,
    rewardDelaySeconds: 10,
    thresholdPercent: 90,
    payout: 1.8,
    xpReward: 42,
    frequencyMinutes: 60,
    maxViewsPerDay: 1,
    sourceLabel: 'Self-hosted MP4',
    verificationLabel: 'Playback lock + heartbeat + completion threshold',
    antiCheatLabel: 'Seek detection, tab switching, focus loss',
    embedHint: 'Direct video playback',
  },
  {
    id: 'youtube-creator-spot',
    title: 'YouTube creator spot',
    provider: 'youtube',
    videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    description: 'Embedded YouTube ad flow with visibility monitoring, session tracking, and reward timer gating.',
    durationSeconds: 213,
    rewardDelaySeconds: 15,
    thresholdPercent: 85,
    payout: 2.25,
    xpReward: 56,
    frequencyMinutes: 120,
    maxViewsPerDay: 2,
    sourceLabel: 'YouTube embed',
    verificationLabel: 'Timer + heartbeat + watch percentage',
    antiCheatLabel: 'Focus detection and tab switch detection',
    embedHint: 'youtube-nocookie embed',
  },
  {
    id: 'vimeo-story-spot',
    title: 'Vimeo story spot',
    provider: 'vimeo',
    videoUrl: 'https://vimeo.com/76979871',
    description: 'Vimeo embed with reward payout controls, unique view verification, and analytics logging.',
    durationSeconds: 98,
    rewardDelaySeconds: 8,
    thresholdPercent: 88,
    payout: 2,
    xpReward: 50,
    frequencyMinutes: 90,
    maxViewsPerDay: 1,
    sourceLabel: 'Vimeo embed',
    verificationLabel: 'Completion verification + session heartbeat',
    antiCheatLabel: 'Visibility checks and duplicate-view blocking',
    embedHint: 'Vimeo player',
  },
];

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
}

function formatCompactNumber(value: number): string {
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

function formatDuration(seconds: number): string {
  const boundedSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(boundedSeconds / 60);
  const remainingSeconds = boundedSeconds % 60;

  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
}

function formatShortTime(value: string | null): string {
  if (!value) {
    return 'Not started';
  }

  return new Date(value).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function sameDay(first: string, second: string): boolean {
  const firstDate = new Date(first);
  const secondDate = new Date(second);

  return firstDate.toDateString() === secondDate.toDateString();
}

function parseYouTubeId(url: string): string | null {
  const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([A-Za-z0-9_-]{6,})/);
  return match?.[1] ?? null;
}

function parseVimeoId(url: string): string | null {
  const match = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  return match?.[1] ?? null;
}

function buildEmbedUrl(campaign: RewardVideoCampaign): string {
  if (campaign.provider === 'youtube') {
    const youtubeId = parseYouTubeId(campaign.videoUrl) ?? 'dQw4w9WgXcQ';
    return `https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0&modestbranding=1&playsinline=1&controls=0`;
  }

  if (campaign.provider === 'vimeo') {
    const vimeoId = parseVimeoId(campaign.videoUrl) ?? '76979871';
    return `https://player.vimeo.com/video/${vimeoId}?title=0&byline=0&portrait=0&controls=0`;
  }

  return campaign.videoUrl;
}

function campaignLabel(campaign: RewardVideoCampaign): string {
  switch (campaign.provider) {
    case 'self_hosted':
      return 'Self-hosted';
    case 'youtube':
      return 'YouTube';
    case 'vimeo':
      return 'Vimeo';
  }
}

function addUniqueFlag(flags: string[], flag: string): string[] {
  return flags.includes(flag) ? flags : [...flags, flag];
}

function createIdleSession(campaign: RewardVideoCampaign, claimed: boolean): RewardSession {
  return {
    sessionId: createId('session'),
    campaignId: campaign.id,
    status: claimed ? 'claimed' : 'idle',
    startedAt: null,
    verifiedAt: null,
    claimAvailableAt: null,
    watchSeconds: 0,
    heartbeatCount: 0,
    hiddenEvents: 0,
    focusLossCount: 0,
    seekViolations: 0,
    completionPercent: 0,
    antiCheatFlags: [],
    claimMessage: claimed ? 'Unique view already rewarded for this campaign.' : 'Ready to start a verified watch session.',
  };
}

function nextEligibleTime(history: RewardHistoryRecord[], campaign: RewardVideoCampaign): string | null {
  const latestRecord = [...history].reverse().find((record) => record.campaignId === campaign.id && record.status === 'claimed');

  if (!latestRecord) {
    return null;
  }

  const nextEligible = new Date(latestRecord.completedAt);
  nextEligible.setMinutes(nextEligible.getMinutes() + campaign.frequencyMinutes);
  return nextEligible.toISOString();
}

function mapServerSessionToHistoryRecord(session: RewardVideoSessionRow): RewardHistoryRecord {
  return {
    sessionId: session.id,
    campaignId: session.campaign_key,
    provider: session.provider,
    status: session.status,
    completedAt: session.claimed_at ?? session.updated_at,
    watchSeconds: session.watch_seconds,
    completionPercent: session.completion_percent,
    payout: session.reward_amount,
    xpReward: session.xp_reward,
    heartbeatCount: session.heartbeat_count,
    hiddenEvents: session.hidden_events,
    focusLossCount: session.focus_loss_count,
    seekViolations: session.seek_violations,
    antiCheatFlags: session.anti_cheat_flags,
  };
}

export function UserTasksPage() {
  const { user, loading: authLoading } = useAuth();
  const [selectedCampaignId, setSelectedCampaignId] = useState(videoCampaigns[0].id);
  const [history, setHistory] = useState<RewardHistoryRecord[]>([]);
  const [activeTab, setActiveTab] = useState<'play' | 'providers' | 'analytics'>('play');
  const [walletBalance, setWalletBalance] = useState<number>(() => user?.walletBalance ?? 0);
  const [clockTick, setClockTick] = useState(() => Date.now());
  const [pageVisible, setPageVisible] = useState(true);
  const [windowFocused, setWindowFocused] = useState(true);
  const [session, setSession] = useState<RewardSession>(() => createIdleSession(videoCampaigns[0], false));
  const [serverSessionId, setServerSessionId] = useState<string | null>(null);
  const [serverHistoryLoading, setServerHistoryLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [claimDenialMessage, setClaimDenialMessage] = useState<string | null>(null);
  const [fraudWatchTimeMinutes, setFraudWatchTimeMinutes] = useState(defaultFraudThresholds.watchTimeMinutes);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const selectedCampaign = useMemo(
    () => videoCampaigns.find((campaign) => campaign.id === selectedCampaignId) ?? videoCampaigns[0],
    [selectedCampaignId],
  );

  useEffect(() => {
    if (typeof user?.walletBalance === 'number') {
      setWalletBalance(user.walletBalance);
    }
  }, [user?.walletBalance]);

  useEffect(() => {
    let cancelled = false;

    void listFraudDetectionConfig()
      .then((config) => {
        if (cancelled) {
          return;
        }

        setFraudWatchTimeMinutes(config.thresholds.watchTimeMinutes);
      })
      .catch(() => {
        if (!cancelled) {
          setFraudWatchTimeMinutes(defaultFraudThresholds.watchTimeMinutes);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCampaign.rewardDelaySeconds]);

  useEffect(() => {
    if (!user?.id) {
      return;
    }

    let cancelled = false;

    setServerHistoryLoading(true);
    setSyncError(null);

    void listRewardVideoSessions(user.id)
      .then((rows) => {
        if (cancelled) {
          return;
        }

        const nextHistory = rows.map(mapServerSessionToHistoryRecord);
        setHistory(nextHistory);
      })
      .catch(() => {
        if (cancelled) {
          return;
        }

        setHistory([]);
        setSyncError('Unable to load rewarded video history.');
      })
      .finally(() => {
        if (!cancelled) {
          setServerHistoryLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    if (session.campaignId === selectedCampaign.id && (session.status === 'playing' || session.status === 'paused' || session.status === 'verified' || session.status === 'blocked')) {
      return;
    }

    setSession(createIdleSession(selectedCampaign, history.some((record) => record.campaignId === selectedCampaign.id && record.status === 'claimed')));
    setServerSessionId(null);
  }, [history, selectedCampaign, session.campaignId, session.status]);

  const persistSessionPatch = async (patch: RewardVideoSessionPatch) => {
    if (!serverSessionId) {
      return;
    }

    try {
      setSyncError(null);
      await updateRewardVideoSession(serverSessionId, patch);
    } catch {
      setSyncError('Reward session sync failed. Your browser state is still visible, but the server copy may be stale.');
    }
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockTick(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      const visible = document.visibilityState === 'visible';
      setPageVisible(visible);

      if (!visible) {
        setSession((current): RewardSession => {
          if (current.status !== 'playing' && current.status !== 'verified') {
            return current;
          }

          const nextSession: RewardSession = {
            ...current,
            status: 'blocked',
            hiddenEvents: current.hiddenEvents + 1,
            antiCheatFlags: addUniqueFlag(current.antiCheatFlags, 'tab_switch_detected'),
            claimMessage: 'Tab switch detected. Reward verification has been blocked.',
          };

          void persistSessionPatch({
            status: 'blocked',
            hiddenEvents: nextSession.hiddenEvents,
            antiCheatFlags: nextSession.antiCheatFlags,
          });

          return nextSession;
        });

        if (selectedCampaign.provider === 'self_hosted') {
          videoRef.current?.pause();
        }
      }
    };

    const handleWindowBlur = () => {
      setWindowFocused(false);

      setSession((current): RewardSession => {
        if (current.status !== 'playing' && current.status !== 'verified') {
          return current;
        }

        const nextSession: RewardSession = {
          ...current,
          status: 'blocked',
          focusLossCount: current.focusLossCount + 1,
          antiCheatFlags: addUniqueFlag(current.antiCheatFlags, 'focus_lost'),
          claimMessage: 'Focus loss detected. Reward verification has been blocked.',
        };

        void persistSessionPatch({
          status: 'blocked',
          focusLossCount: nextSession.focusLossCount,
          antiCheatFlags: nextSession.antiCheatFlags,
        });

        return nextSession;
      });

      if (selectedCampaign.provider === 'self_hosted') {
        videoRef.current?.pause();
      }
    };

    const handleWindowFocus = () => {
      setWindowFocused(true);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [selectedCampaign.provider]);

  useEffect(() => {
    if (session.status !== 'playing') {
      return;
    }

    const intervalId = window.setInterval(() => {
      setSession((current): RewardSession => {
        if (current.status !== 'playing') {
          return current;
        }

        if (!pageVisible || !windowFocused) {
          return current;
        }

        const nextWatchSeconds = current.watchSeconds + 1;
        const requiredSeconds = Math.max(1, Math.ceil((selectedCampaign.durationSeconds * selectedCampaign.thresholdPercent) / 100));
        const expectedHeartbeats = Math.max(2, Math.floor(requiredSeconds / 15));
        const heartbeatCount = nextWatchSeconds > 0 && nextWatchSeconds % 15 === 0 ? current.heartbeatCount + 1 : current.heartbeatCount;
        const completionPercent = Math.min(100, Math.round((nextWatchSeconds / selectedCampaign.durationSeconds) * 100));
        const verified = nextWatchSeconds >= requiredSeconds && heartbeatCount >= expectedHeartbeats && current.antiCheatFlags.length === 0;
        const shouldSync = nextWatchSeconds % 15 === 0 || verified;
        const verifiedAt = verified && !current.verifiedAt ? new Date().toISOString() : current.verifiedAt;
        const claimableAt = verified && !current.claimAvailableAt ? new Date(Date.now() + selectedCampaign.rewardDelaySeconds * 1000).toISOString() : current.claimAvailableAt;

        if (shouldSync) {
          void persistSessionPatch({
            status: verified ? 'verified' : 'playing',
            watchSeconds: nextWatchSeconds,
            heartbeatCount,
            completionPercent,
            verifiedAt,
            claimableAt,
          });
        }

        return {
          ...current,
          watchSeconds: nextWatchSeconds,
          heartbeatCount,
          completionPercent,
          verifiedAt,
          claimAvailableAt: claimableAt,
          status: verified ? 'verified' : current.status,
          claimMessage: verified ? `Verification passed. Reward unlocks in ${selectedCampaign.rewardDelaySeconds} seconds.` : current.claimMessage,
        };
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [pageVisible, session.status, selectedCampaign.durationSeconds, selectedCampaign.rewardDelaySeconds, selectedCampaign.thresholdPercent, windowFocused]);

  const claimedCampaignIds = useMemo(() => new Set(history.filter((record) => record.status === 'claimed').map((record) => record.campaignId)), [history]);
  const alreadyClaimed = claimedCampaignIds.has(selectedCampaign.id);
  const frequencyLockUntil = useMemo(() => nextEligibleTime(history, selectedCampaign), [history, selectedCampaign]);
  const frequencyLockRemaining = frequencyLockUntil ? Math.max(0, Math.ceil((new Date(frequencyLockUntil).getTime() - clockTick) / 1000)) : 0;
  const rewardCountdown = session.claimAvailableAt ? Math.max(0, Math.ceil((new Date(session.claimAvailableAt).getTime() - clockTick) / 1000)) : 0;
  const canStartSession = !alreadyClaimed && frequencyLockRemaining === 0;
  const activeCampaignViewsToday = history.filter((record) => record.campaignId === selectedCampaign.id && record.status === 'claimed' && sameDay(record.completedAt, new Date().toISOString())).length;

  const analytics = useMemo(() => {
    const completedSessions = history.filter((record) => record.status === 'claimed');
    const suspiciousSessions = history.filter((record) => record.antiCheatFlags.length > 0);
    const totalWatchSeconds = history.reduce((sum, record) => sum + record.watchSeconds, 0);
    const totalHeartbeats = history.reduce((sum, record) => sum + record.heartbeatCount, 0);
    const averageCompletion = history.length ? Math.round(history.reduce((sum, record) => sum + record.completionPercent, 0) / history.length) : 0;
    const uniqueCampaignCount = new Set(history.map((record) => record.campaignId)).size;

    return {
      completedViews: completedSessions.length,
      uniqueCampaignCount,
      suspiciousSessions: suspiciousSessions.length,
      totalWatchSeconds,
      totalHeartbeats,
      totalPayout: completedSessions.reduce((sum, record) => sum + record.payout, 0),
      averageCompletion,
    };
  }, [history]);

  const handleStartSession = async () => {
    setClaimDenialMessage(null);

    if (!canStartSession) {
      setSession((current) => ({
        ...current,
        status: 'blocked',
        claimMessage: alreadyClaimed
          ? 'This campaign already has a unique rewarded view for your account.'
          : `Frequency lock active. Try again in ${formatDuration(frequencyLockRemaining)}.`,
      }));
      return;
    }

    if (!user?.id) {
      setSyncError('You must be signed in to start a rewarded video session.');
      return;
    }

    setSyncError(null);

    const campaignPayload: RewardVideoCampaignInput = {
      campaignKey: selectedCampaign.id,
      campaignTitle: selectedCampaign.title,
      provider: selectedCampaign.provider,
      videoUrl: selectedCampaign.videoUrl,
      rewardAmount: selectedCampaign.payout,
      currency: 'USD',
      xpReward: selectedCampaign.xpReward,
      rewardDelaySeconds: selectedCampaign.rewardDelaySeconds,
      thresholdPercent: selectedCampaign.thresholdPercent,
      frequencyMinutes: selectedCampaign.frequencyMinutes,
      maxViewsPerDay: selectedCampaign.maxViewsPerDay,
    };

    const startedAt = new Date().toISOString();

    try {
      const createdSession = await createRewardVideoSession(user.id, campaignPayload, createId('session'));
      setServerSessionId(createdSession.id);
      setSession({
        sessionId: createdSession.id,
        campaignId: selectedCampaign.id,
        status: 'playing',
        startedAt: createdSession.started_at ?? startedAt,
        verifiedAt: null,
        claimAvailableAt: null,
        watchSeconds: 0,
        heartbeatCount: 0,
        hiddenEvents: 0,
        focusLossCount: 0,
        seekViolations: 0,
        completionPercent: 0,
        antiCheatFlags: [],
        claimMessage: 'Session started. Keep the player active and in focus to stay eligible.',
      });

      setPageVisible(true);
      setWindowFocused(true);

      if (selectedCampaign.provider === 'self_hosted') {
        void videoRef.current?.play();
      }
    } catch {
      setSyncError('Unable to create the server-backed rewarded video session.');
    }
  };

  const handlePauseSession = () => {
    setSession((current): RewardSession => {
      if (current.status !== 'playing') {
        return current;
      }

      const nextSession: RewardSession = {
        ...current,
        status: 'paused',
        claimMessage: 'Session paused. Resume playback before the verification timer can continue.',
      };

      void persistSessionPatch({
        status: 'paused',
      });

      return nextSession;
    });

    if (selectedCampaign.provider === 'self_hosted') {
      videoRef.current?.pause();
    }
  };

  const handleResumeSession = () => {
    setSession((current): RewardSession => {
      if (current.status !== 'paused') {
        return current;
      }

      const nextSession: RewardSession = {
        ...current,
        status: 'playing',
        claimMessage: 'Session resumed. Verification is still in progress.',
      };

      void persistSessionPatch({
        status: 'playing',
      });

      return nextSession;
    });

    if (selectedCampaign.provider === 'self_hosted') {
      void videoRef.current?.play();
    }
  };

  const handleResetSession = () => {
    if (selectedCampaign.provider === 'self_hosted') {
      const videoElement = videoRef.current;

      if (videoElement) {
        videoElement.pause();
        videoElement.currentTime = 0;
      }
    }

    if (serverSessionId) {
      void persistSessionPatch({
        status: 'blocked',
      });
    }

    setServerSessionId(null);
    setClaimDenialMessage(null);
    setSession(createIdleSession(selectedCampaign, alreadyClaimed));
  };

  const handleSelfHostedTimeUpdate = () => {
    const videoElement = videoRef.current;

    if (!videoElement) {
      return;
    }

    setSession((current): RewardSession => {
      if (current.status !== 'playing' && current.status !== 'verified') {
        return current;
      }

      const nextWatchSeconds = Math.max(current.watchSeconds, Math.floor(videoElement.currentTime));
      const completionPercent = Math.min(100, Math.round((nextWatchSeconds / selectedCampaign.durationSeconds) * 100));
      const requiredSeconds = Math.max(1, Math.ceil((selectedCampaign.durationSeconds * selectedCampaign.thresholdPercent) / 100));
      const expectedHeartbeats = Math.max(2, Math.floor(requiredSeconds / 15));
      const heartbeatCount = nextWatchSeconds > 0 && nextWatchSeconds % 15 === 0 && nextWatchSeconds !== current.watchSeconds ? current.heartbeatCount + 1 : current.heartbeatCount;
      const verified = nextWatchSeconds >= requiredSeconds && heartbeatCount >= expectedHeartbeats && current.antiCheatFlags.length === 0;
      const verifiedAt = verified && !current.verifiedAt ? new Date().toISOString() : current.verifiedAt;
      const claimableAt = verified && !current.claimAvailableAt ? new Date(Date.now() + selectedCampaign.rewardDelaySeconds * 1000).toISOString() : current.claimAvailableAt;

      if (nextWatchSeconds % 15 === 0 || verified) {
        void persistSessionPatch({
          status: verified ? 'verified' : 'playing',
          watchSeconds: nextWatchSeconds,
          heartbeatCount,
          completionPercent,
          verifiedAt,
          claimableAt,
        });
      }

      return {
        ...current,
        watchSeconds: nextWatchSeconds,
        heartbeatCount,
        completionPercent,
        verifiedAt,
        claimAvailableAt: claimableAt,
        status: verified ? 'verified' : current.status,
        claimMessage: verified ? `Verification passed. Reward unlocks in ${selectedCampaign.rewardDelaySeconds} seconds.` : current.claimMessage,
      };
    });
  };

  const handleSelfHostedSeeking = () => {
    setSession((current): RewardSession => {
      if (current.status !== 'playing' && current.status !== 'verified') {
        return current;
      }

      const nextSession: RewardSession = {
        ...current,
        status: 'blocked',
        seekViolations: current.seekViolations + 1,
        antiCheatFlags: addUniqueFlag(current.antiCheatFlags, 'seek_attempt_detected'),
        claimMessage: 'Seek attempt detected. Reward verification has been blocked.',
      };

      void persistSessionPatch({
        status: 'blocked',
        seekViolations: nextSession.seekViolations,
        antiCheatFlags: nextSession.antiCheatFlags,
      });

      return nextSession;
    });

    if (selectedCampaign.provider === 'self_hosted') {
      videoRef.current?.pause();
    }
  };

  const handleSelfHostedEnded = () => {
    setSession((current): RewardSession => {
      const requiredSeconds = Math.max(1, Math.ceil((selectedCampaign.durationSeconds * selectedCampaign.thresholdPercent) / 100));
      const expectedHeartbeats = Math.max(2, Math.floor(requiredSeconds / 15));
      const verified = current.watchSeconds >= requiredSeconds && current.heartbeatCount >= expectedHeartbeats && current.antiCheatFlags.length === 0;

      if (!verified) {
        const nextSession: RewardSession = {
          ...current,
          status: 'blocked',
          claimMessage: 'Video ended before the reward criteria were satisfied.',
        };

        void persistSessionPatch({
          status: 'blocked',
        });

        return nextSession;
      }

      const nextSession: RewardSession = {
        ...current,
        status: 'verified',
        verifiedAt: current.verifiedAt ?? new Date().toISOString(),
        claimAvailableAt:
          current.claimAvailableAt ?? new Date(Date.now() + selectedCampaign.rewardDelaySeconds * 1000).toISOString(),
        claimMessage: `Verification passed. Reward unlocks in ${selectedCampaign.rewardDelaySeconds} seconds.`,
      };

      void persistSessionPatch({
        status: 'verified',
        verifiedAt: nextSession.verifiedAt,
        claimableAt: nextSession.claimAvailableAt,
      });

      return nextSession;
    });
  };

  const handleClaimReward = async () => {
    setClaimDenialMessage(null);

    if (!user) {
      setClaimDenialMessage('Sign in to claim rewards.');
      return;
    }

    if (alreadyClaimed) {
      setClaimDenialMessage('This campaign has already been rewarded for your account.');
      return;
    }

    if (session.status !== 'verified') {
      setClaimDenialMessage('Reward claim is still pending verification.');
      return;
    }

    if (rewardCountdown > 0) {
      setClaimDenialMessage(`Reward claim unlocks in ${rewardCountdown}s.`);
      return;
    }

    if (session.antiCheatFlags.length > 0) {
      setClaimDenialMessage(`Reward claim is blocked by anti-cheat flags: ${session.antiCheatFlags.join(', ')}.`);
      return;
    }

    if (!serverSessionId) {
      setClaimDenialMessage('No server-backed reward session is available for claim.');
      return;
    }

    const claimGuard = evaluateRewardVideoClaim({
      session: {
        id: serverSessionId,
        user_id: user.id,
        campaign_key: selectedCampaign.id,
        campaign_title: selectedCampaign.title,
        provider: selectedCampaign.provider,
        video_url: selectedCampaign.videoUrl,
        session_token: serverSessionId,
        status: session.status,
        started_at: session.startedAt,
        verified_at: session.verifiedAt,
        claimable_at: session.claimAvailableAt,
        claimed_at: null,
        watch_seconds: session.watchSeconds,
        heartbeat_count: session.heartbeatCount,
        hidden_events: session.hiddenEvents,
        focus_loss_count: session.focusLossCount,
        seek_violations: session.seekViolations,
        completion_percent: session.completionPercent,
        anti_cheat_flags: session.antiCheatFlags,
        reward_amount: selectedCampaign.payout,
        currency: 'USD',
        xp_reward: selectedCampaign.xpReward,
        reward_delay_seconds: selectedCampaign.rewardDelaySeconds,
        threshold_percent: selectedCampaign.thresholdPercent,
        frequency_minutes: selectedCampaign.frequencyMinutes,
        created_at: session.startedAt ?? new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      policy: {
        fraudThresholds: {
          ...defaultFraudThresholds,
          watchTimeMinutes: fraudWatchTimeMinutes,
        },
        rewardDelaySeconds: selectedCampaign.rewardDelaySeconds,
      },
    });

    if (!claimGuard.allowed) {
      setClaimDenialMessage(claimGuard.reason);
      return;
    }

    try {
      const claimResult = await claimRewardVideoSession(serverSessionId);
      setWalletBalance(claimResult.walletBalance);
      setSession((current) => ({
        ...current,
        status: 'claimed',
        claimMessage: `Reward paid: ${formatCurrency(claimResult.rewardAmount)} and ${selectedCampaign.xpReward} XP credited.`,
      }));

      if (user?.id) {
        const nextHistory = (await listRewardVideoSessions(user.id)).map(mapServerSessionToHistoryRecord);
        setHistory(nextHistory);
      }
    } catch {
      setClaimDenialMessage('Unable to claim the rewarded video payout from the server.');
    }
  };

  const providerPanels: Array<{ provider: VideoProvider; title: string; description: string }> = [
    {
      provider: 'self_hosted',
      title: 'Self-hosted + player',
      description: 'Direct video playback with native anti-seek and focus verification.',
    },
    {
      provider: 'youtube',
      title: 'YouTube + player',
      description: 'YouTube embed flow with reward gating and session verification controls.',
    },
    {
      provider: 'vimeo',
      title: 'Vimeo + player',
      description: 'Vimeo campaign playback with payout validation and fraud signal checks.',
    },
  ];

  const providerBadge = campaignLabel(selectedCampaign);
  const completedToday = history.filter((record) => record.campaignId === selectedCampaign.id && record.status === 'claimed' && sameDay(record.completedAt, new Date().toISOString())).length;

  if (authLoading) {
    return (
      <div className="space-y-6">
        <Card className="border border-foreground/10 bg-foreground/5 p-6">
          <p className="text-sm uppercase tracking-[0.24em] text-success">Tasks</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">Loading rewarded video sessions</h1>
          <p className="mt-2 text-muted">Fetching your profile before wiring the rewarded video system.</p>
        </Card>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="space-y-6">
        <Card className="border border-foreground/10 bg-foreground/5 p-6">
          <p className="text-sm uppercase tracking-[0.24em] text-success">Tasks</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">Sign in to view rewarded videos</h1>
          <p className="mt-2 text-muted">The advanced rewarded video flow is available to authenticated users only.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden border border-foreground/10 bg-gradient-to-br from-background via-surface to-background p-0 shadow-2xl shadow-black/40">
        <div className="grid gap-6 border-b border-foreground/10 bg-[radial-gradient(circle_at_top_right,_rgba(245,158,11,0.24),_transparent_36%),radial-gradient(circle_at_bottom_left,_rgba(16,185,129,0.18),_transparent_30%)] p-6 lg:grid-cols-[1.2fr_0.8fr] lg:p-8">
          <div className="space-y-4">
            <p className="text-xs uppercase tracking-[0.34em] text-warning">Advanced rewarded video system</p>
            <h1 className="text-4xl font-semibold tracking-tight text-[hsl(210_40%_96%)] md:text-5xl">Embedded video rewards with verification, anti-cheat checks, and analytics</h1>
            <p className="max-w-3xl text-sm leading-7 text-muted md:text-base">
              This flow supports self-hosted video, YouTube, and Vimeo playback. It tracks watch percentage, heartbeats, focus loss, tab switching, reward frequency,
              and unique-view payout history in the browser so the full verification path is visible.
            </p>
            <div className="flex flex-wrap gap-3 text-sm text-foreground">
              <span className="rounded-full border border-foreground/10 bg-foreground/5 px-3 py-1">Session tracking: {session.sessionId}</span>
              <span className="rounded-full border border-foreground/10 bg-foreground/5 px-3 py-1">Wallet balance: {formatCurrency(walletBalance)}</span>
              <span className="rounded-full border border-foreground/10 bg-foreground/5 px-3 py-1">Unique views: {history.length}</span>
            </div>
            {claimDenialMessage ? <p className="rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">{claimDenialMessage}</p> : null}
            {syncError ? <p className="rounded-2xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-error">{syncError}</p> : null}
            {serverHistoryLoading ? <p className="text-sm text-muted">Syncing rewarded video history from the server...</p> : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <div className="rounded-3xl border border-foreground/10 bg-foreground/5 p-4 backdrop-blur-sm">
              <p className="text-sm uppercase tracking-[0.24em] text-success">Live analytics</p>
              <p className="mt-3 text-3xl font-semibold text-[hsl(210_40%_96%)]">{formatCompactNumber(analytics.completedViews)}</p>
              <p className="mt-2 text-sm text-muted">Completed rewarded views</p>
            </div>
            <div className="rounded-3xl border border-foreground/10 bg-foreground/5 p-4 backdrop-blur-sm">
              <p className="text-sm uppercase tracking-[0.24em] text-info">Risk signals</p>
              <p className="mt-3 text-3xl font-semibold text-[hsl(210_40%_96%)]">{analytics.suspiciousSessions}</p>
              <p className="mt-2 text-sm text-muted">Flagged sessions and anti-cheat events</p>
            </div>
          </div>
        </div>

        <div className="grid gap-3 border-b border-foreground/10 bg-foreground/[0.02] p-4 md:grid-cols-3">
          <Link to="/app/wallet" className="rounded-2xl border border-foreground/10 bg-foreground/5 p-4 text-left transition hover:border-warning/50 hover:bg-warning/10">
            <p className="text-xs uppercase tracking-[0.24em] text-warning">Wallet</p>
            <p className="mt-2 text-lg font-semibold text-[hsl(210_40%_96%)]">Review earnings</p>
            <p className="mt-1 text-sm text-muted">Check your payout balance before you claim or transfer.</p>
          </Link>
          <Link to="/app/profile" className="rounded-2xl border border-foreground/10 bg-foreground/5 p-4 text-left transition hover:border-success/50 hover:bg-success/10">
            <p className="text-xs uppercase tracking-[0.24em] text-success">Profile</p>
            <p className="mt-2 text-lg font-semibold text-[hsl(210_40%_96%)]">Open account</p>
            <p className="mt-1 text-sm text-muted">Review referrals, notifications, and security settings.</p>
          </Link>
          <Link to="/app/gamification" className="rounded-2xl border border-foreground/10 bg-foreground/5 p-4 text-left transition hover:border-info/50 hover:bg-info/10">
            <p className="text-xs uppercase tracking-[0.24em] text-info">Leaderboard</p>
            <p className="mt-2 text-lg font-semibold text-[hsl(210_40%_96%)]">View ranking</p>
            <p className="mt-1 text-sm text-muted">See the seasonal progression system and active modules.</p>
          </Link>
        </div>

        <div className="grid gap-3 border-b border-foreground/10 bg-foreground/[0.02] p-4 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-2xl border border-foreground/10 bg-foreground/5 p-4">
            <p className="text-xs uppercase tracking-[0.24em] text-info">Session state</p>
            <h2 className="mt-2 text-2xl font-semibold text-[hsl(210_40%_96%)]">{selectedCampaign.title}</h2>
            <p className="mt-2 text-sm text-muted">{session.claimMessage}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-xl border border-foreground/10 bg-surface-elevated p-3">
                <p className="text-xs uppercase tracking-[0.2em] text-muted">Status</p>
                <p className="mt-2 text-lg font-semibold text-[hsl(210_40%_96%)]">{session.status}</p>
              </div>
              <div className="rounded-xl border border-foreground/10 bg-surface-elevated p-3">
                <p className="text-xs uppercase tracking-[0.2em] text-muted">Countdown</p>
                <p className="mt-2 text-lg font-semibold text-[hsl(210_40%_96%)]">{session.status === 'verified' ? `${rewardCountdown}s` : 'Locked'}</p>
              </div>
              <div className="rounded-xl border border-foreground/10 bg-surface-elevated p-3">
                <p className="text-xs uppercase tracking-[0.2em] text-muted">Focus</p>
                <p className="mt-2 text-lg font-semibold text-[hsl(210_40%_96%)]">{pageVisible && windowFocused ? 'Active' : 'Inactive'}</p>
              </div>
              <div className="rounded-xl border border-foreground/10 bg-surface-elevated p-3">
                <p className="text-xs uppercase tracking-[0.2em] text-muted">Claim</p>
                <p className="mt-2 text-lg font-semibold text-[hsl(210_40%_96%)]">{alreadyClaimed ? 'Done' : 'Pending'}</p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-foreground/10 bg-foreground/5 p-4">
            <p className="text-xs uppercase tracking-[0.24em] text-success">Quick actions</p>
            <h2 className="mt-2 text-2xl font-semibold text-[hsl(210_40%_96%)]">Resume the flow</h2>
            <p className="mt-2 text-sm text-muted">Use the primary session actions, or jump back to wallet and profile for follow-up work.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleStartSession}
                disabled={!canStartSession}
                className="rounded-full bg-warning px-4 py-2.5 text-sm font-semibold text-background transition hover:bg-warning/80 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Start
              </button>
              <button
                type="button"
                onClick={handlePauseSession}
                disabled={session.status !== 'playing'}
                className="rounded-full border border-foreground/10 bg-foreground/5 px-4 py-2.5 text-sm text-[hsl(210_40%_96%)] transition hover:border-foreground/20 hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Pause
              </button>
              <button
                type="button"
                onClick={handleResumeSession}
                disabled={session.status !== 'paused'}
                className="rounded-full border border-success/30 bg-success/10 px-4 py-2.5 text-sm text-success transition hover:bg-success/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={handleClaimReward}
                disabled={alreadyClaimed || session.status !== 'verified' || rewardCountdown > 0 || session.antiCheatFlags.length > 0}
                className="rounded-full border border-success/30 bg-success/10 px-4 py-2.5 text-sm text-success transition hover:bg-success/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Claim reward
              </button>
              <button
                type="button"
                onClick={handleResetSession}
                className="rounded-full border border-foreground/10 bg-foreground/5 px-4 py-2.5 text-sm text-foreground transition hover:border-foreground/20 hover:bg-foreground/10"
              >
                Reset
              </button>
            </div>
            <div className="mt-4 flex flex-wrap gap-3 text-sm">
              <Link to="/app/wallet" className="text-success hover:text-success">Open wallet →</Link>
              <Link to="/app/profile" className="text-success hover:text-success">Open profile →</Link>
              <Link to="/app/gamification" className="text-success hover:text-success">View leaderboard →</Link>
            </div>
          </div>
        </div>

        <div className="grid gap-3 border-b border-foreground/10 bg-foreground/[0.02] p-4 md:grid-cols-4">
          <div className="rounded-2xl border border-foreground/10 bg-foreground/5 p-4">
            <p className="text-xs uppercase tracking-[0.24em] text-muted">Wallet payout</p>
            <p className="mt-2 text-2xl font-semibold text-[hsl(210_40%_96%)]">{formatCurrency(analytics.totalPayout)}</p>
            <p className="mt-1 text-sm text-muted">Issued across {analytics.completedViews} paid sessions</p>
          </div>
          <div className="rounded-2xl border border-foreground/10 bg-foreground/5 p-4">
            <p className="text-xs uppercase tracking-[0.24em] text-muted">Watch time</p>
            <p className="mt-2 text-2xl font-semibold text-[hsl(210_40%_96%)]">{formatDuration(analytics.totalWatchSeconds)}</p>
            <p className="mt-1 text-sm text-muted">Tracked across all rewarded sessions</p>
          </div>
          <div className="rounded-2xl border border-foreground/10 bg-foreground/5 p-4">
            <p className="text-xs uppercase tracking-[0.24em] text-muted">Heartbeats</p>
            <p className="mt-2 text-2xl font-semibold text-[hsl(210_40%_96%)]">{analytics.totalHeartbeats}</p>
            <p className="mt-1 text-sm text-muted">Verification beacons captured during playback</p>
          </div>
          <div className="rounded-2xl border border-foreground/10 bg-foreground/5 p-4">
            <p className="text-xs uppercase tracking-[0.24em] text-muted">Average completion</p>
            <p className="mt-2 text-2xl font-semibold text-[hsl(210_40%_96%)]">{analytics.averageCompletion}%</p>
            <p className="mt-1 text-sm text-muted">Measured across recorded video sessions</p>
          </div>
        </div>
      </Card>

      <div
        role="tablist"
        aria-label="Tasks sections"
        className="flex flex-wrap gap-2"
        onKeyDown={(e) => {
          const tabs = ['play', 'providers', 'analytics'] as const;
          const idx = tabs.indexOf(activeTab);
          let next = idx;
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % tabs.length;
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + tabs.length) % tabs.length;
          else if (e.key === 'Home') next = 0;
          else if (e.key === 'End') next = tabs.length - 1;
          else return;
          e.preventDefault();
          const nextTab = tabs[next];
          setActiveTab(nextTab);
          document.getElementById(`tasks-${nextTab}-tab`)?.focus();
        }}
      >
        {(['play', 'providers', 'analytics'] as const).map((tab) => (
          <button
            key={tab}
            id={`tasks-${tab}-tab`}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            aria-controls={`tasks-${tab}-panel`}
            tabIndex={activeTab === tab ? 0 : -1}
            onClick={() => setActiveTab(tab)}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${activeTab === tab ? 'border-accent bg-accent text-accent-foreground' : 'border-foreground/10 bg-foreground/5 text-foreground hover:border-success/30'}`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {activeTab === 'play' ? (
      <div role="tabpanel" id="tasks-play-panel" aria-labelledby="tasks-play-tab" tabIndex={0} className="space-y-6">
        <Card className="border border-foreground/10 bg-foreground/5 p-5">
            <p className="text-xs uppercase tracking-[0.24em] text-info">Session controls</p>
            <h2 className="mt-2 text-2xl font-semibold text-foreground">Reward timer and claim flow</h2>
            <p className="mt-2 text-sm text-muted">The timer starts only while the session is active, focused, and visible.</p>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-foreground/10 bg-surface-elevated p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-muted">Watch percentage</p>
                <p className="mt-2 text-3xl font-semibold text-foreground">{session.completionPercent}%</p>
                <p className="mt-1 text-sm text-muted">{formatDuration(session.watchSeconds)} of {formatDuration(selectedCampaign.durationSeconds)}</p>
              </div>
              <div className="rounded-2xl border border-foreground/10 bg-surface-elevated p-4">
                <p className="text-xs uppercase tracking-[0.2em] text-muted">Reward timer</p>
                <p className="mt-2 text-3xl font-semibold text-foreground">{session.status === 'verified' ? `${rewardCountdown}s` : 'Locked'}</p>
                <p className="mt-1 text-sm text-muted">Payout unlocks after verification passes</p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleStartSession}
                disabled={!canStartSession}
                className="rounded-full bg-warning px-4 py-2.5 text-sm font-semibold text-background transition hover:bg-warning/80 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Start session
              </button>
              <button
                type="button"
                onClick={handlePauseSession}
                disabled={session.status !== 'playing'}
                className="rounded-full border border-foreground/10 bg-foreground/5 px-4 py-2.5 text-sm text-foreground transition hover:border-foreground/20 hover:bg-foreground/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Pause
              </button>
              <button
                type="button"
                onClick={handleResumeSession}
                disabled={session.status !== 'paused'}
                className="rounded-full border border-success/30 bg-success/10 px-4 py-2.5 text-sm text-success transition hover:bg-success/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={handleResetSession}
                className="rounded-full border border-foreground/10 bg-foreground/5 px-4 py-2.5 text-sm text-foreground transition hover:border-foreground/20 hover:bg-foreground/10"
              >
                Reset
              </button>
            </div>

            <div className="mt-4 rounded-2xl border border-foreground/10 bg-background/20 p-4 text-sm text-muted">
              <p className="font-medium text-foreground">Session status: {session.status}</p>
              <p className="mt-2">{session.claimMessage}</p>
              <p className="mt-2 text-muted">Claim availability: {session.claimAvailableAt ? formatShortTime(session.claimAvailableAt) : 'Waiting for verification'}</p>
              <p className="mt-2 text-muted">Focus state: {pageVisible && windowFocused ? 'active' : 'inactive'}</p>
              {claimDenialMessage ? <p className="mt-3 rounded-xl border border-warning/20 bg-warning/10 px-3 py-2 text-warning">{claimDenialMessage}</p> : null}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="rounded-full border border-foreground/10 bg-foreground/5 px-3 py-1 text-xs text-foreground">Today: {completedToday} completed view{completedToday === 1 ? '' : 's'}</span>
              <span className="rounded-full border border-foreground/10 bg-foreground/5 px-3 py-1 text-xs text-foreground">Frequency: every {selectedCampaign.frequencyMinutes} minutes</span>
              <span className="rounded-full border border-foreground/10 bg-foreground/5 px-3 py-1 text-xs text-foreground">Provider: {providerBadge}</span>
            </div>
        </Card>
      </div>
      ) : null}

      {activeTab === 'providers' ? (
      <div role="tabpanel" id="tasks-providers-panel" aria-labelledby="tasks-providers-tab" tabIndex={0} className="space-y-6">
        <Card className="border border-foreground/10 bg-foreground/5 p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-warning">Campaign queue</p>
              <h2 className="mt-2 text-2xl font-semibold text-foreground">Rewarded video inventory</h2>
              <p className="mt-2 text-sm text-muted">Each provider is grouped in its own collapsed panel with a horizontal player and verification details.</p>
            </div>
            <span className="rounded-full border border-foreground/10 bg-foreground/5 px-3 py-1 text-xs text-foreground">{selectedCampaign.maxViewsPerDay} view/day cap</span>
          </div>

          <div className="mt-5 space-y-3">
            {providerPanels.map((panel) => {
              const campaigns = videoCampaigns.filter((campaign) => campaign.provider === panel.provider);

              return (
                <details key={panel.provider} className="group rounded-3xl border border-foreground/10 bg-foreground/5" open={false}>
                  <summary className="cursor-pointer list-none rounded-3xl px-4 py-4 transition hover:bg-foreground/10">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs uppercase tracking-[0.24em] text-muted">Provider panel</p>
                        <h3 className="mt-2 text-lg font-semibold text-foreground">{panel.title}</h3>
                        <p className="mt-1 text-sm text-muted">{panel.description}</p>
                      </div>
                      <span className="rounded-full border border-foreground/10 bg-foreground/5 px-3 py-1 text-xs text-foreground group-open:hidden">Collapsed</span>
                      <span className="hidden rounded-full border border-warning/40 bg-warning/10 px-3 py-1 text-xs text-warning group-open:inline-flex">Expanded</span>
                    </div>
                  </summary>

                  <div className="border-t border-foreground/10 px-4 pb-4 pt-3">
                    <div className="space-y-4">
                      {campaigns.map((campaign) => {
                        const isSelected = campaign.id === selectedCampaign.id;
                        const campaignClaimed = claimedCampaignIds.has(campaign.id);

                        return (
                          <div
                            key={campaign.id}
                            className={`rounded-3xl border p-4 transition ${
                              isSelected ? 'border-warning/60 bg-warning/10 shadow-lg shadow-warning/10' : 'border-foreground/10 bg-surface-elevated'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-4">
                              <div>
                                <p className="text-xs uppercase tracking-[0.24em] text-muted">{campaignLabel(campaign)}</p>
                                <h4 className="mt-2 text-lg font-semibold text-foreground">{campaign.title}</h4>
                                <p className="mt-2 text-sm leading-6 text-muted">{campaign.description}</p>
                              </div>
                              <div className="flex flex-col items-end gap-2">
                                <span className={`rounded-full px-3 py-1 text-xs ${campaignClaimed ? 'bg-success/15 text-success' : 'bg-info/15 text-info'}`}>
                                  {campaignClaimed ? 'Unique view rewarded' : 'Available'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setSelectedCampaignId(campaign.id)}
                                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                                    isSelected
                                      ? 'border border-warning/40 bg-warning/10 text-warning'
                                      : 'border border-foreground/10 bg-foreground/5 text-foreground hover:border-foreground/20 hover:bg-foreground/10'
                                  }`}
                                >
                                  {isSelected ? 'Active campaign' : 'Use this campaign'}
                                </button>
                              </div>
                            </div>

                            <div className="mt-4 grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
                              <div className="overflow-hidden rounded-2xl border border-foreground/10 bg-black">
                                <div className="aspect-video w-full">
                                  {campaign.provider === 'self_hosted' ? (
                                    <video
                                      ref={isSelected ? videoRef : undefined}
                                      src={campaign.videoUrl}
                                      className="h-full w-full object-cover"
                                      controls={false}
                                      playsInline
                                      preload="metadata"
                                      onTimeUpdate={isSelected ? handleSelfHostedTimeUpdate : undefined}
                                      onSeeking={isSelected ? handleSelfHostedSeeking : undefined}
                                      onEnded={isSelected ? handleSelfHostedEnded : undefined}
                                      onPlay={
                                        isSelected
                                          ? () =>
                                              setSession((current) =>
                                                current.status === 'blocked' || current.status === 'claimed' ? current : { ...current, status: 'playing' },
                                              )
                                          : undefined
                                      }
                                      onPause={
                                        isSelected
                                          ? () =>
                                              setSession((current) =>
                                                current.status === 'playing' ? { ...current, status: 'paused', claimMessage: 'Playback paused from the HTML5 player.' } : current,
                                              )
                                          : undefined
                                      }
                                    />
                                  ) : (
                                    <iframe
                                      title={campaign.title}
                                      src={buildEmbedUrl(campaign)}
                                      className="h-full w-full border-0"
                                      allow="autoplay; encrypted-media; picture-in-picture"
                                      allowFullScreen
                                    />
                                  )}
                                </div>
                                <div className="border-t border-foreground/10 bg-surface-elevated p-3 text-sm text-muted">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span>{campaign.sourceLabel}</span>
                                    <span>{campaign.embedHint}</span>
                                  </div>
                                </div>
                              </div>

                              <div className="space-y-3 rounded-2xl border border-foreground/10 bg-surface-elevated p-4 text-sm text-muted">
                                <div className="rounded-2xl border border-foreground/10 bg-foreground/5 p-3">
                                  {campaign.verificationLabel}
                                </div>
                                <div className="rounded-2xl border border-foreground/10 bg-foreground/5 p-3">
                                  {campaign.antiCheatLabel}
                                </div>
                                <div className="grid gap-2 text-foreground sm:grid-cols-2">
                                  <span>Reward: {formatCurrency(campaign.payout)}</span>
                                  <span>Delay: {campaign.rewardDelaySeconds}s</span>
                                  <span>Threshold: {campaign.thresholdPercent}%</span>
                                  <span>Limit: {campaign.maxViewsPerDay}/day</span>
                                </div>
                                {!isSelected ? (
                                  <p className="rounded-xl border border-warning/20 bg-warning/10 px-3 py-2 text-xs text-warning">
                                    Tracking and claim controls follow the active campaign. Switch to this campaign to run a reward-eligible session.
                                  </p>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </details>
              );
            })}
          </div>
        </Card>
      </div>
      ) : null}

      {activeTab === 'analytics' ? (
      <div role="tabpanel" id="tasks-analytics-panel" aria-labelledby="tasks-analytics-tab" tabIndex={0} className="space-y-6">
        <Card className="border border-foreground/10 bg-foreground/5 p-5">
          <p className="text-xs uppercase tracking-[0.24em] text-warning">Audit trail</p>
          <h2 className="mt-2 text-2xl font-semibold text-foreground">Reward analytics and session history</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-foreground/10 bg-background/20 p-4">
              <p className="text-muted">Total payouts</p>
              <p className="mt-2 text-2xl font-semibold text-foreground">{analytics.completedViews}</p>
            </div>
            <div className="rounded-2xl border border-foreground/10 bg-background/20 p-4">
              <p className="text-muted">Unique campaigns</p>
              <p className="mt-2 text-2xl font-semibold text-foreground">{analytics.uniqueCampaignCount}</p>
            </div>
            <div className="rounded-2xl border border-foreground/10 bg-background/20 p-4">
              <p className="text-muted">Frequency lock</p>
              <p className="mt-2 text-2xl font-semibold text-foreground">{frequencyLockRemaining ? formatDuration(frequencyLockRemaining) : 'Open'}</p>
            </div>
            <div className="rounded-2xl border border-foreground/10 bg-background/20 p-4">
              <p className="text-muted">Today’s views</p>
              <p className="mt-2 text-2xl font-semibold text-foreground">{activeCampaignViewsToday}</p>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {history.length ? (
              history.map((record) => {
                const campaign = videoCampaigns.find((entry) => entry.id === record.campaignId);

                return (
                  <div key={record.sessionId} className="rounded-2xl border border-foreground/10 bg-surface-elevated p-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs uppercase tracking-[0.2em] text-muted">{campaign ? campaignLabel(campaign) : record.provider}</p>
                        <h3 className="mt-1 text-lg font-semibold text-foreground">{campaign?.title ?? 'Reward session'}</h3>
                      </div>
                      <div className="text-right text-sm text-muted">
                        <p>{formatCurrency(record.payout)} payout</p>
                        <p className="mt-1 text-muted">{formatDateTime(record.completedAt)}</p>
                      </div>
                    </div>
                    <div className="mt-4 grid gap-2 text-sm text-muted md:grid-cols-3">
                      <span>Completion: {record.completionPercent}%</span>
                      <span>Heartbeats: {record.heartbeatCount}</span>
                      <span>Anti-cheat flags: {record.antiCheatFlags.length}</span>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="rounded-2xl border border-dashed border-foreground/10 bg-background/20 p-6 text-sm text-muted">
                No rewarded video claims have been recorded yet. Start a session to generate a verifiable audit trail.
              </div>
            )}
          </div>
        </Card>

      </div>
      ) : null}
    </div>
  );
}
