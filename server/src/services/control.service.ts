import { Application } from '../models/application.model';
import { Profile } from '../models/profile.model';

/**
 * Whether J.A.V.I must stop working on this application now: the user paused everything, or cancelled
 * this one (it is no longer 'approved'). Checked before sending and between steps of a live session.
 */
export async function stopReason(userId: string, applicationId: string): Promise<'paused' | 'cancelled' | null> {
  const [app, profile]: any[] = await Promise.all([
    Application.findById(applicationId).catch(() => null),
    Profile.findOne({ userId }).lean().catch(() => null),
  ]);
  if (profile?.rules?.paused) return 'paused';
  if (!app || app.status !== 'approved') return 'cancelled';
  return null;
}
