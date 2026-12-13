-- The consent form grants title and contribution only. Minimize existing copies
-- without rewriting independent evidence, profile history or the job snapshot.
-- Bump optimistic versions only for changed rows so pre-upgrade reads cannot
-- overwrite the minimized workspace. Safe to re-run after deploying the worker.
do $cleanup$
declare
  ws record;
  section text;
  copy_path text[];
  updated_records jsonb;
  entries jsonb;
  item jsonb;
  source_copy jsonb;
  metadata jsonb;
  refs jsonb;
  proofs jsonb;
begin
  for ws in select owner,records from journey_private_v4.workspaces
            where records ? 'jobGrowth' or records @? '$.application[*].data.growthSource'
            order by owner for update loop
    updated_records := ws.records;
    foreach section in array array['jobGrowth','application'] loop
      if jsonb_typeof(ws.records->section) is distinct from 'array' then continue; end if;
      copy_path := case when section='application' then array['data','growthSource'] else array['data'] end;
      entries := '[]'::jsonb;
      for item in select value from jsonb_array_elements(ws.records->section) with ordinality order by ordinality loop
        source_copy := item #> copy_path;
        if jsonb_typeof(source_copy)='object' then
          select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) into metadata
            from jsonb_each(source_copy)
            where (key in ('profileId','profileVersion','careerId','directionId','grantedAt')
                    or (section='application' and key='grantId'))
              and jsonb_typeof(value) in ('string','number');

          select coalesce(jsonb_agg(jsonb_build_object('id',e->'id','version',e->'version') order by pos),'[]'::jsonb)
            into refs
            from jsonb_array_elements(case when jsonb_typeof(source_copy->'evidenceRefs')='array'
                                           then source_copy->'evidenceRefs' else '[]'::jsonb end) with ordinality as a(e,pos)
            where jsonb_typeof(e->'id')='string' and jsonb_typeof(e->'version')='number';

          select coalesce(jsonb_agg(jsonb_build_object('id',e->'id','version',e->'version',
                                                       'title',e->'title','contribution',e->'contribution') order by pos),'[]'::jsonb)
            into proofs
            from jsonb_array_elements(case when jsonb_typeof(source_copy->'evidence')='array'
                                           then source_copy->'evidence' else '[]'::jsonb end) with ordinality as a(e,pos)
            where jsonb_typeof(e->'title')='string' and jsonb_typeof(e->'contribution')='string'
              and refs @> jsonb_build_array(jsonb_build_object('id',e->'id','version',e->'version'));

          item := jsonb_set(item,copy_path,metadata||jsonb_build_object('evidenceRefs',refs,'evidence',proofs),false);
        elsif source_copy is not null then
          item := item #- copy_path;
        end if;
        entries := entries||jsonb_build_array(item);
      end loop;
      updated_records := jsonb_set(updated_records,array[section],entries,false);
    end loop;
    if updated_records is distinct from ws.records then
      update journey_private_v4.workspaces set records=updated_records,stamp=stamp+1,revision=revision+1
        where owner=ws.owner;
    end if;
  end loop;
end
$cleanup$;
