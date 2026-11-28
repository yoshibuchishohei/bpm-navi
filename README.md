# BPMナビ

レコードでDJをしながら、**次にかける曲のBPMと、今のテンポに合わせるためのピッチ％**をPCで確認するためのローカルアプリです。

BPMデータ提供：[Deezer](https://www.deezer.com) / [GetSongBPM.com](https://getsongbpm.com)

## できること

- 「今のテンポ」を基準に、どの曲も「合わせるなら±何％か」を表示（SL-1200などの±8%を超える曲は「範囲外」）
- NOW / NEXT の2デッキ表示と、つなぎやすい順の曲リスト
- 曲名を打つと、ライブラリとネットの候補をBPM付きで表示 → Enterで追加して次の曲に
- **2つのサービスで照らし合わせ**：DeezerとGetSongBPMの値が一致すれば「2社一致」、ずれていれば（倍・半分を含む）「要確認」の印
- BPMの出どころ（DZ = Deezer / GS = GetSongBPM / 手 = 手入力）を曲ごとに記録
- 「アーティスト - 曲名」を複数行貼ってまとめて追加（見つからない曲だけ確認）
- 見つからない曲はBPMを手入力
- **タグで整理**：「ヒップホップ」「90s」などのタグを付け、リスト上部のタグを押して絞り込み（複数押すと全部付いている曲）。検索欄で `#タグ名` と打つとタグだけで探せる（普通の検索でもタグに当たる）
  - タグの付け方：「修正」画面、または「選んでタグ付け」で複数の曲にまとめて
  - タグで絞り込んでいる間に追加した曲には、そのタグが自動で付く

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
  src/components/    Deck / TrackList / TrackEditor / BulkAdd
  src/lib/           ピッチ計算、API呼び出し、表示用ラベル
```

- 開発するとき：ターミナルを2つ開き、`npm start`（サーバー）と `npm run dev`（画面。http://localhost:5173 で即時反映）
- 型チェック：`npm run typecheck`

## データの保存先

- 曲リスト：`~/BPMNavi/library.json`（リポジトリの外なので、コードを更新しても消えません）
- 1日1回、`~/BPMNavi/backup/` に自動でバックアップ
- ネット検索の結果：`~/BPMNavi/lookup-cache.json`（同じ検索で何度も問い合わせないため）
