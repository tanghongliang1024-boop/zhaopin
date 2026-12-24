  type Choice = { id?: string; schoolId: string; majorId?: string; groupCode?: string };
  export function grouped(province: string, track: string): boolean {
    return ['湖南','湖北','江西'].includes(province) && track === '新高考选科';
  }
  export function subjectError(province: string, track: string, subjects: readonly string[]): string {
    if (!grouped(province, track)) return '';
    const first = subjects.filter(s => s === '物理' || s === '历史');
    const rest = new Set(subjects.filter(s => ['化学','生物','思想政治','地理'].includes(s)));
    if (first.length !== 1) return '首选科目请在物理和历史中选择 1 门';
    return rest.size === 2 && subjects.length === 3 ? '' : '再选科目请选择 2 门';
  }
  export function duplicate(list: readonly Choice[], next: Choice): boolean {
    return list.some(item => (!next.id || item.id !== next.id)
      && item.schoolId === next.schoolId && (item.majorId || '') === (next.majorId || '')
      && (item.groupCode || '').trim() === (next.groupCode || '').trim());
  }
  export function audit(list: readonly Choice[]) {
    return { schools: new Set(list.map(item => item.schoolId)).size,
      majorsPending: list.filter(item => !item.majorId).length,
      groupsPending: list.filter(item => !item.groupCode?.trim()).length };
  }
