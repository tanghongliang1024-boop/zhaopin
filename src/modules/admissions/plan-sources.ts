// Source IDs in the published admissions manifest with verified annotation conventions.
export const annotatedSources={
  centralSouth:'csu-plan',
  fujianEarlyPhysics:'pubfj-2024-2-document-000',
  fujianEarlyHistory:'pubfj-2024-5-document-000',
} as const;

export const fujianPhysics2026='pubfj-2026-0-document-001';
export const groupedFujian=new Set(['0-document-004','2-document-004','2-document-001','0-document-001','4-document-008','4-document-006']
  .map(id=>'pubfj-2026-'+id));
export const szuFujian=new Map([[2024,'pubfj-2024-2-document-001'],[2025,'pubfj-2025-0-document-004'],[2026,'pubfj-2026-0-document-004']]);

export const bnuFujian=new Map([[2024,'pubfj-2024-5-document-000'],[2025,'pubfj-2025-1-document-001'],[2026,'pubfj-2026-2-document-001']]);
