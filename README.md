# BPMナビ

レコードでDJをしながら、**次にかける曲のBPMと、今のテンポに合わせるためのピッチ％**をPCで確認するためのローカルアプリです。

BPMデータ提供：[GetSongBPM.com](https://getsongbpm.com)

## できること

- 「今のテンポ」を基準に、どの曲も「合わせるなら±何％か」を表示（SL-1200などの±8%を超える曲は「範囲外」）
- NOW / NEXT の2デッキ表示と、つなぎやすい順の曲リスト
- 曲名を打つと、ライブラリとGetSongBPMの候補をBPM付きで表示 → Enterで追加して次の曲に
- 「アーティスト - 曲名」を複数行貼ってまとめて追加（見つからない曲だけ確認）
- 見つからない曲はBPMを手入力

## キー操作

| キー | 動作 |
|---|---|
| 文字入力 → `↑` `↓` → `Enter` | 曲を探して次の曲に設定（なければ追加） |
| `Space`（入力欄が空のとき） | 次の曲をかける（ピッチを引き継ぎ、テンポはそのまま） |
| `Shift` + `Space` | 次の曲をピッチ0でかけ、テンポをその曲のBPMに切り替える |
| `+` / `−` | 今のテンポを0.1ずつ調整 |
| `Esc` | 検索をクリア |

必要ピッチ ＝（今のテンポ ÷ 曲のBPM − 1）× 100

## セットアップ（Mac）

1. Node.js 18以上を入れる（ターミナルで `node -v` が表示されればOK。なければ https://nodejs.org からLTS版）
2. このリポジトリをクローンする
   ```
   git clone https://github.com/yoshibuchishohei/bpm-navi.git
   ```
3. `.env.example` をコピーして `.env` を作り、GetSongBPMのAPIキーを書く
   ```
   cd bpm-navi
   cp .env.example .env
   open -e .env
   ```
4. 起動する：`start.command` をダブルクリック（またはターミナルで `npm start`）。ブラウザで http://localhost:3000 が開きます

終了するときは、起動したターミナルのウィンドウで `Ctrl` + `C` を押します。

## データの保存先

- 曲リスト：`~/BPMNavi/library.json`（リポジトリの外なので、コードを更新しても消えません）
- 1日1回、`~/BPMNavi/backup/` に自動でバックアップします
- GetSongBPMの検索結果は `~/BPMNavi/lookup-cache.json` に保存し、同じ検索で何度も問い合わせないようにしています
