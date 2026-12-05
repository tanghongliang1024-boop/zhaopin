export function downloadChoiceComparison(rows:readonly (readonly unknown[])[],filename='高就-当前志愿方案比较.csv'){
  const cell=(value:unknown)=>{
    let text=String(value??'未知');
    if(/^[\s]*[=+@-]/.test(text))text="'"+text;
    return '"'+text.replace(/"/g,'""')+'"';
  };
  const text='\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
