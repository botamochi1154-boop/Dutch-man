-- =====================================================================
-- メンバーが出す6桁の再設定コード
--   実行: bash supabase/tests/local/run.sh
-- =====================================================================
\set ON_ERROR_STOP 1
\o /dev/null

create schema if not exists tests;
create or replace function tests.eq(actual anyelement, expected anyelement, msg text) returns void
language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'FAIL: % (expected %, got %)', msg, expected, actual;
  end if;
  raise notice 'ok - %', msg;
end $$;
create or replace function tests.throws(q text, pattern text, msg text) returns void
language plpgsql as $$
begin
  begin
    execute q;
  exception when others then
    if sqlerrm ~* pattern then return; end if;
    raise exception 'FAIL: % (expected error ~ "%", got "%")', msg, pattern, sqlerrm;
  end;
  raise exception 'FAIL: % (expected error ~ "%", but it succeeded)', msg, pattern;
end $$;
create or replace function tests.id(name text) returns uuid language sql stable as $$
  select current_setting('test.' || name)::uuid
$$;
grant usage on schema tests to anon, authenticated, service_role;
grant execute on all functions in schema tests to anon, authenticated, service_role;

set test.k = '00000000-0000-4000-8000-0000000000e1';
set test.l = '00000000-0000-4000-8000-0000000000e2';
set test.m = '00000000-0000-4000-8000-0000000000e3';
insert into auth.users (id, email, raw_user_meta_data) values
  (tests.id('k'), 'reset-k@example.com', '{"display_name":"Kさん"}'),
  (tests.id('l'), 'reset-l@example.com', '{"display_name":"Lさん"}'),
  (tests.id('m'), 'reset-m@example.com', '{"display_name":"Mさん"}');
\set as_k 'reset role; set request.jwt.claims = ''{"sub":"00000000-0000-4000-8000-0000000000e1","role":"authenticated"}''; set role authenticated;'
\set as_l 'reset role; set request.jwt.claims = ''{"sub":"00000000-0000-4000-8000-0000000000e2","role":"authenticated"}''; set role authenticated;'
\set as_m 'reset role; set request.jwt.claims = ''{"sub":"00000000-0000-4000-8000-0000000000e3","role":"authenticated"}''; set role authenticated;'

-- K と L は同じグループ。M は無関係
:as_k
select set_config('test.g', public.create_group('再設定テスト', null, 'users', 'green')::text, false);
select set_config('test.tok', public.create_invitation(tests.id('g'), 7, null), false);
:as_l
select public.accept_invitation(current_setting('test.tok'));

-- 出せる相手・出せない相手
:as_k
select set_config('test.code', public.issue_reset_code(tests.id('l')), false);
select tests.eq(current_setting('test.code') ~ '^\d{6}$', true, 'K が L に6桁のコードを出せる');
select tests.throws(format('select public.issue_reset_code(%L)', tests.id('k')), 'SELF_RESET', '自分には出せない');
select tests.throws(format('select public.issue_reset_code(%L)', tests.id('m')), 'NOT_GROUP_MEMBER', '同じグループでない人には出せない');
select tests.throws($q$select public.consume_reset_code('reset-l@example.com', '000000')$q$, 'permission denied', 'ログイン中の利用者は使う関数を呼べない');
:as_m
select tests.throws(format('select public.issue_reset_code(%L)', tests.id('l')), 'NOT_GROUP_MEMBER', '部外者は出せない');
reset role;

select tests.eq((select code_hash !~ '^\d{6}$' from private.reset_codes where user_id = tests.id('l')), true, 'コードはハッシュで保存される');

-- サーバーの関数として使う
set role service_role;
select tests.eq(public.consume_reset_code('reset-l@example.com', '999999') is null or current_setting('test.code') = '999999', true, '違うコードでは通らない');
select tests.eq(public.consume_reset_code('reset-k@example.com', current_setting('test.code')), null::uuid, '別の人のメールでは通らない');
select tests.eq(public.consume_reset_code(' RESET-L@example.com ', current_setting('test.code')), tests.id('l'), '正しいコードで本人の ID が返る（大文字・空白は気にしない）');
select tests.eq(public.consume_reset_code('reset-l@example.com', current_setting('test.code')), null::uuid, '1回使ったら無効');
reset role;

-- 期限切れ・5回の間違いで無効
:as_k
select set_config('test.code2', public.issue_reset_code(tests.id('l')), false);
reset role;
update private.reset_codes set expires_at = now() - interval '1 second' where user_id = tests.id('l');
set role service_role;
select tests.eq(public.consume_reset_code('reset-l@example.com', current_setting('test.code2')), null::uuid, '30分を過ぎたら使えない');
reset role;
:as_k
select set_config('test.code3', public.issue_reset_code(tests.id('l')), false);
reset role;
set role service_role;
select public.consume_reset_code('reset-l@example.com', 'x') from generate_series(1, 5);
select tests.eq(public.consume_reset_code('reset-l@example.com', current_setting('test.code3')), null::uuid, '5回間違えたら正しいコードでも使えない');
reset role;

\o
\echo '  再設定コード：OK'
