-- A later employment confirmation supersedes a prospective evaluation.
-- The correction and the invalidation must commit or roll back together.
create function journey_private_v4.expire_outcome_evaluation(subject uuid, only_rule text default null)
returns void language plpgsql security invoker set search_path='' as $$
declare affected record;
begin
  for affected in
    select r.id,r.state from journey_private_v4.rules r
    where (only_rule is null or r.id=only_rule) and exists (
      select 1 from journey_private_v4.evaluation_cases c
      where c.rule_id=r.id and c.owner=subject and c.source like 'outcome:%'
    ) order by r.id for update
  loop
    -- A smaller set could still meet the protocol minimum. Require a fresh
    -- evaluation of the entire candidate, even if one contributor changed.
    if affected.state in ('proposed','reviewed','published') then
      if affected.state<>'proposed' then
        update journey_private_v4.rules set state='needs-review' where id=affected.id;
      end if;
      delete from journey_private_v4.evaluation_cases where rule_id=affected.id;
    else
      delete from journey_private_v4.evaluation_cases where rule_id=affected.id and owner=subject;
    end if;
  end loop;
end $$;
revoke all on function journey_private_v4.expire_outcome_evaluation(uuid,text) from public,anon,authenticated;

create function journey_private_v4.on_outcome_event()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.purpose='calibration' and new.kind='outcome' then
      perform journey_private_v4.expire_outcome_evaluation(new.owner);
    end if;
  elsif old.purpose='calibration' and old.kind='outcome' then
    perform journey_private_v4.expire_outcome_evaluation(old.owner);
  end if;
  return null;
end $$;
revoke all on function journey_private_v4.on_outcome_event() from public,anon,authenticated;
create trigger journey_expire_outcome_evaluation after insert or delete on journey_private_v4.events
  for each row execute function journey_private_v4.on_outcome_event();

-- Reconcile existing candidates without disturbing independent fixture sources.
do $$
declare stale record;
begin
  for stale in
    select distinct c.owner,c.rule_id from journey_private_v4.evaluation_cases c
    where c.owner is not null and c.source like 'outcome:%'
      and c.source is distinct from (
        select 'outcome:'||e.command_id::text from journey_private_v4.events e
        where e.owner=c.owner and e.kind='outcome' and e.purpose='calibration'
        order by e.at desc,e.command_id desc limit 1
      )
  loop
    perform journey_private_v4.expire_outcome_evaluation(stale.owner,stale.rule_id);
  end loop;
end $$;
