begin;
select plan(3);
set local role anon;
select is((select count(*) from public.app_release), 1::bigint, 'guests can read the current release');
select throws_ok('update public.app_release set version_code = 99', '42501', null, 'guests cannot change it');
reset role;
select throws_ok('insert into public.app_release(version_code) values (99)', '23505', null, 'only one release row exists');
select * from finish();
rollback;
