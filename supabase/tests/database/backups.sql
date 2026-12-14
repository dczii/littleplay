begin;
select plan(8);

insert into auth.users(id) values ('10000000-0000-4000-8000-000000000001'), ('20000000-0000-4000-8000-000000000002');

select ok(not has_table_privilege('anon', 'public.timer_backups', 'SELECT'), 'anonymous caller cannot read backups');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select lives_ok($$insert into public.timer_backups(user_id, watch_minutes, rest_minutes, shows)
  values ('10000000-0000-4000-8000-000000000001', 15, 30, '[{"id":"a"}]')$$, 'parent saves settings');
select throws_ok($$insert into public.timer_backups(user_id, watch_minutes, rest_minutes)
  values ('20000000-0000-4000-8000-000000000002', 15, 30)$$, '42501', null, 'parent cannot write for another account');
select throws_ok($$update public.timer_backups set shows = '{}'$$, '23514', null, 'shows must be a list');
update public.timer_backups set watch_minutes = 20, revision = 2 where revision = 1;
update public.timer_backups set watch_minutes = 5, revision = 2 where revision = 1;
select is((select watch_minutes from public.timer_backups), 20, 'a stale revision changes nothing');

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', true);
select is((select count(*) from public.timer_backups), 0::bigint, 'another parent sees no backup');

reset role;
select is((select count(*) from public.timer_backups), 1::bigint, 'the backup is stored once');
delete from auth.users where id = '10000000-0000-4000-8000-000000000001';
select is((select count(*) from public.timer_backups), 0::bigint, 'deleting the account removes the backup');
select * from finish();
rollback;
