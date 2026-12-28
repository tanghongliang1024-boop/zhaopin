// Dates are instants supplied by the caller. The school year starts on September 1 in China.
export function examYearChoices(nowMs: number): [value: string, label: string][] {
  const beijing = new Date(nowMs + 8 * 60 * 60 * 1000);
  if (!Number.isFinite(beijing.getTime())) throw new RangeError('无法识别学年日期');
  const seniorExamYear = beijing.getUTCFullYear() + (beijing.getUTCMonth() >= 8 ? 1 : 0);
  const choices: [string, string][] = ['高三', '高二', '高一'].map((grade, i) => {
    const year = String(seniorExamYear + i);
    return [year, grade + year + '年高考'];
  });
  // The original form first supported the 2026 exam. Keep stored exam years addressable.
  for (let year = seniorExamYear - 1; year >= 2026; year--) {
    choices.push([String(year), '往届' + year + '年高考']);
  }
  return choices;
}
