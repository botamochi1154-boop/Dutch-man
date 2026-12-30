-- =====================================================================
-- メールを使わないパスワードの再設定
--   Supabase の標準のメール送信はプロジェクトのチームメンバーにしか届かず、独自のメール送信（SMTP）も未設定のため、
--   同じグループのメンバーが「6桁の再設定コード」を出し、本人がログイン画面で使う方式を加える。
--   ・コードは 30 分有効。DB にはハッシュだけ保存。5回間違えると無効
--   ・出せるのは「いま同じグループにいる人」に対してだけ。自分には出せない
--   ・使う関数（consume）はサーバーの関数（Edge Function「account」）からだけ呼べる
-- =====================================================================

create table if not exists private.reset_codes (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  code_hash  text not null,
  issued_by  uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null,
  attempts   int not null default 0
);
revoke all on table private.reset_codes from public, anon, authenticated;

create or replace function public.issue_reset_code(p_user_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  b bytea := extensions.gen_random_bytes(4);
  v_code text;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001'; end if;
  if p_user_id = v_uid then raise exception 'SELF_RESET' using errcode = 'P0001'; end if;
  if not exists (
    select 1 from public.group_members me
    join public.group_members them on them.group_id = me.group_id
    where me.user_id = v_uid and me.left_at is null and them.user_id = p_user_id and them.left_at is null
  ) then
    raise exception 'NOT_GROUP_MEMBER' using errcode = 'P0001';
  end if;
  v_code := lpad(((((get_byte(b, 0)::bigint << 24) | (get_byte(b, 1) << 16) | (get_byte(b, 2) << 8) | get_byte(b, 3)) % 1000000))::text, 6, '0');
  insert into private.reset_codes (user_id, code_hash, issued_by, expires_at, attempts)
  values (p_user_id, extensions.crypt(v_code, extensions.gen_salt('bf', 8)), v_uid, now() + interval '30 minutes', 0)
  on conflict (user_id) do update set code_hash = excluded.code_hash, issued_by = excluded.issued_by,
    expires_at = excluded.expires_at, attempts = 0;
  return v_code;
end $$;

create or replace function public.consume_reset_code(p_email text, p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; r private.reset_codes;
begin
  select id into v_user from auth.users where lower(email) = lower(btrim(coalesce(p_email, ''))) limit 1;
  if v_user is null then return null; end if;
  select * into r from private.reset_codes where user_id = v_user for update;
  if r.user_id is null then return null; end if;
  if r.expires_at < now() or r.attempts >= 5 then
    delete from private.reset_codes where user_id = v_user;
    return null;
  end if;
  if extensions.crypt(coalesce(p_code, ''), r.code_hash) <> r.code_hash then
    update private.reset_codes set attempts = attempts + 1 where user_id = v_user;
    return null;
  end if;
  delete from private.reset_codes where user_id = v_user;
  return v_user;
end $$;

revoke all on function public.issue_reset_code(uuid), public.consume_reset_code(text, text) from public, anon, authenticated;
grant execute on function public.issue_reset_code(uuid) to authenticated;
grant execute on function public.consume_reset_code(text, text) to service_role;
