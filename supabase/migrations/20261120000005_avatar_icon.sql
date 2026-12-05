-- ============================================================
-- プロフィールのアイコン（アプリ内のプリセットから選択）
-- avatar_key が null の場合は従来どおり頭文字と avatar_color で表示する
-- ============================================================
alter table public.profiles
  add column if not exists avatar_key text
  check (avatar_key is null or avatar_key in ('p01','p02','p03','p04','p05','p06','p07','p08','p09','p10'));

grant update (display_name, avatar_color, avatar_key) on public.profiles to authenticated;
