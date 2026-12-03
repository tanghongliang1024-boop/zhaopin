create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema journey_private_v4;
revoke all on schema journey_private_v4 from public,anon,authenticated;
create table journey_private_v4.bridge_secret(singleton boolean primary key default true check(singleton),secret_hex text not null check(secret_hex ~ '^[0-9a-fA-F]{64}$'));
create table journey_private_v4.workspaces (
  owner uuid primary key references auth.users(id) on delete cascade,
  stamp bigint not null default 0,revision bigint not null default 0,
  admission_revision bigint not null default 0,generation bigint not null default 0,head uuid,
  legacy_migrated boolean not null default false,legacy_versions jsonb not null default '{}',
  pending boolean not null default false,erasing boolean not null default false,
  records jsonb not null default '{}',consents jsonb not null default '{"transfer":false,"operations":false,"school":false,"calibration":false}'
);
create table journey_private_v4.receipts (
  owner uuid references journey_private_v4.workspaces(owner) on delete cascade,
  command_id uuid not null,fingerprint text not null,primary key(owner,command_id)
);
create table journey_private_v4.consent_history(
  owner uuid references journey_private_v4.workspaces(owner) on delete cascade,sequence bigint generated always as identity,
  purpose text not null,enabled boolean not null,policy_version text not null default 'v4.1',at timestamptz not null default clock_timestamp(),
  primary key(owner,sequence)
);
create table journey_private_v4.memberships(owner uuid primary key references auth.users(id) on delete cascade,school text not null,department text not null,grade text not null,class_id text not null);
create table journey_private_v4.roles(owner uuid references auth.users(id) on delete cascade,role text not null check(role in('operator','editor','reviewer','publisher','schoolAdmin','counselor')),scope text not null,primary key(owner,role,scope));
create table journey_private_v4.events (
  owner uuid references journey_private_v4.workspaces(owner) on delete cascade,purpose text not null check(purpose in('operations','school','calibration')),
  source_domain text not null,command_id uuid not null,kind text not null,at timestamptz not null default clock_timestamp(),
  facts jsonb not null,school text,department text,grade text,class_id text,
  primary key(owner,purpose,command_id,kind)
);
create index journey_v4_report_events on journey_private_v4.events(purpose,at);
create table journey_private_v4.opportunities(id text primary key,entry jsonb not null);
create table journey_private_v4.rules(id text primary key,entry jsonb not null,author uuid references auth.users(id) on delete set null,
  reviewer uuid references auth.users(id) on delete set null,state text not null);
-- Only a trusted evaluation job can register a protocol or write held-out outcomes.
create table journey_private_v4.evaluation_protocol (
  rule_id text primary key references journey_private_v4.rules(id),min_cases integer not null check(min_cases>0),
  tolerated_loss numeric not null check(tolerated_loss>=0 and tolerated_loss<=1),groups text[] not null check(cardinality(groups)>0),
  baseline_set text not null,holdout_set text not null check(holdout_set<>baseline_set),registered_at timestamptz not null default clock_timestamp()
);
create table journey_private_v4.evaluation_cases (
  rule_id text references journey_private_v4.evaluation_protocol(rule_id) on delete cascade,partition text not null check(partition in('train','holdout')),
  sample_key text not null,group_id text not null,owner uuid references auth.users(id) on delete cascade,source text not null,
  observed_at timestamptz not null default clock_timestamp(),actual int not null check(actual in(0,1)),
  baseline numeric not null check(baseline>=0 and baseline<=1),candidate numeric not null check(candidate>=0 and candidate<=1),
  primary key(rule_id,partition,sample_key)
);
create function journey_private_v4.evaluation_passes(rid text)returns boolean language sql stable set search_path='' as $$
  select exists(
    select 1 from journey_private_v4.evaluation_protocol p join journey_private_v4.rules r on r.id=p.rule_id
    where p.rule_id=rid and p.baseline_set=r.entry#>>'{data,baseline}' and p.holdout_set=r.entry#>>'{data,holdout}'
    and exists(select 1 from journey_private_v4.evaluation_cases c where c.rule_id=rid and c.partition='train')
    and not exists(select 1 from journey_private_v4.evaluation_cases a join journey_private_v4.evaluation_cases b on a.rule_id=b.rule_id and a.partition<>b.partition and (a.sample_key=b.sample_key or a.owner=b.owner) where a.rule_id=rid)
    and not exists(select 1 from journey_private_v4.evaluation_cases c where c.rule_id=rid and (c.observed_at<p.registered_at or c.source='' or (c.owner is not null and not exists(select 1 from journey_private_v4.workspaces w where w.owner=c.owner and w.consents->>'calibration'='true'))))
    and not exists(select 1 from unnest(p.groups) g where not exists(
      select 1 from journey_private_v4.evaluation_cases c where c.rule_id=rid and c.partition='holdout' and c.group_id=g
      having count(*)>=p.min_cases and avg(power(c.candidate-c.actual,2)-power(c.baseline-c.actual,2))<=p.tolerated_loss))
  )
$$;
create table journey_private_v4.publications(id bigint generated always as identity primary key,rule_id text not null references journey_private_v4.rules(id),action text not null,at timestamptz not null default now());
create table journey_private_v4.calendars(period text not null,scope text not null,calendar jsonb not null,primary key(period,scope));
create table journey_private_v4.families(career_id text primary key,family text not null);
create table journey_private_v4.report_version(singleton boolean primary key check(singleton),version bigint not null);
insert into journey_private_v4.report_version values(true,0);
create table journey_private_v4.disclosures(audience text not null,scope text not null,period text not null,document jsonb not null,primary key(audience,scope,period));
do $$ declare t text; begin
  foreach t in array array['bridge_secret','workspaces','receipts','consent_history','memberships','roles','events','opportunities','rules','evaluation_protocol','evaluation_cases','publications','calendars','families','report_version','disclosures'] loop
    execute format('alter table journey_private_v4.%I enable row level security',t);
  end loop;
end $$;
-- The extension's schema is selected by its installation, independently of the caller's search_path.
do $$ declare ns text; begin
  select n.nspname into strict ns from pg_extension e join pg_namespace n on n.oid=e.extnamespace where e.extname='pgcrypto';
  execute format('create function journey_private_v4.mac(text,text) returns text language sql immutable strict set search_path='''' as %L',
    format('select encode(%I.hmac(convert_to($1,''UTF8''),decode($2,''hex''),''sha256''),''hex'')',ns));
end $$;

create function journey_private_v4.legacy_keys() returns text[] language sql immutable set search_path='' as $$select array['gaojiu:admissions-profile:1','gaojiu:admissions-plans:1','gaojiu:admissions-favorites:1']::text[]$$;
create function journey_private_v4.guard_legacy() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.choice_key=any(journey_private_v4.legacy_keys()) then
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,41));
    if exists(select 1 from journey_private_v4.workspaces where owner=new.user_id and legacy_migrated) then raise exception 'Admissions storage migrated' using errcode='42501';end if;
  end if;
  return new;
end $$;
create trigger journey_admissions_v4_fence before insert or update on public.gaojiu_choices for each row execute function journey_private_v4.guard_legacy();
create function journey_private_v4.legacy_source(subject uuid) returns jsonb language sql stable set search_path='' as $$
select coalesce(jsonb_agg(jsonb_build_object('choice_key',choice_key,'value',value,'revision',revision) order by choice_key),'[]') from public.gaojiu_choices where user_id=subject and choice_key=any(journey_private_v4.legacy_keys())
$$;

create function journey_private_v4.execute(p_body text,p_mac text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=growth_private.require_user(); b jsonb; a text; w journey_private_v4.workspaces%rowtype;
  secret text; receipt text; command_uuid uuid; kind text; domain_name text; role_name text; audience text; report_scope text;
  g text; ev jsonb; membership journey_private_v4.memberships%rowtype; result jsonb; current_roles jsonb; role_scope text;
  report_version bigint; report_calendar jsonb; family_map jsonb; state_name text; previous_state text; author_id uuid; reviewer_id uuid; rule_id text; prior_doc jsonb;
begin
  select secret_hex into secret from journey_private_v4.bridge_secret where singleton;
  if secret is null or p_mac is distinct from journey_private_v4.mac(p_body,secret) then raise exception 'Authorized gateway required' using errcode='42501';end if;
  b:=p_body::jsonb;
  if uid::text is distinct from b->>'subject' or abs(extract(epoch from (clock_timestamp()-(b->>'time')::timestamptz)))>60 or not (b?'time') then raise exception 'Request identity invalid' using errcode='42501'; end if;
  if not exists(select 1 from auth.users where id=uid) then raise exception 'Account unavailable' using errcode='42501';end if;
  a:=b->>'action';domain_name:=b->>'domain';kind:=b->>'kind';command_uuid:=(b->>'id')::uuid;
  insert into journey_private_v4.workspaces(owner) values(uid) on conflict do nothing;
  select * into strict w from journey_private_v4.workspaces where owner=uid for update;
  select coalesce(jsonb_agg(jsonb_build_object('role',role,'scope',scope)),'[]') into current_roles from journey_private_v4.roles where owner=uid;
  if a='legacyEmpty' then
    if w.pending or w.erasing then raise exception 'Retired workspace' using errcode='40001';end if;
    perform pg_advisory_xact_lock(hashtextextended(uid::text,41));
    if not w.legacy_migrated then
      if journey_private_v4.legacy_source(uid)<>'[]' then raise exception 'Legacy drafts changed' using errcode='40001';end if;
      update journey_private_v4.workspaces set legacy_migrated=true where owner=uid;
    end if;
  elsif a='legacySource' then
    if w.erasing or w.pending then raise exception 'Retired workspace' using errcode='40001';end if;
    result:=case when w.legacy_migrated then '[]'::jsonb else journey_private_v4.legacy_source(uid) end;
    return jsonb_build_object('choices',result,'sourceHash',encode(sha256(convert_to(result::text,'UTF8')),'hex'));
  elsif a='ack' and w.generation=(b->>'generation')::bigint then
    if w.erasing then delete from auth.users where id=uid;return '{"erased":true}'::jsonb;end if;
    update journey_private_v4.workspaces set pending=false where owner=uid;
  elsif a='commit' then
    select fingerprint into receipt from journey_private_v4.receipts where owner=uid and command_id=command_uuid;
    if found and receipt is distinct from b->>'fingerprint' then raise exception 'Command ID was reused' using errcode='40001';
    elsif receipt is null then
      if w.pending or w.erasing or w.stamp<>(b->>'stamp')::bigint then raise exception 'Workspace changed' using errcode='40001';end if;
      if not(domain_name in ('admissions','career')) or command_uuid is null then raise exception 'Invalid mutation';end if;
      insert into journey_private_v4.receipts values(uid,command_uuid,b->>'fingerprint');
      if kind='domain.clear' or kind='account.erase' then
        if domain_name='admissions' or kind='account.erase' then
          perform pg_advisory_xact_lock(hashtextextended(uid::text,41));
          update journey_private_v4.workspaces set legacy_migrated=true,legacy_versions=(select jsonb_object_agg(k,greatest(coalesce((w.legacy_versions->>k)::bigint,0),coalesce((select revision from public.gaojiu_choices where user_id=uid and choice_key=k),0))+1) from unnest(journey_private_v4.legacy_keys()) k) where owner=uid;
          delete from public.gaojiu_choices where user_id=uid and choice_key=any(journey_private_v4.legacy_keys());
          update journey_private_v4.workspaces set generation=generation+1,head=null,pending=true,erasing=(kind='account.erase'),records=records-'transfer',consents=jsonb_set(consents,'{transfer}','false'),admission_revision=admission_revision+1,revision=revision+1 where owner=uid;
        end if;
        if domain_name='career' or kind='account.erase' then
          update journey_private_v4.workspaces set records='{}',consents='{"transfer":false,"operations":false,"school":false,"calibration":false}',revision=revision+1 where owner=uid;
          delete from journey_private_v4.events where owner=uid;
          delete from journey_private_v4.consent_history where owner=uid;
        else delete from journey_private_v4.events where owner=uid and source_domain='admissions'; end if;
      elsif kind in ('study.enter','warning.seen','choice.change') then
        null; -- Event-only observations never alter a private document or its optimistic revision.
      elsif domain_name='admissions' then
        if kind='legacy.migrate' then
          perform pg_advisory_xact_lock(hashtextextended(uid::text,41));
          result:=journey_private_v4.legacy_source(uid);
          if w.legacy_migrated or b->>'sourceHash' is distinct from encode(sha256(convert_to(result::text,'UTF8')),'hex') then raise exception 'Legacy drafts changed' using errcode='40001';end if;
          update journey_private_v4.workspaces set legacy_migrated=true,legacy_versions=coalesce((select jsonb_object_agg(row->>'choice_key',row->'revision') from jsonb_array_elements(result) row),'{}') where owner=uid;
          delete from public.gaojiu_choices where user_id=uid and choice_key=any(journey_private_v4.legacy_keys());
        elsif kind='legacy.save' then
          if not w.legacy_migrated or not ((b->>'legacyKey')=any(journey_private_v4.legacy_keys())) or coalesce((w.legacy_versions->>(b->>'legacyKey'))::bigint,0)<>(b->>'expectedLegacyRevision')::bigint then raise exception 'Legacy draft changed' using errcode='40001';end if;
          update journey_private_v4.workspaces set legacy_versions=jsonb_set(legacy_versions,array[b->>'legacyKey'],to_jsonb((b->>'expectedLegacyRevision')::bigint+1)) where owner=uid;
        end if;
        update journey_private_v4.workspaces set head=command_uuid,admission_revision=admission_revision+1 where owner=uid;
      else
        update journey_private_v4.workspaces set records=b->'records',consents=b->'consents',revision=revision+1 where owner=uid;
        if kind='consent.set' and w.consents->(b->>'purpose') is distinct from b->'enabled' then
          insert into journey_private_v4.consent_history(owner,purpose,enabled) values(uid,b->>'purpose',(b->>'enabled')::boolean);
        elsif kind in ('growth.use','growth.revoke') then
          insert into journey_private_v4.consent_history(owner,purpose,enabled) values(uid,'growth',kind='growth.use');
        end if;
        if kind='primary.remove' or (kind='application.save' and w.records#>>'{primary,0,data,applicationId}'=b->>'entryId' and b#>'{records,primary,0}' is null) then
          delete from journey_private_v4.events e where e.owner=uid and e.kind='primaryJob';
        end if;
        if kind='consent.set' and b->>'enabled'='false' then delete from journey_private_v4.events where owner=uid and purpose=b->>'purpose';end if;
        if kind='outcome.withdraw' then delete from journey_private_v4.events e where e.owner=uid and e.kind='outcome';end if;
        if kind='opportunity.save' or kind='opportunity.remove' then
          if not exists(select 1 from journey_private_v4.roles where owner=uid and role='editor') then raise exception 'Editor required' using errcode='42501';end if;
          if kind='opportunity.remove' then delete from journey_private_v4.opportunities where id=b->>'entryId';
          else
            insert into journey_private_v4.opportunities values(b->>'entryId',jsonb_set(b->'entry','{data,publishedAt}',to_jsonb(clock_timestamp()))) on conflict(id) do update set entry=excluded.entry
            where (excluded.entry->>'version')::int=(journey_private_v4.opportunities.entry->>'version')::int+1;
            if not found then raise exception 'Opportunity changed' using errcode='40001';end if;
          end if;
        end if;
        if kind like 'calibration.%' then
          rule_id:=b->>'entryId';
          select state,author,reviewer into previous_state,author_id,reviewer_id from journey_private_v4.rules where id=rule_id for update;
          role_name:=case kind when 'calibration.propose' then 'editor' when 'calibration.review' then 'reviewer' else 'publisher' end;
          if not exists(select 1 from journey_private_v4.roles where owner=uid and role=role_name) then raise exception 'Role required' using errcode='42501';end if;
          if kind='calibration.propose' and previous_state is null then insert into journey_private_v4.rules values(rule_id,b->'entry',uid,null,'proposed');
          elsif kind='calibration.review' and previous_state='proposed' and uid<>author_id and journey_private_v4.evaluation_passes(rule_id) then update journey_private_v4.rules set state='reviewed',reviewer=uid where id=rule_id;
          elsif kind='calibration.publish' and previous_state='reviewed' and uid<>author_id and uid<>reviewer_id and journey_private_v4.evaluation_passes(rule_id) then update journey_private_v4.rules set state='published' where id=rule_id;insert into journey_private_v4.publications(rule_id,action)values(rule_id,'publish');
          elsif kind='calibration.rollback' and previous_state='published' then update journey_private_v4.rules set state='rolled-back' where id=rule_id;insert into journey_private_v4.publications(rule_id,action)values(rule_id,'rollback');
          else raise exception 'Invalid review state or reviewer' using errcode='42501';end if;
        end if;
      end if;
      select * into membership from journey_private_v4.memberships where owner=uid;
      for ev in select * from jsonb_array_elements(coalesce(b->'events','[]')) loop
        foreach g in array array['operations','school','calibration'] loop
          if w.consents->>g='true' and (g<>'school' or membership.owner is not null) then
            insert into journey_private_v4.events(owner,purpose,source_domain,command_id,kind,facts,school,department,grade,class_id) values(uid,g,domain_name,command_uuid,ev->>'kind',ev-'kind',case when g='school' then membership.school end,case when g='school' then membership.department end,case when g='school' then membership.grade end,case when g='school' then membership.class_id end);
          end if;
        end loop;
      end loop;
      if kind in ('outcome.withdraw','domain.clear','account.erase') or (kind='consent.set' and b->>'purpose'='calibration' and b->>'enabled'='false') then
        update journey_private_v4.rules set state='needs-review' where state in('reviewed','published')
          and id in (select e.rule_id from journey_private_v4.evaluation_cases e where e.owner=uid);
        delete from journey_private_v4.evaluation_cases where owner=uid;
      end if;
      update journey_private_v4.report_version set version=version+1 where singleton;
      update journey_private_v4.workspaces set stamp=stamp+1 where owner=uid;
    end if;
  elsif a in ('report','disclose') then
    if w.erasing then raise exception 'Account unavailable' using errcode='42501';end if;
    audience:=b->>'audience';report_scope:=coalesce(b->>'scope','all');
    if audience in ('operations','calibration') then
      if report_scope<>'all' or not exists(select 1 from journey_private_v4.roles where owner=uid and role=case when audience='operations' then 'operator' else 'reviewer' end) then raise exception 'Report scope denied' using errcode='42501';end if;
    elsif audience='school' then
      if not exists(select 1 from journey_private_v4.roles r where r.owner=uid and r.role in ('counselor','schoolAdmin') and r.scope=report_scope) then raise exception 'School scope denied' using errcode='42501';end if;
    else raise exception 'Unknown report audience' using errcode='42501'; end if;
    select version into report_version from journey_private_v4.report_version where singleton for update;
    if a='report' then
      select c.calendar into report_calendar from journey_private_v4.calendars c where c.period=b->>'period' and c.scope=report_scope;
      select coalesce(jsonb_object_agg(career_id,family),'{}') into family_map from journey_private_v4.families;
      select coalesce(jsonb_agg(jsonb_build_object('subject',e.owner,'kind',e.kind,'at',e.at,'facts',e.facts,'scope',e.school||'/'||e.department||'/'||e.grade||'/'||e.class_id) order by e.at,e.command_id),'[]') into result
      from journey_private_v4.events e where e.purpose=audience and (audience<>'school' or e.school=split_part(report_scope,'/',1));
      return jsonb_build_object('events',result,'epoch',report_version,'calendar',report_calendar,'families',family_map);
    end if;
    if (b->>'epoch')::bigint is distinct from report_version then raise exception 'Report changed. Refresh required' using errcode='40001';end if;
    result:='[]';
    for ev in select * from jsonb_array_elements(b#>'{report,groups}') loop
      if ev->>'status'<>'observing' then
        state_name:=(ev->>'metric')||'/'||(b->'windowKeys'->>(ev->>'metric'));
        insert into journey_private_v4.disclosures values(audience,report_scope,state_name,ev) on conflict do nothing;
        select document into prior_doc from journey_private_v4.disclosures d where d.audience=b->>'audience' and d.scope=report_scope and d.period=state_name for update;
        if prior_doc is distinct from ev then
          update journey_private_v4.disclosures d set document='null' where d.audience=b->>'audience' and d.scope=report_scope and d.period=state_name;
          ev:=jsonb_build_object('metric',ev->>'metric','status','suppressed');
        end if;
      end if;
      result:=result||jsonb_build_array(ev);
    end loop;
    ev:=b#>'{report,flows}';
    if ev is not null and ev->>'status'<>'observing' then
      state_name:='flows/'||coalesce(ev->>'cohort',b->>'period');
      insert into journey_private_v4.disclosures values(audience,report_scope,state_name,ev) on conflict do nothing;
      select document into prior_doc from journey_private_v4.disclosures d where d.audience=b->>'audience' and d.scope=report_scope and d.period=state_name for update;
      if prior_doc is distinct from ev then
        update journey_private_v4.disclosures d set document='null' where d.audience=b->>'audience' and d.scope=report_scope and d.period=state_name;
        ev:=jsonb_build_object('scope',report_scope,'cohort',ev->'cohort','status','suppressed');
      end if;
    end if;
    return jsonb_build_object('period',b->>'period','groups',result,'flows',ev);
  elsif a not in('control','ack') then raise exception 'Unknown gateway action'; end if;
  select * into w from journey_private_v4.workspaces where owner=uid;
  select fingerprint into receipt from journey_private_v4.receipts where owner=uid and command_id=command_uuid;
  return jsonb_build_object('stamp',w.stamp,'revision',w.revision,'records',case when domain_name='career' then w.records else '{}'::jsonb end,'consents',w.consents,'consentHistory',case when domain_name='career' then (select coalesce(jsonb_agg(jsonb_build_object('purpose',h.purpose,'enabled',h.enabled,'at',h.at,'policyVersion',h.policy_version) order by h.sequence),'[]') from journey_private_v4.consent_history h where h.owner=uid) else '[]'::jsonb end,'roles',current_roles,'receipt',receipt,
    'admissions',jsonb_build_object('generation',w.generation,'revision',w.admission_revision,'head',w.head),'pending',w.pending,'erasing',w.erasing,'legacyMigrated',w.legacy_migrated,'legacyVersions',w.legacy_versions,
    'opportunities',(select coalesce(jsonb_agg(entry order by id),'[]') from journey_private_v4.opportunities),
    'rules',(select coalesce(jsonb_agg(entry||jsonb_build_object('state',state) order by id),'[]') from journey_private_v4.rules where exists(select 1 from journey_private_v4.roles r where r.owner=uid and r.role in ('editor','reviewer','publisher'))));
end $$;
create function public.journey_workspace_v4(p_body text,p_mac text) returns jsonb language sql security invoker set search_path='' as $$ select journey_private_v4.execute(p_body,p_mac) $$;
revoke all on all functions in schema journey_private_v4 from public,anon,authenticated;
revoke all on function public.journey_workspace_v4(text,text) from public,anon,authenticated;
grant usage on schema journey_private_v4 to authenticated;
grant execute on function journey_private_v4.execute(text,text),public.journey_workspace_v4(text,text) to authenticated;

create function journey_private_v4.active_policy() returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_object_agg(p.phase,(
    select jsonb_build_object('id',r.id,'ruleVersion',r.entry#>>'{data,ruleVersion}','phase',p.phase,'weights',r.entry#>'{data,weights}')
    from journey_private_v4.publications ev join journey_private_v4.rules r on r.id=ev.rule_id
    where r.state='published' and ev.action='publish' and r.entry#>>'{data,phase}'=p.phase and r.entry#>'{data,weights}' is not null
    order by ev.id desc limit 1))
  from (values('admissions'),('study'),('career')) p(phase)
$$;
create function public.read_journey_policy_v4() returns jsonb language sql security invoker set search_path='' as $$select journey_private_v4.active_policy()$$;
revoke all on function journey_private_v4.active_policy(),public.read_journey_policy_v4() from public,anon,authenticated;
grant usage on schema journey_private_v4 to anon;
grant execute on function journey_private_v4.active_policy(),public.read_journey_policy_v4() to anon,authenticated;

-- A release probe can verify both database migrations and the signing pair without an account or workspace.
create function journey_private_v4.bridge_ready(p_epoch bigint,p_mac text) returns boolean language sql security definer set search_path='' as $$
  select coalesce(abs(extract(epoch from clock_timestamp())-p_epoch)<=60 and length(p_mac)=64
    and exists(select 1 from journey_private_v4.bridge_secret where singleton
      and journey_private_v4.mac('gaojiu-v4-health/'||p_epoch::text,secret_hex)=p_mac),false)
$$;
create function public.read_journey_bridge_ready_v4(p_epoch bigint,p_mac text) returns boolean language sql security invoker set search_path='' as $$
  select journey_private_v4.bridge_ready(p_epoch,p_mac)
$$;
revoke all on function journey_private_v4.bridge_ready(bigint,text),public.read_journey_bridge_ready_v4(bigint,text) from public,anon,authenticated;
grant execute on function journey_private_v4.bridge_ready(bigint,text),public.read_journey_bridge_ready_v4(bigint,text) to anon,authenticated;
