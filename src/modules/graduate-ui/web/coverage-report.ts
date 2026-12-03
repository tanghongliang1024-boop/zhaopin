import {careers,coverageCells,dataAsOf,priorityRegions,queryJobs} from '../../graduation/index';
import {esc} from './html';

export function coverageReport(at:string):string {
  const cells=coverageCells.filter(cell=>cell.cohort===2027);
  const complete=cells.filter(cell=>cell.state==='complete').length;
  const rows=careers.map(career=>{
    const entries=cells.filter(cell=>cell.careerId===career.id);
    const count=(state:string)=>entries.filter(cell=>cell.state===state).length;
    const result=queryJobs({at,careerId:career.id,cohort:2027});
    const closed=result.items.filter(i=>i.status==='closed'||i.status==='withdrawn').length;
    const unsure=result.items.filter(i=>i.status==='unknown').length;
    return `<tr><th scope="row">${esc(career.name)}</th><td>${count('complete')}/${entries.length}</td><td>${count('partial')}</td><td>${count('unavailable')}</td><td>${count('unreviewed')}</td><td>${result.openCount}</td><td>${closed}</td><td>${unsure}</td></tr>`;
  }).join('');
  return `<div data-coverage-report><h4>公开岗位覆盖 · 2027 届</h4><p>湘鄂赣 ${priorityRegions.length} 个优先地区，共 ${cells.length.toLocaleString('en-US')} 个职业与地区组合。已完成盘点 ${complete} 个，数据截至 ${esc(dataAsOf)}。</p>
  <div class="table-scroll" tabindex="0" aria-label="职业覆盖矩阵"><table><thead><tr><th>职业</th><th>完成 / 计划</th><th>部分盘点</th><th>暂不可读</th><th>尚未盘点</th><th>全国样本内当届可投</th><th>截止或撤岗</th><th>报名待核实</th></tr></thead><tbody>${rows}</tbody></table></div>
  <p>岗位数限本站收录的具体职位，同一职位跨职业行可重复出现。盘点未完成时，样本内零条仍表示市场覆盖未知。</p></div>`;
}
