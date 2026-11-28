import type { ApplicationDoc, Channel } from '../models/application.model';
import type { JobPostDoc } from '../models/jobPost.model';
import type { ProfileDoc } from '../models/profile.model';
import type { NeedsReason, TaskQuestion } from '../models/task.model';

/** Every adapter returns exactly one of: sent, needs_user, failed. */
export type AdapterResult =
  | { status: 'sent'; ref?: { messageId?: string; threadId?: string }; screenshotPath?: string; detail?: string }
  | { status: 'needs_user'; reason: NeedsReason; detail: string; questions?: TaskQuestion[]; payload?: Record<string, unknown>; /** Task already opened (live sessions); don't open another. */ taskId?: string }
  | { status: 'failed'; error: string; retryable: boolean }
  /** The user paused J.A.V.I or cancelled this application while it was being applied to. */
  | { status: 'stopped'; reason: 'paused' | 'cancelled'; detail: string };

export interface ApplyContext {
  userId: string;
  app: ApplicationDoc;
  job: JobPostDoc;
  profile: ProfileDoc;
  /** One-off answers the user gave for this specific application (e.g. salary). */
  extraAnswers: Record<string, string>;
}

export interface ChannelAdapter {
  channel: Channel;
  apply(ctx: ApplyContext): Promise<AdapterResult>;
}
