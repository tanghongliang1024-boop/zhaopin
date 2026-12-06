import {careers,priorityRegions,atlasPublicOperations,queryAtlasJobs} from '../../career-atlas-v4';
import {esc} from './html';

export function coverageReport(at:string):string {
  const query={at,cohort:2027};
  const summary=atlasPublicOperations(query);
  const {items:records,asOf:dataAsOf}=queryAtlasJobs(query);
  const coverageHeaders='<th>完成 / 计划</th><th>部分盘点</th><th>暂不可读</th><th>尚未盘点</th>';
  const coverageCounts=(row:typeof summary.byCareer[number]|typeof summary.byRegion[number])=>
    `<td>${row.complete}/${row.planned}</td><td>${row.partial}</td><td>${row.unavailable}</td><td>${row.unreviewed}</td>`;
  const byCareer=summary.byCareer.map(row=>{
    const matches=records.filter(r=>r.job.careerIds.includes(row.careerId));
    const name=careers.find(c=>c.id===row.careerId)?.name??row.careerId;
    return `<tr><th scope="row">${esc(name)}</th>${coverageCounts(row)}
      <td>${matches.filter(r=>r.eligible).length}</td>
      <td>${matches.filter(r=>r.status==='closed'||r.status==='withdrawn').length}</td>
      <td>${matches.filter(r=>r.status==='unknown').length}</td></tr>`;
  }).join('');
  const byRegion=summary.byRegion.map(row=>{
    const name=priorityRegions.find(r=>r.code===row.regionCode)?.name??row.regionCode;
    return `<tr><th scope="row">${esc(name)}</th>${coverageCounts(row)}</tr>`;
  }).join('');
  return `<div data-coverage-report><h4>公开岗位覆盖 · 2027 届</h4>
  <p>湘鄂赣 ${priorityRegions.length} 个优先地区，共 ${summary.plannedCells.toLocaleString('en-US')} 个职业与地区组合。已完成盘点 ${summary.completeCells} 个，数据截至 ${esc(dataAsOf)}。</p>
  <p>全国样本内当届可投 ${summary.openJobs} 条，工作地未定位到具体地区 ${summary.unknownWorkplaceJobs} 条。</p>
  <div class="table-scroll" tabindex="0" aria-label="职业覆盖矩阵"><table data-career-coverage><thead><tr><th>职业</th>${coverageHeaders}<th>全国样本内当届可投</th><th>截止或撤岗</th><th>报名待核实</th></tr></thead><tbody>${byCareer}</tbody></table></div>
  <details><summary>按工作地区查看盘点进度</summary><div class="table-scroll" tabindex="0" aria-label="各地区盘点情况"><table data-region-coverage><thead><tr><th>地区</th>${coverageHeaders}</tr></thead><tbody>${byRegion}</tbody></table></div></details>
  <p>职位条数限本站收录的具体职位。同一职位可对应多个职业入口。盘点未完成时，样本内零条仍表示市场覆盖未知。</p></div>`;
}
