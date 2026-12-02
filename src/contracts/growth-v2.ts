import type { CareerId, Catalog, DiagnosisState, EvidenceState, Goal, Profile, Source, TaskStatus } from './growth';

/** V2 is additive. The V1 contract and published migration remain unchanged. */
export type GrowthPhaseV2 = 'foundation' | 'project' | 'internship' | 'job-search';
export type TaskStatusV2 = TaskStatus | 'deferred';
export interface GrowthProfileV2 {
  stage: Profile['stage'];
  education: Profile['education'];
  major: string;
  goals: Goal[];
  travel: Profile['travel'];
  shifts: Profile['shifts'];
  phase: GrowthPhaseV2;
  /** Valid ISO dates or empty. Graduation may be future; if both exist it is after admission. */
  admissionDate: string;
  expectedGraduationDate: string;
  /** Self-reports are separate from evidence. not_applicable cannot override catalog applicability. */
  claims: Record<string, EvidenceState>;
}
export interface TaskTemplateV2 {
  /** Stable semantic ID, independent of the catalog release version. */
  id: string;
  careerId: CareerId;
  requirementId: string;
  phase: GrowthPhaseV2;
  title: string;
  description: string;
  priority: number;
  source: Source;
  appliesTo?: readonly Profile['stage'][];
}
export interface StagePathV2 { phase: GrowthPhaseV2; title: string; description: string; templateIds: string[] }
export interface CatalogReleaseV2 {
  schemaVersion: 2;
  version: string;
  engineVersion: string;
  status: 'published';
  publishedAt: string;
  /** catalog.version must equal this release's version; still exactly three careers and 42 regions. */
  catalog: Catalog;
  paths: StagePathV2[];
  taskTemplates: TaskTemplateV2[];
}
export interface CatalogSummaryV2 { version: string; engineVersion: string; publishedAt: string }
export interface SemesterPlanV2 {
  id: string; termKey: string; title: string; status: 'active' | 'archived';
  startsOn: string; endsOn: string; createdAt: string; updatedAt: string;
}
export interface PersistentTaskV2 {
  id: string; planId: string; templateKey: string; careerId: CareerId; requirementId: string;
  title: string; description: string; phase: GrowthPhaseV2; priority: number;
  status: TaskStatusV2; note: string; dueDate: string; carriedFromTaskId: string | null;
  origin: 'confirmed' | 'legacy'; catalogVersion: string; source: Source;
  createdAt: string; updatedAt: string;
}
export interface EvidenceLinkV2 { careerId: CareerId; requirementId: string }
export interface EvidenceInputV2 {
  kind: 'project' | 'course' | 'internship' | 'certificate' | 'other';
  title: string; description: string; contribution: string; verification: string;
  url: string; occurredOn: string; links: EvidenceLinkV2[];
}
export interface EvidenceItemV2 extends EvidenceInputV2 {
  id: string; createdAt: string; updatedAt: string;
  /** Provenance only; all student submissions remain unverified. */
  origin: 'student' | 'legacy'; verified: false;
}
export interface DiagnosisItemV2 {
  careerId: CareerId; requirementId: string; title: string; state: DiagnosisState;
  explanation: string; source: Source; evidenceIds: string[]; conflict: boolean; verified: false;
}
export interface TaskSuggestionV2 {
  templateKey: string; careerId: CareerId; requirementId: string; title: string;
  reason: string; priority: number; phase: GrowthPhaseV2; source: Source;
}
export interface AssessmentV2 {
  catalogVersion: string; engineVersion: string; evaluatedAt: string;
  items: DiagnosisItemV2[];
  /** Suggestions never become persistent tasks until task.confirm is explicitly submitted. */
  suggestions: TaskSuggestionV2[];
}
export interface FeedbackInputV2 {
  category: 'bug' | 'data' | 'suggestion'; message: string; clientVersion: string;
  publicRoute: string; publicJobId: string;
}
export interface FeedbackReportV2 extends FeedbackInputV2 {
  id: string; status: 'received' | 'processing' | 'resolved'; createdAt: string; updatedAt: string;
}
export interface GrowthWorkspaceV2 {
  apiVersion: 2; schemaVersion: 1 | 2; revision: number; deleted: boolean; needsUpgrade: boolean;
  profile: GrowthProfileV2 | null; assessment: AssessmentV2 | null;
  activePlanId: string | null; plans: SemesterPlanV2[];
  /** All persisted tasks, including archived plans; UI prioritizes five without removing others. */
  tasks: PersistentTaskV2[]; evidence: EvidenceItemV2[]; feedback: FeedbackReportV2[];
  catalog: CatalogReleaseV2 | null; availableCatalogs: CatalogSummaryV2[];
  /** For explicit V1 migration preview only; never imports admissions/resumes. */
  legacyProfile: Profile | null;
}
export type GrowthCommandV2 =
  | { type: 'upgrade'; profile: GrowthProfileV2; catalogVersion: string }
  | { type: 'profile.save'; profile: GrowthProfileV2 }
  | { type: 'plan.save'; id: string | null; termKey: string; title: string; status: 'active' | 'archived'; startsOn: string; endsOn: string }
  | { type: 'plan.select'; id: string | null }
  | { type: 'plan.delete'; id: string }
  | { type: 'task.confirm'; planId: string; templateKey: string }
  | { type: 'task.update'; id: string; status: TaskStatusV2; note: string; dueDate: string }
  | { type: 'task.carry'; id: string; targetPlanId: string }
  | { type: 'task.delete'; id: string }
  | { type: 'evidence.save'; id: string | null; evidence: EvidenceInputV2 }
  | { type: 'evidence.delete'; id: string }
  | { type: 'reassess'; catalogVersion: string }
  | { type: 'feedback.submit'; feedback: FeedbackInputV2 }
  | { type: 'delete' };
export interface GrowthMutationV2 {
  command: GrowthCommandV2; expectedRevision: number; commandId: string; privacyConsent: boolean;
}
export interface GrowthMutationResultV2 {
  workspace: GrowthWorkspaceV2; commandId: string; appliedRevision: number; replayed: boolean;
}
export interface HistoryItemV2 { revision: number; schemaVersion: 1 | 2; savedAt: string; eventType: string; catalogVersion: string }
export interface HistoryPageV2 { anchorRevision: number; items: HistoryItemV2[]; nextBeforeRevision: number | null }
export interface HistoryQueryV2 { anchorRevision: number | null; beforeRevision: number | null; limit: number }
/** A self-contained immutable event snapshot; schemaVersion 1 preserves the original V1 JSON. */
export interface GrowthSnapshotV2 { revision: number; schemaVersion: 1 | 2; savedAt: string; eventType: string; snapshot: unknown }
export interface GrowthRepositoryV2 {
  read(): Promise<GrowthWorkspaceV2>;
  mutate(input: GrowthMutationV2): Promise<GrowthMutationResultV2>;
  listHistory(input: HistoryQueryV2): Promise<HistoryPageV2>;
  getSnapshot(revision: number): Promise<GrowthSnapshotV2>;
}
export type GrowthErrorCodeV2 = 'validation' | 'session' | 'conflict' | 'consent' | 'upgrade_required' | 'limit' | 'not_found' | 'network';

/** RPC mapping (all POST; owner inferred from authenticated JWT):
 * read_growth_v2({})
 * mutate_growth_v2({p_command,p_expected_revision,p_command_id,p_privacy_consent})
 * list_growth_history_v2({p_anchor_revision:null|number,p_before_revision:null|number,p_limit:20})
 * get_growth_snapshot_v2({p_revision})
 * Mutations return GrowthMutationResultV2; all reads are non-mutating.
 * Every non-delete mutation requires explicit current privacy consent. A schema-1
 * user must submit upgrade explicitly; no read or unrelated command upgrades data.
 */
