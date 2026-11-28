import { env } from '../config/env';
import { Profile } from '../models/profile.model';
import type { IJobPost } from '../models/jobPost.model';
import { hardFilter, scoreMatch } from './score';

export interface Fit {
  fit: boolean;
  score: number;
  reasons: string[];
}

/** Does this job suit this person? Used when they add a link or file, before anything is drafted. */
export async function fitFor(userId: string, job: IJobPost): Promise<Fit> {
  const profile: any = await Profile.findOne({ userId });
  // No profile yet: nothing to judge against, so keep it rather than drop everything.
  if (!profile) return { fit: true, score: 0, reasons: [] };
  const filter = hardFilter(profile, job);
  const { score } = scoreMatch(profile, job);
  const reasons = [...filter.reasons];
  if (filter.pass && score < env.MATCH_THRESHOLD) reasons.push(`weak match for your profile (${Math.round(score * 100)}%)`);
  return { fit: reasons.length === 0, score, reasons };
}
