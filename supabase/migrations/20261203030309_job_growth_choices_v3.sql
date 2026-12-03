-- The picker needs identities only. Personal claims and evidence remain in
-- the selected existing owner-scoped snapshot RPC.
create function public.list_job_growth_choices_v3() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('revision', v.revision, 'careerId', g.goal->>'careerId')
                            order by v.revision desc, g.ordinal), '[]'::jsonb)
  from growth_private.versions v
  join growth_private.profiles p on p.user_id = v.user_id and not p.deleted
  cross join lateral jsonb_array_elements(case when v.schema_version = 2
       then v.snapshot #> '{workspace,profile,goals}' else v.snapshot #> '{profile,goals}' end)
       with ordinality as g(goal, ordinal)
  where v.user_id = (select growth_private.require_user()) and g.goal ? 'careerId';
$$;
revoke all on function public.list_job_growth_choices_v3() from public, anon;
grant execute on function public.list_job_growth_choices_v3() to authenticated;
