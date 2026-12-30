-- =====================================================================
-- 精算期限の通知（毎朝 9:00 に pg_cron が private.send_due_reminders() を呼ぶ）
--   ・期限の3日前〜当日〜過ぎて14日以内のグループで、支払いが残っている人だけに通知する
--   ・文面は「近づいています／今日が期限／過ぎています」
--   ・同じ日に何度呼んでも二重に通知しない
--   ・受け取る側・精算済みの人・期限が遠いグループには通知しない
--   実行: bash supabase/tests/local/run.sh
-- =====================================================================
\set ON_ERROR_STOP 1
\o /dev/null

create schema if not exists tests;
grant usage on schema tests to anon, authenticated;
create or replace function tests.eq(actual anyelement, expected anyelement, msg text) returns void
language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'FAIL: % (expected %, got %)', msg, expected, actual;
  end if;
  raise notice 'ok - %', msg;
end $$;
create or replace function tests.id(name text) returns uuid language sql stable as $$
  select current_setting('test.' || name)::uuid
$$;
grant execute on all functions in schema tests to anon, authenticated;

set test.p = '00000000-0000-4000-8000-0000000000d1';
set test.q = '00000000-0000-4000-8000-0000000000d2';
set test.r = '00000000-0000-4000-8000-0000000000d3';
insert into auth.users (id, email, raw_user_meta_data) values
  (tests.id('p'), 'due-p@example.com', '{"display_name":"Pさん"}'),
  (tests.id('q'), 'due-q@example.com', '{"display_name":"Qさん"}'),
  (tests.id('r'), 'due-r@example.com', '{"display_name":"Rさん"}');

\set as_p 'reset role; set request.jwt.claims = ''{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}''; set role authenticated;'
\set as_q 'reset role; set request.jwt.claims = ''{"sub":"00000000-0000-4000-8000-0000000000d2","role":"authenticated"}''; set role authenticated;'
\set as_r 'reset role; set request.jwt.claims = ''{"sub":"00000000-0000-4000-8000-0000000000d3","role":"authenticated"}''; set role authenticated;'

-- P が4つのグループを作り、Q（と R）が参加。どのグループも P が 3,000円 を立て替え、Q は 1,500円 を払う側
:as_p
select set_config('test.g_soon', public.create_group('期限が近い', null, 'house', 'green')::text, false);
select set_config('test.g_today', public.create_group('今日が期限', null, 'house', 'green')::text, false);
select set_config('test.g_over', public.create_group('期限切れ', null, 'house', 'green')::text, false);
select set_config('test.g_far', public.create_group('期限はまだ先', null, 'house', 'green')::text, false);
select set_config('test.t_soon', public.create_invitation(tests.id('g_soon'), 7, null), false);
select set_config('test.t_today', public.create_invitation(tests.id('g_today'), 7, null), false);
select set_config('test.t_over', public.create_invitation(tests.id('g_over'), 7, null), false);
select set_config('test.t_far', public.create_invitation(tests.id('g_far'), 7, null), false);
:as_q
select public.accept_invitation(current_setting('test.t_soon'));
select public.accept_invitation(current_setting('test.t_today'));
select public.accept_invitation(current_setting('test.t_over'));
select public.accept_invitation(current_setting('test.t_far'));
:as_r
-- R は「期限が近い」グループにいるが、立て替えの対象に入っていない（支払いなし）
select public.accept_invitation(current_setting('test.t_soon'));
:as_p
select public.save_expense(tests.id('g_soon'), '食材', 3000, tests.id('p'), 'food', current_date, null, 'equal', array[tests.id('p'), tests.id('q')]);
select public.save_expense(tests.id('g_today'), '食材', 3000, tests.id('p'), 'food', current_date, null, 'equal', array[tests.id('p'), tests.id('q')]);
select public.save_expense(tests.id('g_over'), '食材', 3000, tests.id('p'), 'food', current_date, null, 'equal', array[tests.id('p'), tests.id('q')]);
select public.save_expense(tests.id('g_far'), '食材', 3000, tests.id('p'), 'food', current_date, null, 'equal', array[tests.id('p'), tests.id('q')]);

-- 期限を決める（日本時間の今日を基準）
reset role;
update public.groups set settlement_due_date = (now() at time zone 'Asia/Tokyo')::date + 2 where id = tests.id('g_soon');
update public.groups set settlement_due_date = (now() at time zone 'Asia/Tokyo')::date where id = tests.id('g_today');
update public.groups set settlement_due_date = (now() at time zone 'Asia/Tokyo')::date - 3 where id = tests.id('g_over');
update public.groups set settlement_due_date = (now() at time zone 'Asia/Tokyo')::date + 10 where id = tests.id('g_far');
delete from public.notifications where type = 'due_reminder';

-- ---------- 毎朝の処理 ----------
select tests.eq(private.send_due_reminders() >= 3, true, '毎朝の処理が通知を作る');

select tests.eq((select count(*)::int from public.notifications where type = 'due_reminder' and user_id = tests.id('q') and group_id = tests.id('g_soon')), 1, '期限の2日前：払う人（Q）に通知');
select tests.eq((select title from public.notifications where type = 'due_reminder' and user_id = tests.id('q') and group_id = tests.id('g_soon')), '精算期限が近づいています', '2日前の文面');
select tests.eq((select body like '%1,500%' from public.notifications where type = 'due_reminder' and user_id = tests.id('q') and group_id = tests.id('g_soon')), true, '残っている金額（1,500円）が本文に入る');
select tests.eq((select link from public.notifications where type = 'due_reminder' and user_id = tests.id('q') and group_id = tests.id('g_soon')), '/groups/' || tests.id('g_soon') || '/settle', '通知を押すと精算画面へ');
select tests.eq((select title from public.notifications where type = 'due_reminder' and user_id = tests.id('q') and group_id = tests.id('g_today')), '今日が精算期限です', '当日の文面');
select tests.eq((select title from public.notifications where type = 'due_reminder' and user_id = tests.id('q') and group_id = tests.id('g_over')), '精算期限を過ぎています', '過ぎたときの文面');

select tests.eq((select count(*)::int from public.notifications where type = 'due_reminder' and group_id = tests.id('g_far')), 0, '期限が10日先のグループには通知しない');
select tests.eq((select count(*)::int from public.notifications where type = 'due_reminder' and user_id = tests.id('p')), 0, '受け取る側（P）には通知しない');
select tests.eq((select count(*)::int from public.notifications where type = 'due_reminder' and user_id = tests.id('r')), 0, '支払いのない人（R）には通知しない');

-- 同じ日にもう一度動いても二重にならない
select private.send_due_reminders();
select tests.eq((select count(*)::int from public.notifications where type = 'due_reminder' and user_id = tests.id('q')), 3, '同じ日に何度呼んでも二重に通知しない');

-- 本人は自分の通知を読める（RLS）、ほかの人の通知は見えない
:as_q
select tests.eq((select count(*)::int from public.notifications where type = 'due_reminder'), 3, 'Q は自分の期限通知を見られる');
:as_p
select tests.eq((select count(*)::int from public.notifications where type = 'due_reminder'), 0, 'P には Q の通知は見えない');
reset role;

\o
\echo '  精算期限の通知：OK'
