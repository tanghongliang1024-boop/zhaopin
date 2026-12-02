begin;

create table if not exists public.gaojiu_resumes (
    user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
    body text not null check (char_length(body) <= 25000 and body ~ '[^[:space:]]'),
    keywords text not null default '' check (char_length(keywords) <= 180),
    revision integer not null default 1 check (revision >= 1),
    updated_at timestamptz not null default clock_timestamp()
);

alter table public.gaojiu_resumes enable row level security;
drop policy if exists own_email_resume on public.gaojiu_resumes;
create policy own_email_resume on public.gaojiu_resumes for all to authenticated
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

-- Only PostgreSQL may assign ownership, revision numbers and timestamps.
revoke all on public.gaojiu_resumes from public, anon, authenticated;
grant select on public.gaojiu_resumes to authenticated;
grant insert (body, keywords), update (body, keywords) on public.gaojiu_resumes to authenticated;

create or replace function public.stamp_gaojiu_resume()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
    new.revision := old.revision + 1;
    new.updated_at := clock_timestamp();
    return new;
end;
$$;
revoke all on function public.stamp_gaojiu_resume() from public, anon, authenticated;
drop trigger if exists stamp_gaojiu_resume on public.gaojiu_resumes;
create trigger stamp_gaojiu_resume before update on public.gaojiu_resumes
    for each row execute function public.stamp_gaojiu_resume();

create or replace function public.save_gaojiu_resume(
    p_body text,
    p_keywords text,
    p_expected_revision integer
) returns public.gaojiu_resumes
language plpgsql security invoker set search_path = ''
as $$
declare
    saved public.gaojiu_resumes;
begin
    if auth.uid() is null or coalesce(auth.jwt() ->> 'email', '') = '' or auth.jwt() ->> 'is_anonymous' = 'true' then
        raise exception using errcode = '42501', message = 'Email sign-in required';
    end if;
    if p_expected_revision is null or p_expected_revision < 0 then
        raise exception using errcode = '22023', message = 'Invalid expected revision';
    end if;

    if p_expected_revision = 0 then
        insert into public.gaojiu_resumes (body, keywords)
        values (p_body, coalesce(p_keywords, ''))
        on conflict do nothing
        returning * into saved;
    else
        update public.gaojiu_resumes
        set body = p_body, keywords = coalesce(p_keywords, '')
        where user_id = auth.uid() and revision = p_expected_revision
        returning * into saved;
    end if;

    if not found then
        raise exception using errcode = '40001', message = 'The cloud resume revision has changed';
    end if;
    return saved;
end;
$$;
revoke all on function public.save_gaojiu_resume(text, text, integer) from public, anon, authenticated;
grant execute on function public.save_gaojiu_resume(text, text, integer) to authenticated;

notify pgrst, 'reload schema';
commit;
