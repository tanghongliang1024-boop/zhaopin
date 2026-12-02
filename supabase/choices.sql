create table public.gaojiu_choices (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    choice_key text not null,
    value jsonb,
    revision bigint not null default 1 check (revision > 0),
    primary key (user_id, choice_key),
    check (octet_length(choice_key) <= 2400 and (
        choice_key in (
            'xiangqi:bookmarks:1', 'xiangqi:checklist:1', 'xiangqi:eligibility:1',
            'xiangqi:compare:1', 'xiangqi:filters:1', 'gaojiu:stage-guide:1',
            'gaojiu:assessment:1', 'gaojiu:papers:1'
        ) or choice_key like 'xiangqi:application:1:_%'
    )),
    check (octet_length(value::text) <= 786432)
);

alter table public.gaojiu_choices enable row level security;
create policy own_email_choices on public.gaojiu_choices for all to authenticated
    using (
        user_id = (select auth.uid())
        and coalesce((select auth.jwt()) ->> 'email', '') <> ''
        and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true'
    )
    with check (
        user_id = (select auth.uid())
        and coalesce((select auth.jwt()) ->> 'email', '') <> ''
        and ((select auth.jwt()) ->> 'is_anonymous') is distinct from 'true'
    );

revoke all on public.gaojiu_choices from public, anon, authenticated;
grant select on public.gaojiu_choices to authenticated;
grant insert (choice_key, value), update (value) on public.gaojiu_choices to authenticated;

create function public.increment_gaojiu_choice_revision()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
    new.revision := old.revision + 1;
    return new;
end;
$$;
revoke all on function public.increment_gaojiu_choice_revision() from public, anon, authenticated;
create trigger increment_gaojiu_choice_revision before update on public.gaojiu_choices
    for each row execute function public.increment_gaojiu_choice_revision();

-- A null value records a deletion at a revision so that an older device cannot revive it.
create function public.save_gaojiu_choice(p_key text, p_value jsonb, p_expected_revision bigint)
returns bigint language plpgsql security invoker set search_path = ''
as $$
declare
    saved_revision bigint;
begin
    if auth.uid() is null or coalesce(auth.jwt() ->> 'email', '') = '' or auth.jwt() ->> 'is_anonymous' = 'true' then
        raise exception using errcode = '42501', message = 'Email sign-in required';
    end if;
    if p_expected_revision is null or p_expected_revision < 0 then
        raise exception using errcode = '22023', message = 'Invalid expected revision';
    end if;
    if p_expected_revision = 0 then
        insert into public.gaojiu_choices (choice_key, value)
        values (p_key, nullif(p_value, 'null'::jsonb))
        on conflict (user_id, choice_key) do nothing
        returning revision into saved_revision;
    else
        update public.gaojiu_choices
        set value = nullif(p_value, 'null'::jsonb)
        where user_id = auth.uid() and choice_key = p_key and revision = p_expected_revision
        returning revision into saved_revision;
    end if;
    if not found then
        raise exception using errcode = '40001', message = 'The choice revision has changed';
    end if;
    return saved_revision;
end;
$$;
revoke all on function public.save_gaojiu_choice(text, jsonb, bigint) from public, anon, authenticated;
grant execute on function public.save_gaojiu_choice(text, jsonb, bigint) to authenticated;

notify pgrst, 'reload schema';
