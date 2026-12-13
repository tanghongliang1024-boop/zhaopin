// Source IDs in the published admissions manifest with verified annotation conventions.
export const annotatedSources={
  centralSouth:'csu-plan',
  fujianEarlyPhysics:'pubfj-2024-2-document-000',
  fujianEarlyHistory:'pubfj-2024-5-document-000',
} as const;

export const fujianRegularPhysics2026='pubfj-2026-0-document-004';
export const fujianPhysics2026='pubfj-2026-0-document-001';
export const groupedFujian=new Set(['0-document-004','2-document-004','2-document-001','0-document-001','4-document-008','4-document-006']
  .map(id=>'pubfj-2026-'+id));
export const szuFujian=new Map([[2024,'pubfj-2024-2-document-001'],[2025,'pubfj-2025-0-document-004'],[2026,'pubfj-2026-0-document-004']]);

export const bnuFujian=new Map([[2024,'pubfj-2024-5-document-000'],[2025,'pubfj-2025-1-document-001'],[2026,'pubfj-2026-2-document-001']]);

// Several university undergraduate admissions tables omit a level on each row.
// Limit the fallback to the checked publication, school, year and admissions track.
export const undergraduateTables=new Map<string,readonly [string,readonly number[],readonly string[]]>([
  ['hust-plans',['华中科技大学',[2024,2025,2026],['中外合作办学','分类投档-医科','分类投档-理工','国家专项计划','新疆班','普通类','民族班','艺术类','高校专项计划']]],
  ['pubroot-bjtu',['北京交通大学',[2026],['威海中外(艺术)','普通类']]],
  ['pubroot-cumt',['中国矿业大学',[2024,2025,2026],['体育类','国家专项','普通类','高校专项']]],
  ['pubroot-ncepu',['华北电力大学',[2025,2026],['国家专项计划','普通类','高校专项计划']]],
  ['pubroot-shiep',['上海电力大学',[2024,2025],['秋季招生']]],
  ['pubroot-swjtu',['西南交通大学',[2024,2025,2026],['国家专项计划','普通类','艺考类','艺考类(统考)']]],
  ['pubroot-upc',['中国石油大学（华东）',[2026],['普通生','高校专项']]],
  ['pubuni-csust-plan',['长沙理工大学',[2024,2025,2026],['普通类','艺术类专业']]],
  ['pubuni-ncu-plan',['南昌大学',[2024,2025,2026],['中外合作办学','体育统考','国家专项计划','地方专项计划','普通类','苏区专项']]],
  ['pubuni-njust-plan',['南京理工大学',[2026],['内高班','国家专项','民族班','高校专项']]],
  ['pubuni-whut-plan',['武汉理工大学',[2026],['中外艺术类','普通类','航海类']]],
  ['root-whu-plan',['武汉大学',[2024,2025,2026],['中外合作办学','国家专项计划','普通类','高校专项计划']]]
]);
