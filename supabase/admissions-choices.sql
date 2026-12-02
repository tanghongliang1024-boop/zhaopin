-- Extend the existing per-account choice store for admissions.
-- Keep its ownership policies, revision RPC, value limit and existing keys unchanged.
alter table public.gaojiu_choices
    drop constraint gaojiu_choices_choice_key_check;
alter table public.gaojiu_choices
    add constraint gaojiu_choices_choice_key_check check (
        octet_length(choice_key) <= 2400 and (
            choice_key in (
                'xiangqi:bookmarks:1', 'xiangqi:checklist:1', 'xiangqi:eligibility:1',
                'xiangqi:compare:1', 'xiangqi:filters:1', 'gaojiu:stage-guide:1',
                'gaojiu:assessment:1', 'gaojiu:papers:1',
                'gaojiu:admissions-profile:1', 'gaojiu:admissions-plans:1',
                'gaojiu:admissions-favorites:1', 'gaojiu:portal:1'
            ) or choice_key like 'xiangqi:application:1:_%'
        )
    );

notify pgrst, 'reload schema';
