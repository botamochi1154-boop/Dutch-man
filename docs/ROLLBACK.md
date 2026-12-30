# 元に戻す方法

機能を試してやめたくなったときの戻し方。新しい機能は、反映前の状態に目印のブランチを作ってから入れる。

| 目印（ブランチ） | 意味 |
|---|---|
| `backup/pre-avatar` | アイコン選択を入れる前の状態（頭文字だけ） |
| `backup/with-character-icons` | キャラ画像10種から選べた版（2026-12-30 にやめた） |

## いちばん早い方法（Cloudflare の画面）

Workers & Pages → `dutch-man` → Deployments で、ひとつ前のデプロイの「…」→ **Rollback**。
数秒で前の版に戻る（GitHub のコードはそのまま。次に push すると新しい版がまた出る）。

## コードごと戻す

Claude に「アイコン機能をやめて元に戻して」と頼めばよい。手作業なら：

```bash
git revert -m 1 <アイコン機能のマージコミット>   # 履歴を残したまま取り消す
git push origin main                              # Cloudflare が自動で再デプロイ
```

## いまのアイコン（2026-12-30〜）

- 頭文字が同じ人がいると、自動で2文字にする（`avatarLabels`）
- 任意で線画の記号10種（葉・山・波・月・太陽・雲・羽・コーヒー・コンパス・いかり）を選べる。キーは `profiles.avatar_key` の p01〜p10 をそのまま使う

## データベース（アイコン機能）

`profiles.avatar_key` 列は空でも害はないので、残したままでよい。
コードは列が無くても止まらないようにしてある（無い場合は頭文字の表示に戻る）。
完全に消すなら、コードを戻したあとで SQL Editor から：

```sql
alter table public.profiles drop column if exists avatar_key;
```

## 記号アイコンをやめた（2026-12-30）
- 葉・山などの記号アイコンの選択をやめ、頭文字と色だけに戻した。データ（profiles.avatar_key）はそのまま残し、表示では使わない
- 戻す前の状態：`backup/pre-remove-marks`（e8db7e6）

## 再設定コード・メールの変更・期限通知のテスト（2026-12-30）
- メンバーが出す6桁の再設定コード、設定画面でのメールアドレスの変更を追加
- データベース：`private.reset_codes` と関数 `issue_reset_code` / `consume_reset_code` を追加（既存のテーブルは変更なし）
- Edge Function `account` を追加
- 戻す前の状態：`backup/pre-reset-codes`（13088fc）。画面を戻すだけならこのブランチの内容に戻せばよい（追加した表と関数は残っていても害はない）
