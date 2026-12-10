/** One definition of "finished onboarding", derived from the profile itself, never from a client-settable flag. */
export function isProfileComplete(profile: any): boolean {
  // Completion is earned at POST /profile/verify. A partially filled draft is not complete even when it
  // already has a name/headline/skills; trusting those fields let the 9-step wizard be skipped.
  return !!(profile && (profile.isSetupCompleted === true || profile.setupCompleted === true || profile.status === 'verified'));
}
