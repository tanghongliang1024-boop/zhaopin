import type {Command,Domain,Entry,Features,Policy,Fields,Page,Services,ViewState,Workspace,PublicReads} from '../contracts';
export type {AdmissionInput,AdmissionOption,Match,AcademicDraft,JobOption,PublicReads} from '../contracts';
export interface FormContext {
  features:Features;policy:Policy;  svc:Services & PublicReads; view:ViewState; work:Partial<Record<Domain,Workspace>>;
  owner:string; page:Page; render():void; say(text:string,error?:boolean):void; login():void;
  write(domain:Domain,cmd:Command):Promise<boolean>; read(domain:Domain):Promise<boolean>;
  request(input:Record<string,unknown>):Promise<unknown>;
  active(owner:string):boolean; currentTicket():number;
  confirm(message:string):boolean; askLogin():string;
}
export interface Screen {render(c:FormContext):string;submit?(c:FormContext,kind:string,f:FormData):void|Promise<void>;click?(c:FormContext,act:string,id:string):void|Promise<void>;change?(c:FormContext,name:string,value:string):void;clear():void}
export const list=(obj:Fields,key:string):string[]=>Array.isArray(obj[key])?(obj[key] as unknown[]).filter((x):x is string=>typeof x==='string'):[];
export const human=(entry:Entry,key:string,otherwise='待核实')=>{const value=entry.data[key];return typeof value==='string'&&value||otherwise;};
