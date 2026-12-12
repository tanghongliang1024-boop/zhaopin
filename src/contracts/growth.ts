export type CareerId = 'software-development' | 'software-testing' | 'electrical-automation';
export type DiagnosisState = 'met' | 'gap' | 'unknown' | 'not_applicable';
export type TaskStatus = 'todo' | 'doing' | 'done' | 'dismissed';
export type EvidenceState = 'has' | 'lacks' | 'unknown' | 'not_applicable';
export interface Region { code: string; name: string; province: string; kind: 'city' | 'autonomous_prefecture' | 'direct_city' | 'forest_district'; aliases?: readonly string[] }
export interface Source { title: string; url: string; checkedAt: string; kind: 'official' | 'advisory' }
export interface Requirement { id: string; title: string; description: string; priority: number; source: Source; appliesTo?: readonly Profile['stage'][] }
export interface Career { id: CareerId; name: string; description: string; requirements: readonly Requirement[] }
export interface Catalog { version: string; regions: readonly Region[]; careers: readonly Career[] }
export interface Evidence { requirementId: string; state: EvidenceState; title: string; note: string; url: string; date: string }
export interface Goal { careerId: CareerId; regionCodes: string[] }
export interface Profile {
  stage: 'high-school' | 'university' | 'graduate';
  education: 'unknown' | 'college' | 'bachelor' | 'master' | 'doctor';
  major: string;
  term: string;
  goals: Goal[];
  travel: 'unknown' | 'yes' | 'no';
  shifts: 'unknown' | 'yes' | 'no';
  evidence: Evidence[];
  taskStates: Record<string, TaskStatus>;
  taskNotes: Record<string, string>;
}
export interface DiagnosisItem { careerId: CareerId; requirementId: string; title: string; state: DiagnosisState; explanation: string; source: Source }
export interface GrowthTask { id: string; careerId: CareerId; requirementId: string; title: string; reason: string; status: TaskStatus; kind: 'clarify' | 'practice'; source: Source }
export interface Assessment { catalogVersion: string; engineVersion: string; items: DiagnosisItem[]; tasks: GrowthTask[]; evaluatedAt: string }
export interface Snapshot { revision: number; savedAt: string; profile: Profile; assessment: Assessment }
export interface GrowthRecord { revision: number; deleted: boolean; current: Snapshot | null; history: Snapshot[] }
export interface GrowthRepository {
  read(): Promise<GrowthRecord>;
  save(profile: Profile, expectedRevision: number, privacyConsent?: boolean): Promise<GrowthRecord>;
  remove(expectedRevision: number): Promise<GrowthRecord>;
}
export interface GrowthService extends GrowthRepository {
  preview(profile: Profile): Assessment;
  validate(profile: unknown): Profile;
}
export interface AccountPort { ready(): Promise<unknown>; user(): {id: string; email?: string} | null; subscribe(fn: (user: {id: string; email?: string} | null) => void): (() => void) | void; signInUI(): void }
export function publicJobKey(id: string, batch?: string): string {
  return JSON.stringify([id, batch ?? '']);
}
export interface PublicJob {
  batch?: string;
  id: string; title: string; company: string; location: string; major: string;
  education: string; requirements: string; deadline: string; sourceUrl: string;
  publishedAt: string; careerIds: CareerId[];
  legacyHref?: string;
  verifiedAt?: string;
  version?: string;
  localRevision?: boolean;
  timing?: Readonly<{ deadlineAt?: string; deadlineTime?: string; opens?: string; sourceStatus?: string; closed?: boolean; archived?: boolean; timingNote?: string; sourceIsDirectory?: boolean }>;
}
export interface JobComparison {
  job: PublicJob;
  regionState: 'certain' | 'choice' | 'uncertain' | 'outside';
  matchedRegions: string[];
  status: 'open' | 'closed' | 'upcoming' | 'unknown';
  checks: {label: string; state: DiagnosisState; explanation: string}[];
}
export interface GrowthUIOptions { catalog: Catalog; service: GrowthService; account: AccountPort; jobs: () => PublicJob[]; compare: (profile: Profile, jobs: PublicJob[]) => JobComparison[]; now: () => Date }
