# BPMナビ

レコードでDJをしながら、**次にかける曲のBPMと、今のテンポに合わせるためのピッチ％**をPCで確認するためのローカルアプリです。

BPMデータ提供：[Deezer](https://www.deezer.com) / [GetSongBPM.com](https://getsongbpm.com)

## できること

- 「今のテンポ」を基準に、どの曲も「合わせるなら±何％か」を表示（SL-1200などの±8%を超える曲は「範囲外」）
- NOW / NEXT の2デッキ表示と、ライブラリの曲リスト
- **メイン画面の検索欄はライブラリだけを探す**（通信なし）。見つからなければ Tab で追加画面へ
- **「＋ 曲を追加」画面**（開いたまま続けて追加できる）
  - ネットで検索：曲名や「アーティスト - 曲名」でDeezer（とGetSongBPM）を検索し、Enterで追加。登録済みの曲は「登録済み」と表示
  - まとめて追加：「アーティスト - 曲名」を複数行貼る → 自動でBPMを探し、見つからない曲だけ確認
  - 手入力：見つからない曲はBPMを入力
  - 「追加したら次の曲（NEXT）にする」は選べる（初期設定はしない）
- **2つのサービスで照らし合わせ**：DeezerとGetSongBPMの値が一致すれば「2社一致」、ずれていれば（倍・半分を含む）「要確認」の印
- BPMの出どころ（DZ = Deezer / GS = GetSongBPM / 手 = 手入力）を曲ごとに記録
- **タグで整理**：「ヒップホップ」「90s」などのタグを付け、リスト上部のタグを押して絞り込み（複数押すと全部付いている曲）。検索欄で `#タグ名` と打つとタグだけで探せる
  - タグの付け方：「修正」画面、または「選んでタグ付け」で複数の曲にまとめて
  - タグで絞り込んでいる間に追加した曲には、そのタグが自動で付く
- **並び順**：自動（まだかけていなければBPM順、かけ始めたらつなぎやすい順）／BPM順／アーティスト順／追加した順。かけ済みの曲は下へ

## キー操作

| キー | 動作 |
|---|---|
| 文字入力 → `↑` `↓` → `Enter` | ライブラリから曲を探して次の曲に設定 |
| `Tab`（ライブラリに見つからないとき） | その文字でネット検索の追加画面を開く |
| `Space`（入力欄が空のとき） | 次の曲をかける（ピッチを引き継ぎ、テンポはそのまま） |
| `Shift` + `Space` | 次の曲をピッチ0でかけ、テンポをその曲のBPMに切り替える |
| `+` / `−` | 今のテンポを0.1ずつ調整 |
| `Esc` | 検索をクリア／追加画面を閉じる |

必要ピッチ ＝（今のテンポ ÷ 曲のBPM − 1）× 100

## セットアップ（Mac）

1. Node.js 20.19以上を入れる（ターミナルで `node -v`。なければ https://nodejs.org からLTS版）
2. クローンする
   ```
   git clone https://github.com/yoshibuchishohei/bpm-navi.git
   ```
3. `start.command` をダブルクリック。初回は必要なものを自動でインストール・ビルドしてから、ブラウザで http://localhost:3000 が開きます

Deezerはキー不要なので、これだけで使えます。終了は、起動したターミナルで `Ctrl` + `C`。

### GetSongBPM を追加する（任意）

APIキーがあれば、Deezerと照らし合わせができるようになります。

```
cp .env.example .env
open -e .env   # GETSONGBPM_API_KEY= にキーを書いて保存し、起動し直す
```

## 構成

```
server.js            ローカルサーバー（外部ライブラリなし）。画面の配信、BPM検索、保存
providers/           BPMの取得先（deezer.js / getsongbpm.js）。同じ形の結果を返す
web/                 画面（React + TypeScript、Vite でビルド）
  src/App.tsx        画面全体とキー操作
  src/useAppState.ts 曲リスト・テンポ・NOW/NEXTの状態と保存
  src/components/    Deck / TrackList / AddPanel / TrackEditor / BulkAdd / TagBar / TagInput
  src/lib/           ピッチ計算、API呼び出し、表示用ラベル
```

- 開発するとき：ターミナルを2つ開き、`npm start`（サーバー）と `npm run dev`（画面。http://localhost:5173 で即時反映）
- 型チェック：`npm run typecheck`

## データの保存先

- 曲リスト：`~/BPMNavi/library.json`（リポジトリの外なので、コードを更新しても消えません）
- 1日1回、`~/BPMNavi/backup/` に自動でバックアップ
- ネット検索の結果：`~/BPMNavi/lookup-cache.json`（同じ検索で何度も問い合わせないため）
