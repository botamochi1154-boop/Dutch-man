# 元に戻す方法

機能を試してやめたくなったときの戻し方。新しい機能は、反映前の状態に目印のブランチを作ってから入れる。

| 目印（ブランチ） | 意味 |
|---|---|
| `backup/pre-avatar` | アイコン選択（キャラ画像）を入れる前の状態 |

## いちばん早い方法（Cloudflare の画面）

Workers & Pages → `dutch-man` → Deployments で、ひとつ前のデプロイの「…」→ **Rollback**。
数秒で前の版に戻る（GitHub のコードはそのまま。次に push すると新しい版がまた出る）。

## コードごと戻す

Claude に「アイコン機能をやめて元に戻して」と頼めばよい。手作業なら：

```bash
git revert -m 1 <アイコン機能のマージコミット>   # 履歴を残したまま取り消す
git push origin main                              # Cloudflare が自動で再デプロイ
```

## データベース（アイコン機能）

`profiles.avatar_key` 列は空でも害はないので、残したままでよい。
コードは列が無くても止まらないようにしてある（無い場合は頭文字の表示に戻る）。
完全に消すなら、コードを戻したあとで SQL Editor から：

```sql
alter table public.profiles drop column if exists avatar_key;
```
