type View=Pick<HTMLElement,'isConnected'>;
type Reader<T>={loading:()=>void;error:()=>void;success:(value:T)=>void};
export type HistoryQueries<T>={
  watch:(year:number,view:View,reader:Reader<T>)=>void;
  retry:(year:number)=>void;
};

// One instance per profile and data version. A failed year stays failed until a reader retries it.
// Adding a new card during an asynchronous reorder must not silently trigger another request.
export function historyQueries<T>(load:(year:number)=>Promise<T>,signal:AbortSignal):HistoryQueries<T>{
  const queries=new Map<number,Promise<T>>();
  const failed=new Map<number,Map<View,()=>void>>();
  function watch(year:number,view:View,reader:Reader<T>){
    function read(){
      if(signal.aborted)return;
      reader.loading();
      let query=queries.get(year);
      if(!query){query=load(year);queries.set(year,query)}
      query.then(value=>{
        if(!signal.aborted&&view.isConnected)reader.success(value);
      },()=>{
        if(signal.aborted||!view.isConnected)return;
        let listeners=failed.get(year);
        if(!listeners){listeners=new Map();failed.set(year,listeners)}
        for(const target of listeners.keys())if(!target.isConnected)listeners.delete(target);
        listeners.set(view,read);
        reader.error();
      });
    }
    read();
  }
  function retry(year:number){
    const listeners=failed.get(year);
    if(!listeners||signal.aborted)return;
    failed.delete(year);queries.delete(year);
    for(const [target,read] of listeners)if(target.isConnected)read();
  }
  return {watch,retry};
}
