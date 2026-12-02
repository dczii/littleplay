begin;
select plan(22);

insert into auth.users(id) values ('10000000-0000-4000-8000-000000000001'), ('20000000-0000-4000-8000-000000000002');
insert into auth.identities(user_id, provider, provider_id, identity_data)
values ('10000000-0000-4000-8000-000000000001', 'google', 'littleplay-test-one', '{"sub":"littleplay-test-one"}'),
       ('20000000-0000-4000-8000-000000000002', 'google', 'littleplay-test-two', '{"sub":"littleplay-test-two"}');

select ok(not has_function_privilege('anon','public.get_access()', 'EXECUTE'), 'anonymous caller cannot inspect access');
select ok(not has_function_privilege('authenticated','public.record_play_check(text,uuid,uuid,text,boolean,timestamptz,boolean,bigint,text)', 'EXECUTE'), 'parent cannot grant a purchase');
select ok(not has_schema_privilege('authenticated','littleplay_private','USAGE'), 'parent cannot read private account records');

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select ok(public.get_access()->>'trialEndsAt' is null, 'sign-in does not start the trial');
select ok((public.start_trial()->>'trialEndsAt')::timestamptz = now() + interval '168 hours', 'server supplies a seven-day trial');
select ok(public.start_trial() = public.get_access(), 'repeat starts return the existing record');
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', true);
select ok(public.get_access()->>'trialEndsAt' is null, 'different parent does not inherit trial');

set local role service_role;
select ok(public.record_play_check('one', '10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',
  'quarterly',true,now()+interval '3 months',true,2,null) = 'applied', 'verified purchase applied');
select ok(public.record_play_check('one', '10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002',
  'quarterly',true,now()+interval '3 months',true,3,null) = 'unbound', 'second parent cannot claim receipt');
select ok(public.record_play_check('one', '10000000-0000-4000-8000-000000000001',null,
  'quarterly',false,now(),false,1,null) = 'stale', 'late verification cannot overwrite newer state');
set local role authenticated;
select ok(public.get_access()->>'paidUntil' is null, 'verified purchases are private to their owner');
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select ok(public.get_access()->>'plan' = 'quarterly', 'owner sees verified access');

set local role service_role;
select ok(public.record_play_check('replacement', null, null, 'annual', true, now()+interval '1 year',false,4,'one') = 'applied', 'linked Play replacement inherits verified owner');
select ok(public.record_play_check('one', null,null,'quarterly',true,now()+interval '2 years',true,5,null) = 'replaced', 'replayed old token cannot revive');
select ok(public.record_play_check('replacement', null,null,'annual',false,now()+interval '1 year',false,6,null) = 'applied', 'account hold or revocation recorded');
set local role authenticated;
select ok(public.get_access()->>'paidUntil' is null, 'revocation removes future-dated access');
reset role;
select ok((select count(*) from littleplay_private.trials where google_key = sha256(convert_to('littleplay-test-one','UTF8'))) = 1, 'one eligibility row for the parent');
select ok(not has_function_privilege('anon','public.poll_tv_pair(text)', 'EXECUTE'), 'public client cannot retrieve the Google device code');
set local role service_role;
select public.save_tv_pair('test-handle','server-side-device-code',900,5);
select ok(public.poll_tv_pair('test-handle') = '{"pending":true}'::jsonb, 'polls respect Google minimum interval');
select ok(public.poll_tv_pair('missing-handle') is null, 'unknown handle cannot poll');
reset role;
update littleplay_private.tv_pairs set next_poll = now() - interval '1 second';
set local role service_role;
select ok(public.poll_tv_pair('test-handle')->>'code' = 'server-side-device-code', 'ready pairing is available to the service role');
select public.finish_tv_pair('test-handle',false);
select ok(public.poll_tv_pair('test-handle') is null, 'consumed pairing handle cannot be reused');
reset role;
select * from finish();
rollback;
