import type { IJobPost } from '../models/jobPost.model';
import type { IProfile } from '../models/profile.model';

/**
 * "Can this person actually get this job?" from what the posting says about who may apply.
 * Deterministic and explainable: every rejection names the phrase it came from. Missing data never rejects.
 */

/** Regions a posting can be limited to, and the countries in each. Lower-case country names. */
const REGIONS: Record<string, string[]> = {
  us: ['united states', 'usa', 'us'],
  canada: ['canada'],
  uk: ['united kingdom', 'uk', 'england', 'scotland', 'wales', 'northern ireland', 'great britain'],
  eu: ['austria', 'belgium', 'bulgaria', 'croatia', 'cyprus', 'czech republic', 'czechia', 'denmark', 'estonia', 'finland', 'france', 'germany', 'greece', 'hungary', 'ireland', 'italy', 'latvia', 'lithuania', 'luxembourg', 'malta', 'netherlands', 'poland', 'portugal', 'romania', 'slovakia', 'slovenia', 'spain', 'sweden'],
  europe: ['united kingdom', 'uk', 'norway', 'switzerland', 'iceland', 'ukraine', 'serbia', 'austria', 'belgium', 'bulgaria', 'croatia', 'cyprus', 'czech republic', 'czechia', 'denmark', 'estonia', 'finland', 'france', 'germany', 'greece', 'hungary', 'ireland', 'italy', 'latvia', 'lithuania', 'luxembourg', 'malta', 'netherlands', 'poland', 'portugal', 'romania', 'slovakia', 'slovenia', 'spain', 'sweden'],
  latam: ['mexico', 'brazil', 'argentina', 'colombia', 'chile', 'peru', 'uruguay', 'costa rica', 'ecuador'],
  apac: ['india', 'australia', 'new zealand', 'singapore', 'philippines', 'indonesia', 'japan', 'south korea', 'vietnam', 'malaysia', 'pakistan', 'bangladesh'],
  africa: ['nigeria', 'kenya', 'south africa', 'ghana', 'egypt', 'morocco', 'rwanda', 'uganda', 'tanzania', 'ethiopia', 'senegal', 'ivory coast', "cote d'ivoire", 'cameroon', 'tunisia', 'zambia', 'zimbabwe'],
  australia: ['australia'],
  india: ['india'],
  nigeria: ['nigeria'],
  germany: ['germany'],
};
// EMEA covers Europe, the Middle East and Africa.
REGIONS.emea = [...REGIONS.europe, ...REGIONS.africa, 'united arab emirates', 'uae', 'saudi arabia', 'israel', 'turkey', 'qatar', 'egypt'];
REGIONS.americas = [...REGIONS.us, ...REGIONS.canada, ...REGIONS.latam];

const ALIASES: [RegExp, string][] = [
  [/\b(united states|u\.s\.a?\.?|usa|us|america)\b/, 'us'],
  [/\b(canada|canadian)\b/, 'canada'],
  [/\b(united kingdom|u\.k\.|uk|britain|british)\b/, 'uk'],
  [/\b(european union|eu)\b/, 'eu'],
  [/\b(europe|european)\b/, 'europe'],
  [/\bemea\b/, 'emea'],
  [/\b(latam|latin america|south america)\b/, 'latam'],
  [/\b(apac|asia[- ]pacific)\b/, 'apac'],
  [/\b(the americas|americas|north america)\b/, 'americas'],
  [/\b(africa|african)\b/, 'africa'],
  [/\baustralia\b/, 'australia'],
  [/\bindia\b/, 'india'],
  [/\bnigeria\b/, 'nigeria'],
  [/\bgermany\b/, 'germany'],
];

const OPEN_TO_ALL = /\b(work from anywhere|remote[- ]?(?:-|–)?\s*(?:worldwide|global|anywhere)|anywhere in the world|worldwide|globally remote|fully distributed)\b/i;

function regionsIn(phrase: string): string[] {
  const p = phrase.toLowerCase();
  return [...new Set(ALIASES.filter(([re]) => re.test(p)).map(([, r]) => r))];
}

export interface Restrictions {
  /** Only people in these regions may apply (empty = no limit found). */
  regions: string[];
  regionPhrase?: string;
  noSponsorship: boolean;
  sponsorshipPhrase?: string;
  /** Right to work required in these regions. */
  rightToWork: string[];
  rightToWorkPhrase?: string;
  minYears?: number;
}

/** What the posting says about who can apply. */
export function jobRestrictions(j: Pick<IJobPost, 'title' | 'location' | 'description'>): Restrictions {
  const text = `${j.title ?? ''}\n${j.location ?? ''}\n${j.description ?? ''}`.replace(/\s+/g, ' ');
  const r: Restrictions = { regions: [], noSponsorship: false, rightToWork: [] };

  if (!OPEN_TO_ALL.test(text)) {
    const patterns = [
      /\bremote\s*[\(\-–,:]\s*([a-z .,&/]{2,40}?)\s*(?:only|based)?\s*\)?(?=[\s.,;]|$)/gi,
      /\b([a-z .&]{2,30}?)\s*[-\s]only\b/gi,
      /\b(?:must|need to|required to)\s+(?:be\s+)?(?:based|located|living|reside|residing)\s+in\s+(?:the\s+)?([a-z .,&/]{2,40}?)(?=[\s.,;(]|$)/gi,
      /\b(?:open|available)\s+(?:only\s+)?to\s+(?:candidates|applicants|residents)\s+(?:based\s+|located\s+)?in\s+(?:the\s+)?([a-z .,&/]{2,40}?)(?=[\s.,;(]|$)/gi,
      /\b(?:candidates|applicants)\s+(?:must\s+be\s+)?(?:based|located)\s+in\s+(?:the\s+)?([a-z .,&/]{2,40}?)(?=[\s.,;(]|$)/gi,
      /\b(?:location|based in)\s*:\s*(?:remote\s*[-–(,]?\s*)?([a-z .,&/]{2,40}?)(?=[\s.;)]|$)/gi,
    ];
    for (const re of patterns) {
      for (const m of text.matchAll(re)) {
        const found = regionsIn(m[1]);
        if (found.length) {
          r.regions.push(...found);
          r.regionPhrase ??= m[0].trim().slice(0, 80);
        }
      }
    }
    r.regions = [...new Set(r.regions)];
  }

  const spon = text.match(/\b(?:no|not able to|unable to|cannot|can't|will not|won't|do not|don't|does not|doesn't)\s+(?:currently\s+)?(?:provide|offer|sponsor|support)?\s*(?:visa\s+|work\s+(?:visa|permit)\s+|employment\s+visa\s+)?sponsor(?:ship)?\b[^.]{0,60}/i);
  if (spon) {
    r.noSponsorship = true;
    r.sponsorshipPhrase = spon[0].trim().slice(0, 80);
  }

  for (const m of text.matchAll(/\b(?:right to work|authori[sz]ed to work|eligible to work|work authori[sz]ation)\s+(?:in|for)\s+(?:the\s+)?([a-z .&]{2,30}?)(?=[\s.,;(]|$)/gi)) {
    const found = regionsIn(m[1]);
    if (found.length) {
      r.rightToWork.push(...found);
      r.rightToWorkPhrase ??= m[0].trim().slice(0, 80);
    }
  }
  r.rightToWork = [...new Set(r.rightToWork)];

  const yrs = text.match(/\b(\d{1,2})\+?\s*(?:-\s*\d{1,2}\s*)?years?\s+(?:of\s+)?(?:professional\s+|relevant\s+|industry\s+|hands-on\s+)?experience/i);
  if (yrs) r.minYears = Number(yrs[1]);
  return r;
}

/** The person's country, from their address or their free-text location ("Lagos, Nigeria"). */
export function countryOf(p: Pick<IProfile, 'address' | 'location' | 'locations'>): string | null {
  const raw = (p.address as any)?.country || p.location || p.locations?.[0] || '';
  const s = String(raw).toLowerCase();
  if (!s) return null;
  for (const names of Object.values(REGIONS)) for (const n of names) if (new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(s)) return n;
  return s.split(',').pop()!.trim() || null;
}

const inRegion = (country: string, region: string) => (REGIONS[region] ?? []).includes(country);

/**
 * Hard limits only: region-locked jobs you are outside of, no sponsorship when you need it, and right to work
 * you don't have. Seniority and years lower the score instead (see yearsPenalty).
 */
export function eligibilityReasons(p: IProfile, j: IJobPost): string[] {
  const r = jobRestrictions(j);
  const country = countryOf(p);
  const out: string[] = [];
  if (country && r.regions.length && !r.regions.some((reg) => inRegion(country, reg))) {
    out.push(`only open to people in ${r.regions.map((x) => x.toUpperCase()).join('/')} ("${r.regionPhrase}")`);
  }
  if (r.noSponsorship && p.requiresSponsorship) out.push(`no visa sponsorship and you need it ("${r.sponsorshipPhrase}")`);
  if (country && r.rightToWork.length && !r.rightToWork.some((reg) => inRegion(country, reg)) && p.workAuthorization !== 'authorized') {
    out.push(`needs the right to work in ${r.rightToWork.map((x) => x.toUpperCase()).join('/')} ("${r.rightToWorkPhrase}")`);
  }
  // On-site somewhere else, and you won't move.
  if (country && j.remote === false && j.location && p.willingToRelocate === false) {
    const jc = countryOf({ location: j.location } as any);
    if (jc && jc !== country) out.push(`on-site in ${j.location} and you're not relocating`);
  }
  return out;
}

/** 0..1 multiplier when a posting asks for more years than you have (never a hard rejection). */
export function yearsPenalty(p: IProfile, j: IJobPost): number {
  const need = jobRestrictions(j).minYears;
  const have = p.yearsOfExperience;
  if (!need || have == null || have >= need) return 1;
  return Math.max(0.6, 1 - (need - have) * 0.08);
}
