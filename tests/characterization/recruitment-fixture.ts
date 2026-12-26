import {readFileSync} from 'node:fs';
import {runInContext} from 'node:vm';
import {JSDOM, VirtualConsole} from 'jsdom';
import {onTestFinished, vi} from 'vitest';

const page = readFileSync('dist/index.html', 'utf8');
const initialTime = Date.parse('2026-12-15T10:00:00+08:00');

// Each test owns its document, storage, scripts and fixed Beijing clock.
// External script/resource loading is disabled. Never point this at a live service.
export function fixture(hash = '#positions') {
  const errors: Error[] = [];
  const console = new VirtualConsole();
  console.on('jsdomError', error => errors.push(error));
  const dom = new JSDOM(page, {
    url: 'https://fixture.invalid/' + hash, runScripts:'outside-only',
    pretendToBeVisual:true, virtualConsole:console,
  });
  const w = dom.window;
  const doc = w.document;
  const store = new Map<string,string>();
  const choices = {
    keys: () => [...store.keys()],
    getItem: (key:string) => store.get(key) ?? null,
    setItem: (key:string, value:string) => {store.set(key, value);},
    removeItem: (key:string) => {store.delete(key);},
  };
  let now = initialTime;
  Object.assign(w, {
    GaojiuChoices:choices, TextEncoder, checkJobUpdates:vi.fn(),
    CSS:{escape: (id:string) => {
      if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw Error('Unexpected fixture selector');
      return id;
    }},
  });
  w.Date = new Proxy(w.Date, {
    construct(target,args) { return Reflect.construct(target,args.length ? args : [now]); },
    apply(target) { return new target(now).toString(); },
  });
  w.Date.now = () => now;
  w.HTMLElement.prototype.scrollIntoView = vi.fn();
  w.HTMLDialogElement.prototype.showModal = function(){ this.open = true; };
  w.HTMLDialogElement.prototype.close = function(){
    this.open = false;
    this.dispatchEvent(new w.Event('close'));
  };
  // Avoid a navigation even when testing an external job link.
  w.addEventListener('click', event => {
    if (event.target instanceof w.Element && event.target.closest('a')) event.preventDefault();
  });
  onTestFinished(() => {
    w.close();
    if (errors.length) throw new AggregateError(errors, errors.map(e=>e.message).join(', '));
  });
  function load(...names:string[]) {
    for (const name of names) {
      runInContext(readFileSync('dist/'+name+'.js','utf8'), dom.getInternalVMContext(), {filename:name+'.js'});
    }
  }
  function get<T extends HTMLElement=HTMLElement>(selector:string) {
    const element = doc.querySelector<T>(selector);
    if (!element) throw new Error('Missing element '+selector);
    return element;
  }
  function button(text:string, parent='body') {
    const match = [...get(parent).querySelectorAll('button')].find(el => el.textContent.trim() === text);
    if (!match) throw Error('Missing button '+text);
    return match;
  }
  function field(selector:string, value:string, event='change') {
    const el=get<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector);
    el.value=value;
    if (el.value!==value) throw Error('Unavailable option '+selector+' '+value);
    el.dispatchEvent(new w.Event(event, {bubbles:true}));
  }
  function route(to:string) {
    w.history.replaceState(null,'',to);
    w.dispatchEvent(new w.HashChangeEvent('hashchange'));
  }
  function refresh(at:string) {
    now = Date.parse(at);
    doc.dispatchEvent(new w.Event('visibilitychange'));
  }
  function changed(keys:string[], ownerChanged=false) {
    doc.dispatchEvent(new w.CustomEvent('gaojiu:choices-changed',{detail:{keys,ownerChanged}}));
  }
  return {w,doc,get,load,store,choices,button,field,route,refresh,changed};
}

export const parent = '合成集团有限公司';
export const child = '合成子公司';
export const notices = [
  {company:parent, province:'湖南', name:'安达', ownership:'央企', industry:'能源',
    url:'https://example.test/notice',title:'集团校招公告',edition:'20261130-national',
    kind:'实习招聘',summary:'招聘流程包括现场笔试。', published:'2026-12-08',deadline:'2026-12-31'},
  {company:child, province:'湖北', name:'长江',ownership:'地方国企',industry:'通信',
    title:'子公司招聘主页',url:'https://example.test/directory',sourceIsDirectory:true,edition:'20261130-workbook'},
];
export const developer = {
  title:'Java 开发工程师', company:parent,unit:child+' · 研发部',batch:'2027届校招',kind:'校园招聘',
  location:'江西·南昌',workProvinces:['江西'],education:'本科及以上',major:'软件工程',
  source:'https://example.test/notice',applyUrl:'https://example.test/apply',attachment:'https://example.test/table',
  published:'2026-12-11',deadline:'2026-12-21',time:'17:00',legacyBookmarkKey:'dev',
};
export const tester = {
  title:'软件测试实习生',company:parent,unit:'测试部',batch:'冬季实习',kind:'实习招聘',
  location:'湖南·长沙',workProvinces:['湖南'],source:'https://example.test/test',
  published:'2026-12-10',deadline:'2026-12-15',time:'18:00',legacyBookmarkKey:'qa',
};

export function board(roles:object[]=[developer,tester],hash='#positions') {
  const f=fixture(hash);
  Object.assign(f.w,{RECRUITMENT:structuredClone(notices),POSITIONS:structuredClone(roles)});
  f.load('job-snapshot-client','eligibility','deadlines','tracker','compare','guidance','app');
  const titles=()=>[...f.doc.querySelectorAll('#cards .articlebtn')].map(b=>b.textContent);
  return {...f,titles};
}
