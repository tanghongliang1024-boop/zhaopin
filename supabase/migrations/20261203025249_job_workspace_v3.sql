-- Private writes are available only through owner-scoped RPCs. Public function
-- wrappers run as invoker; no client role may read or update the underlying rows.
create schema job_private;
revoke all on schema job_private from public, anon, authenticated;
grant usage on schema job_private to authenticated;
create table job_private.postings (
  job_id text not null, batch text not null, version text not null,
  published_at timestamptz not null, terms jsonb not null check(jsonb_typeof(terms)='object'),
  primary key(job_id,batch,version), unique(job_id,batch,published_at)
);
create table job_private.owners (
  user_id uuid primary key references auth.users on delete cascade,
  revision bigint not null default 0, first_intent text, growth_link jsonb,
  stats_consent boolean not null default false, outcome jsonb
);
create table job_private.applications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references job_private.owners on delete cascade,
  job_id text not null, batch text not null, attempt integer not null,
  stage text not null default '待投递' check(stage in('待投递','已投递','笔试','面试','已获录用','已结束')),
  reason text, interview_at text, application_intent text, snapshot jsonb,
  unique(user_id,job_id,batch,attempt)
);
create table job_private.receipts (
  user_id uuid not null references job_private.owners on delete cascade,
  command_id uuid not null, digest bytea not null, view_event boolean not null, primary key(user_id,command_id)
);
create table job_private.legacy_links (
  user_id uuid not null references job_private.owners on delete cascade, legacy_key text not null,
  app_id uuid not null references job_private.applications on delete cascade, primary key(user_id,legacy_key)
);
create table job_private.events (
  user_id uuid not null references job_private.owners on delete cascade, command_id uuid not null,
  kind text not null check(kind in('view','add','interview','outcome')), seen_at timestamptz not null,
  job_id text,batch text,career text,region text,external boolean not null default false,
  primary key(user_id,command_id,kind)
);
create index job_events_window on job_private.events(kind,seen_at,user_id);
create table job_private.operators (user_id uuid primary key references auth.users on delete cascade);
create table job_private.posting_reviews (
  review_id bigint generated always as identity primary key, job_id text not null, batch text not null,
  version text not null, reviewed_at timestamptz not null, incorrect boolean not null,
  source_url text, review_note text
);
create index job_reviews_month on job_private.posting_reviews(reviewed_at);
create table job_private.release_flags(singleton boolean primary key check(singleton),writes_enabled boolean not null);
insert into job_private.release_flags values(true,true);
create table job_private.report_history(month date primary key, published jsonb not null);
do $tables$ declare t text; begin
  foreach t in array array['postings','owners','applications','receipts','legacy_links','events','operators','posting_reviews','release_flags','report_history'] loop
    execute format('alter table job_private.%I enable row level security',t);
    execute format('revoke all on job_private.%I from public,anon,authenticated',t);
  end loop;
end $tables$;

create function job_private.workspace() returns jsonb language sql stable security definer set search_path='' as $$
  with caller as (select growth_private.require_user() uid)
  select jsonb_build_object('revision',coalesce(o.revision,0),'firstIntent',o.first_intent,
    'growthLink',o.growth_link,'statsConsent',coalesce(o.stats_consent,false),'outcome',o.outcome,
    'applications',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'jobId',a.job_id,'batch',a.batch,'attempt',a.attempt,'stage',a.stage,
      'reason',a.reason,'interviewAt',a.interview_at,'applicationIntent',a.application_intent,'snapshot',a.snapshot)
      order by a.job_id,a.batch,a.attempt) from job_private.applications a where a.user_id=caller.uid),'[]'::jsonb))
  from caller left join job_private.owners o on o.user_id=caller.uid;
$$;
create function public.read_job_workspace_v3() returns jsonb language sql stable security invoker set search_path='' as $$
  select job_private.workspace();
$$;

create function job_private.scrub_link(uid uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
  update job_private.owners set growth_link=null,revision=revision+1 where user_id=uid and
    (growth_link is not null or exists(select 1 from job_private.applications where user_id=uid and snapshot->'growthLink' is not null));
  update job_private.applications set snapshot=snapshot-'growthLink'||'{"growthRevoked":true}'::jsonb
    where user_id=uid and snapshot ? 'growthLink';
end $$;
create function job_private.on_profile_deleted() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.deleted and not old.deleted then perform job_private.scrub_link(new.user_id); end if;
  return new;
end $$;
create trigger scrub_v3_growth after update of deleted on growth_private.profiles
  for each row execute function job_private.on_profile_deleted();

create function job_private.mutate(p_command_id uuid,p_expected_revision bigint,p_command jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=growth_private.require_user();
  op text:=p_command->>'type'; allowed text[]; k text;
  account job_private.owners; app job_private.applications; job job_private.postings;
  command_hash bytea:=sha256(convert_to(p_command::text,'UTF8')); prior_hash bytea;
  jobid text:=p_command->>'jobId'; batch_id text:=p_command->>'batch'; stage_name text:=p_command->>'stage';
  instant timestamptz:=clock_timestamp(); event_kind text; linked jsonb; legacy jsonb; old_id uuid;
  destination jsonb; name text; frozen jsonb; revision_before bigint;
begin
  if p_command_id is null or p_expected_revision is null or p_expected_revision<0 or jsonb_typeof(p_command) is distinct from 'object'
    or octet_length(p_command::text)>16000 then raise exception 'Invalid command' using errcode='22023'; end if;
  allowed:=case op
    when 'application.add' then array['jobId','batch','again']
    when 'legacy.link' then array['jobId','batch','legacyKey']
    when 'application.update' then array['id','stage','reason','intent','interviewAt','confirmCurrent','version']
    when 'consent.stats' then array['enabled']
    when 'consent.growth' then array['enabled','revision','careerId']
    when 'intent.save' then array['region']
    when 'outcome.save' then array['status','workRegion','month','source','applicationId','employer']
    when 'outcome.withdraw' then array[]::text[]
    when 'job.view' then array['jobId','batch']
    end;
  if allowed is null or p_command-array_append(allowed,'type')<>'{}' then raise exception 'Invalid command fields' using errcode='22023'; end if;
  foreach k in array array['jobId','batch','stage','version','reason','intent','interviewAt','region','workRegion','month','source','employer','status','careerId','legacyKey'] loop
    if p_command ? k then perform growth_private.assert_text(p_command->k,case k when 'reason' then 1200 when 'legacyKey' then 2300 when 'jobId' then 1200 else 240 end); end if;
  end loop;
  foreach k in array array['enabled','again','confirmCurrent'] loop
    if p_command ? k and jsonb_typeof(p_command->k)<>'boolean' then raise exception 'Expected boolean' using errcode='22023'; end if;
  end loop;
  if not (select writes_enabled from job_private.release_flags) and op not in ('outcome.withdraw')
    and not (op in ('consent.stats','consent.growth') and coalesce(p_command->'enabled'='false'::jsonb,false)) then
    raise exception 'Writes paused' using errcode='PT503'; end if;
  if op='job.view' and not exists(select 1 from job_private.owners where user_id=uid and stats_consent) then
    return job_private.workspace();
  end if;
  -- Acquire growth ownership first, matching the order of profile deletion.
  if op='consent.growth' and p_command->'enabled' is distinct from 'false'::jsonb then
    if jsonb_typeof(p_command->'revision') is distinct from 'number' or coalesce(p_command->>'careerId','')='' then
      raise exception 'Select a growth target and revision' using errcode='22023'; end if;
    perform 1 from growth_private.profiles p where p.user_id=uid and not p.deleted for share;
    if not found then raise exception 'Growth profile unavailable' using errcode='22023'; end if;
    select case v.schema_version when 1 then v.snapshot#>'{profile,goals}' when 2 then v.snapshot#>'{workspace,profile,goals}' end
      into linked from growth_private.versions v where v.user_id=uid and v.revision=(p_command->>'revision')::bigint;
    if not exists(select 1 from jsonb_array_elements(linked) goal where goal->>'careerId'=p_command->>'careerId') then
      raise exception 'Unknown growth target or version' using errcode='22023'; end if;
    linked:=jsonb_build_object('revision',(p_command->>'revision')::bigint,'careerId',p_command->>'careerId');
  end if;
  insert into job_private.owners(user_id) values(uid) on conflict do nothing;
  select * into strict account from job_private.owners where user_id=uid for update;
  revision_before:=account.revision;
  select digest into prior_hash from job_private.receipts where user_id=uid and command_id=p_command_id;
  if found then
    if prior_hash<>command_hash then raise exception 'Command ID reused' using errcode='PT409'; end if;
    return job_private.workspace();
  end if;
  if op in ('application.add','legacy.link','job.view') then
    select * into job from job_private.postings where job_id=jobid and batch=batch_id and published_at<=instant order by published_at desc limit 1;
    if not found then raise exception 'Unknown published job' using errcode='22023'; end if;
    select * into app from job_private.applications where user_id=uid and job_id=jobid and batch=batch_id order by attempt desc limit 1;
  end if;
  if account.revision<>p_expected_revision and not (op='application.add' and app.id is not null and not coalesce((p_command->>'again')::boolean,false)) then
    raise exception 'Reload workspace before retrying' using errcode='PT409'; end if;
  if op in ('application.add','legacy.link') then
    if op='legacy.link' then
      select value into legacy from public.gaojiu_choices where user_id=uid and choice_key='xiangqi:application:1:'||(p_command->>'legacyKey');
      if legacy->>'stage' is null or legacy->>'stage' not in ('待投递','已投递','笔试','面试','已获录用','已结束') then raise exception 'Unknown legacy application' using errcode='22023'; end if;
      if not coalesce(job.terms->'legacyKeys' ? (p_command->>'legacyKey'),false)
        or nullif(legacy#>>'{job,batch}','') is not null and legacy#>>'{job,batch}' <> job.batch then
        raise exception 'Legacy job requires identity review' using errcode='22023'; end if;
      select app_id into old_id from job_private.legacy_links where user_id=uid and legacy_key=p_command->>'legacyKey';
      if old_id is not null and not exists(select 1 from job_private.applications where user_id=uid and id=old_id and job_id=jobid and batch=batch_id) then raise exception 'Already linked' using errcode='PT409'; end if;
    end if;
    if app.id is null or p_command->'again'='true' then
      insert into job_private.applications(user_id,job_id,batch,attempt,stage,interview_at,snapshot)
      values(uid,jobid,batch_id,coalesce(app.attempt,0)+1,coalesce(legacy->>'stage','待投递'),left(legacy->>'interviewAt',40),
        case when legacy->>'stage'<>'待投递' then jsonb_build_object('applicationTermsRetained',false,'version',job.version,'terms',job.terms,'ruleVersion','3.0') end)
      returning * into app;
      event_kind:='add';
    end if;
    if op='legacy.link' and old_id is null then insert into job_private.legacy_links values(uid,p_command->>'legacyKey',app.id); end if;
  elsif op='application.update' then
    select * into app from job_private.applications where id=growth_private.v2_uuid(p_command->'id') and user_id=uid;
    if not found then raise exception 'Unknown application' using errcode='PT404'; end if;
    if not (p_command ? 'stage') or stage_name not in ('待投递','已投递','笔试','面试','已获录用','已结束') then raise exception 'Invalid stage' using errcode='22023'; end if;
    if coalesce(p_command->>'interviewAt','')<>'' then
      if p_command->>'interviewAt' !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$' then raise exception 'Invalid interview date' using errcode='22023'; end if;
      perform (p_command->>'interviewAt')::timestamp;
    end if;
    select * into strict job from job_private.postings where job_id=app.job_id and batch=app.batch and published_at<=instant order by published_at desc limit 1;
    if stage_name='面试' and app.stage<>'面试' then event_kind:='interview'; end if;
    if app.snapshot is null and stage_name<>'待投递' then
      if p_command->'confirmCurrent'='true'::jsonb and p_command->>'version' is distinct from job.version then raise exception 'Job version changed' using errcode='PT409'; end if;
      frozen:=jsonb_strip_nulls(jsonb_build_object('terms',job.terms,'version',job.version,'confirmedAt',instant,'ruleVersion','3.0',
        'reason',coalesce(p_command->>'reason',app.reason),'intent',p_command->>'intent',
        'applicationTermsRetained',stage_name='已投递' and coalesce((p_command->>'confirmCurrent')::boolean,false),
        'growthLink',case when job.terms->'careerIds' ? (account.growth_link->>'careerId') then account.growth_link end));
    end if;
    update job_private.applications set stage=stage_name,reason=coalesce(p_command->>'reason',reason),
      interview_at=coalesce(p_command->>'interviewAt',interview_at),
      application_intent=case when frozen is not null then p_command->>'intent' else application_intent end,
      snapshot=case when p_command->>'reason'='' then coalesce(snapshot,frozen)-'reason' else coalesce(snapshot,frozen) end where id=app.id;
  elsif op='consent.growth' then
    if p_command->'enabled'='false'::jsonb then perform job_private.scrub_link(uid);
    else update job_private.owners set growth_link=linked where user_id=uid; end if;
  elsif op='intent.save' then
    if coalesce(trim(p_command->>'region'),'')='' then raise exception 'Region required' using errcode='22023'; end if;
    update job_private.owners set first_intent=coalesce(first_intent,p_command->>'region') where user_id=uid;
  elsif op='consent.stats' then
    if not (p_command ? 'enabled') then raise exception 'Consent required' using errcode='22023'; end if;
    update job_private.owners set stats_consent=(p_command->>'enabled')::boolean where user_id=uid;
    if p_command->'enabled'='false'::jsonb then
      delete from job_private.events where user_id=uid;
      delete from job_private.receipts where user_id=uid and view_event;
    end if;
  elsif op='outcome.save' then
    if not (p_command ? 'status') or p_command->>'status' not in ('employed','seeking','other') then raise exception 'Invalid outcome' using errcode='22023'; end if;
    destination:=p_command-'type';
    if destination->>'status'<>'employed' and destination-'status'<>'{}' then raise exception 'Employment details require employment' using errcode='22023'; end if;
    if destination ? 'month' and destination->>'month' !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then raise exception 'Invalid month' using errcode='22023'; end if;
    if destination ? 'source' and destination->>'source' not in ('internal','external') then raise exception 'Invalid source' using errcode='22023'; end if;
    if destination ? 'applicationId' then
      if destination->>'source'='external' or not exists(select 1 from job_private.applications where id=growth_private.v2_uuid(destination->'applicationId') and user_id=uid) then raise exception 'Unknown application' using errcode='22023'; end if;
    end if;
    update job_private.owners set outcome=destination where user_id=uid;
    update job_private.events set external=coalesce(destination->>'source'='external',false) where user_id=uid and kind='outcome';
    -- Different consented saves can fall on opposite sides of an interview.
    -- Keep their times, deduplicate people within cohorts, and purge together.
    event_kind:='outcome';
  elsif op='outcome.withdraw' then
    update job_private.owners set outcome=null where user_id=uid;
    delete from job_private.events where user_id=uid and kind='outcome';
  elsif op='job.view' then event_kind:='view';
  end if;
  if account.stats_consent and event_kind is not null then
    insert into job_private.events(user_id,command_id,kind,seen_at,job_id,batch,career,region,external)
    values(uid,p_command_id,event_kind,instant,job.job_id,job.batch,job.terms#>>'{careerIds,0}',
      case when jsonb_array_length(job.terms->'regionCodes')=1 then job.terms#>>'{regionCodes,0}' end,
      coalesce(destination->>'source'='external',false));
  end if;
  if op not in ('job.view','application.add') or event_kind='add' then
    update job_private.owners set revision=revision_before+1 where user_id=uid;
  end if;
  insert into job_private.receipts values(uid,p_command_id,command_hash,op='job.view');
  return job_private.workspace();
end $$;
create function public.mutate_job_workspace_v3(p_command_id uuid,p_expected_revision bigint,p_command jsonb)
returns jsonb language sql security invoker set search_path='' as $$
  select job_private.mutate(p_command_id,p_expected_revision,p_command);
$$;
revoke all on all functions in schema job_private from public,anon,authenticated;
grant execute on function job_private.workspace(),job_private.mutate(uuid,bigint,jsonb) to authenticated;
revoke all on function public.read_job_workspace_v3(), public.mutate_job_workspace_v3(uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.read_job_workspace_v3(), public.mutate_job_workspace_v3(uuid,bigint,jsonb) to authenticated;

-- The legacy serializer only carries its existing tracker shape. Validate it
-- on the table so the old RPC and its direct column grants share the rule.
create function job_private.guard_legacy_choice() returns trigger language plpgsql security invoker set search_path='' as $$
declare j jsonb; k text; v jsonb;
begin
  if not starts_with(new.choice_key,'xiangqi:application:1:') or new.value is null then return new; end if;
  if jsonb_typeof(new.value)<>'object' or new.value-array['stage','writtenAt','interviewAt','note','updatedAt','prepDone','job']<>'{}' then
    raise exception 'Invalid legacy application fields' using errcode='22023'; end if;
  j:=new.value->'job';
  if j is not null and (jsonb_typeof(j)<>'object' or j-array['title','company','name','unit','location','kind','batch','province','industry','ownership','sourceLabel','education','major','deadline','listedBy','parent','requirements','assessmentsSource','source','assessments']<>'{}') then
    raise exception 'Invalid legacy posting fields' using errcode='22023'; end if;
  for k,v in select * from jsonb_each(coalesce(j,'{}')) loop
    if (k<>'assessments' and jsonb_typeof(v)<>'string') or (k='assessments' and
      (jsonb_typeof(v)<>'array' or exists(select 1 from jsonb_array_elements(v) a where jsonb_typeof(a)<>'string'))) then
      raise exception 'Invalid legacy posting value' using errcode='22023'; end if;
  end loop;
  for k,v in select * from jsonb_each(new.value-'job'-'prepDone') loop
    if jsonb_typeof(v)<>(case when k='updatedAt' then 'number' else 'string' end) then raise exception 'Invalid legacy field' using errcode='22023'; end if;
  end loop;
  if new.value ? 'prepDone' and (jsonb_typeof(new.value->'prepDone')<>'object'
    or (new.value->'prepDone')-array['read-notice','practice','review']<>'{}' or
    exists(select 1 from jsonb_each(new.value->'prepDone') e where jsonb_typeof(e.value)<>'boolean')) then
    raise exception 'Invalid preparation state' using errcode='22023'; end if;
  return new;
end $$;
create trigger guard_legacy_job_fields before insert or update of value on public.gaojiu_choices
  for each row execute function job_private.guard_legacy_choice();

create function job_private.report(p_month date) returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
  uid uuid:=growth_private.require_user();
  starts timestamptz:=p_month::timestamp at time zone 'Asia/Shanghai';
  ends timestamptz:=(p_month+interval '1 month') at time zone 'Asia/Shanghai';
  cells jsonb; prior jsonb; correction jsonb;
begin
  if not exists(select 1 from job_private.operators where user_id=uid) then raise exception 'Operator required' using errcode='42501'; end if;
  if p_month is null or extract(day from p_month)<>1 or not isfinite(p_month) then raise exception 'Expected first day of month' using errcode='22023'; end if;
  select jsonb_build_object('status',case when count(*)=0 then 'empty' else 'ok' end,
    'numerator',count(*) filter(where had_error),'denominator',count(*)) into correction from
    (select bool_or(incorrect) had_error from job_private.posting_reviews where reviewed_at>=starts and reviewed_at<ends and reviewed_at<=statement_timestamp()
     group by job_id,batch,version) reviewed;
  if ends+interval '30 days'>clock_timestamp() then return jsonb_build_object('month',p_month,'state','observing','groups','[]'::jsonb,'correctionRate',correction); end if;

  -- Check every joint cell before returning two overlapping partitions.
  with first_event as (
    select distinct on (e.user_id,e.kind) e.* from job_private.events e
      where e.seen_at>=starts and e.seen_at<ends and e.kind in ('view','interview')
      order by e.user_id,e.kind,e.seen_at,e.command_id
  ), observed as (
    select f.user_id,
      case f.kind when 'view' then 'viewToAdd' else 'interviewToOutcome' end metric,
      coalesce(f.career,'未知') career,coalesce(f.region,'未知') region,
      case when f.kind='interview' then exists(
        select 1 from job_private.events r where r.user_id=f.user_id and r.kind='outcome'
        and r.seen_at>=f.seen_at and r.seen_at<f.seen_at+interval '30 days')
      else exists(select 1 from job_private.events v join job_private.events added on
        v.user_id=added.user_id and v.job_id=added.job_id and v.batch=added.batch and v.seen_at<=added.seen_at
        where v.user_id=f.user_id and v.kind='view' and added.kind='add' and v.seen_at>=f.seen_at
        and added.seen_at<f.seen_at+interval '30 days') end filled from first_event f
    union all
    select distinct e.user_id,'externalOutcome','未知','未知',true from job_private.events e
    where e.kind='outcome' and e.external and e.seen_at>=starts and e.seen_at<ends
      and not exists(select 1 from (
        select min(i.seen_at) entered from job_private.events i where i.user_id=e.user_id and i.kind='interview'
          and i.seen_at>=date_trunc('month',(e.seen_at-interval '30 days') at time zone 'Asia/Shanghai') at time zone 'Asia/Shanghai'
          and i.seen_at<=e.seen_at group by date_trunc('month',i.seen_at at time zone 'Asia/Shanghai')
      ) monthly where entered>e.seen_at-interval '30 days')
  ), counts as (
    select m.metric,'all' dimension,'全部' bucket,count(o.user_id) d,count(o.user_id) filter(where filled) n
      from (values('viewToAdd'),('interviewToOutcome'),('externalOutcome')) m(metric)
      left join observed o using(metric) group by m.metric
    union all select metric,'career',career,count(*),count(*) filter(where filled) from observed where metric<>'externalOutcome' group by metric,career
    union all select metric,'region',region,count(*),count(*) filter(where filled) from observed where metric<>'externalOutcome' group by metric,region
    union all select metric,'joint',null,count(*),count(*) filter(where filled) from observed where metric<>'externalOutcome' group by metric,career,region
  ), safe as (
    select *,bool_and(d=0 or (d>=10 and n not between 1 and 9 and d-n not between 1 and 9))
      over(partition by metric) all_safe from counts
  ), display as (
    select metric,dimension,bucket,case when not all_safe then 'suppressed' when d=0 then 'empty' else 'ok' end status,n,d
      from safe where dimension='all' or (dimension<>'joint' and all_safe)
  )
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('metric',metric,'dimension',dimension,'group',bucket,'status',status,
    'numerator',case when status='ok' then n end,'denominator',case when status='ok' then d end))
    order by metric,dimension,bucket collate "C") into cells from display;

  -- A changed historical report can disclose an individual by subtraction.
  -- Serve newly hidden results immediately and suppress revisions that would
  -- expose changed counts. Never return the retained original report.
  insert into job_private.report_history values(p_month,cells) on conflict do nothing;
  select published into prior from job_private.report_history where month=p_month for update;
  if prior is distinct from cells then
    select jsonb_agg(jsonb_build_object('metric',m,'dimension','all','group','全部','status','suppressed') order by m)
      into cells from unnest(array['viewToAdd','interviewToOutcome','externalOutcome']) m;
    update job_private.report_history set published='null'::jsonb where month=p_month and published<>'null';
  end if;
  return jsonb_build_object('month',p_month,'state','ready','groups',cells,'correctionRate',correction);
end $$;
create function public.read_job_metrics_v3(p_month date) returns jsonb language sql security invoker set search_path='' as $$
  select job_private.report(p_month);
$$;
revoke all on function job_private.guard_legacy_choice(),job_private.report(date),public.read_job_metrics_v3(date) from public,anon,authenticated;
grant execute on function job_private.report(date),public.read_job_metrics_v3(date) to authenticated;

notify pgrst,'reload schema';
