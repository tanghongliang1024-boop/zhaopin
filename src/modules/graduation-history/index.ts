interface TrackedRole {
  bookmarkKey: string;
  title: string;
  company: string;
  batch?: string;
}

interface LegacyTracker {
  missing(known: TrackedRole[]): TrackedRole[];
  get(role: TrackedRole): {stage: string} | null;
}

interface PublishedPosition {
  id: string;
  batch: string;
  legacyKeys?: readonly string[];
}

export function listLegacy(tracker: LegacyTracker, jobs: readonly PublishedPosition[]) {
  const aliases = new Map<string, PublishedPosition[]>();
  for (const job of jobs) {
    for (const key of job.legacyKeys ?? []) {
      const entries = aliases.get(key) ?? [];
      if (!entries.some(entry => entry.id === job.id && entry.batch === job.batch)) entries.push(job);
      aliases.set(key, entries);
    }
  }
  return tracker.missing([]).flatMap(role => {
    const record = tracker.get(role);
    if (!record) return [];
    const candidates = (aliases.get(role.bookmarkKey) ?? [])
      .filter(job => !role.batch || job.batch === role.batch)
      .map(job => ({jobId: job.id, batch: job.batch}));
    return [{key:role.bookmarkKey, title:role.title, company:role.company, stage:record.stage, candidates}];
  });
}
