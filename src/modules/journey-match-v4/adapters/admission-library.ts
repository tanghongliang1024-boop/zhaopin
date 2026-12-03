import {makeAdmissionOptions,type AdmissionInput,type AdmissionRecord,type AdmissionSource} from '../domain/admissions';
type Manifest={provinces:{province:string;files:{file:string;type:string;year:number}[]}[];sources:AdmissionSource[]};
export async function loadAdmissionOptions(input:AdmissionInput,fetcher:typeof fetch=fetch,baseUrl?:URL){
  const base=baseUrl??new URL('./admissions-db/',document.baseURI);
  const get=async(path:string)=>{
    const url=new URL(path,base);
    if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname)||url.search||url.hash)throw Error('招生数据路径无效');
    const response=await fetcher(url,{credentials:'omit'});if(!response.ok)throw Error('招生资料暂不可读取');return response.json();
  };
  const manifest=await get('manifest.json') as Manifest;
  const province=manifest.provinces.find(p=>p.province===input.province);
  if(!province)return [];
  const files=province.files.filter(p=>p.type==='plan'?p.year===input.year:(p.type==='admission'||p.type==='rank')&&p.year<input.year&&p.year>=input.year-5);
  const records:AdmissionRecord[]=[];
  for(let start=0;start<files.length;start+=6){
    const pages=await Promise.all(files.slice(start,start+6).map(f=>get(f.file)));
    for(const page of pages){if(!Array.isArray(page.records))throw Error('招生资料格式无法核对');for(const row of page.records)records.push(row);}
  }
  return makeAdmissionOptions(input,records,manifest.sources);
}
