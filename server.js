// BPMナビ ローカルサーバー
// - public/ の画面を配信
// - GetSongBPM への問い合わせを中継（APIキーはここだけで使う）
// - 曲リストを ~/BPMNavi/library.json に保存
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");

// ---- .env 読み込み（外部ライブラリなし） ----
const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const PORT = Number(process.env.PORT) || 3000;
const API_KEY = process.env.GETSONGBPM_API_KEY || "";
const API_BASES = (process.env.GETSONGBPM_BASE ? [process.env.GETSONGBPM_BASE] : ["https://api.getsong.co", "https://api.getsongbpm.com"])
  .map(b => b.replace(/\/$/, ""));
const DATA_DIR = process.env.DATA_DIR || path.join(os.homedir(), "BPMNavi");
const STATE_FILE = path.join(DATA_DIR, "library.json");
const CACHE_FILE = path.join(DATA_DIR, "lookup-cache.json");
const PUBLIC_DIR = path.join(__dirname, "public");

fs.mkdirSync(DATA_DIR, { recursive: true });

// ---- 保存まわり ----
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
function writeJsonAtomic(file, data) {
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}
function backupOncePerDay() {
  if (!fs.existsSync(STATE_FILE)) return;
  const day = new Date().toISOString().slice(0, 10);
  const dir = path.join(DATA_DIR, "backup");
  const dest = path.join(dir, `library-${day}.json`);
  if (fs.existsSync(dest)) return;
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(STATE_FILE, dest);
}

let cache = readJson(CACHE_FILE, {});
let cacheTimer = null;
function saveCacheSoon() {
  clearTimeout(cacheTimer);
  cacheTimer = setTimeout(() => writeJsonAtomic(CACHE_FILE, cache), 500);
}

// ---- GetSongBPM ----
function parseQuery(q) {
  // 「アーティスト - 曲名」なら両方で検索、それ以外は曲名で検索
  const parts = q.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) return { artist: parts[0].trim(), song: parts.slice(1).join(" - ").trim() };
  return { artist: "", song: q.trim() };
}

async function lookup(q) {
  const key = q.trim().toLowerCase();
  if (cache[key]) return cache[key];
  const { artist, song } = parseQuery(q);
  const params = new URLSearchParams({ api_key: API_KEY });
  if (artist) { params.set("type", "both"); params.set("lookup", `song:${song} artist:${artist}`); }
  else { params.set("type", "song"); params.set("lookup", song); }
  params.set("limit", "15");
  // 公式ドキュメントにURLが2種類載っているため、最初が通信エラーならもう一方を試す
  let res, lastErr;
  for (const base of API_BASES) {
    try { res = await fetch(`${base}/search/?${params}`, { headers: { "X-API-KEY": API_KEY } }); break; }
    catch (e) { lastErr = e; }
  }
  if (!res) throw new Error(`GetSongBPM に接続できません（${lastErr && lastErr.message}）`);
  if (!res.ok) throw new Error(`GetSongBPM が ${res.status} を返しました`);
  const body = await res.json();
  const list = Array.isArray(body.search) ? body.search : [];
  const results = list
    .map(s => ({
      gsId: s.id,
      title: s.title || "",
      artist: (s.artist && s.artist.name) || "",
      bpm: Number(s.tempo) || null,
      uri: s.uri || "",
    }))
    .filter(r => r.bpm);
  cache[key] = results;
  saveCacheSoon();
  return results;
}

// ---- HTTP ----
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };

function send(res, code, data, type = "application/json; charset=utf-8") {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof data === "string" || Buffer.isBuffer(data) ? data : JSON.stringify(data));
}

function readBody(req, limit = 5e6) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", c => { size += c.length; if (size > limit) { reject(new Error("too large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (url.pathname === "/api/status" && req.method === "GET") {
      return send(res, 200, { hasKey: !!API_KEY, dataDir: DATA_DIR });
    }
    if (url.pathname === "/api/state" && req.method === "GET") {
      return send(res, 200, readJson(STATE_FILE, null));
    }
    if (url.pathname === "/api/state" && req.method === "PUT") {
      const data = JSON.parse(await readBody(req));
      if (!data || !Array.isArray(data.tracks)) return send(res, 400, { error: "形式が正しくありません" });
      backupOncePerDay();
      writeJsonAtomic(STATE_FILE, data);
      return send(res, 200, { ok: true });
    }
    if (url.pathname === "/api/lookup" && req.method === "GET") {
      const q = (url.searchParams.get("q") || "").trim();
      if (q.length < 2) return send(res, 200, { results: [] });
      if (!API_KEY) return send(res, 200, { results: [], error: "APIキーが未設定です（.env の GETSONGBPM_API_KEY）" });
      try { return send(res, 200, { results: await lookup(q) }); }
      catch (e) { return send(res, 200, { results: [], error: e.message }); }
    }
    // 静的ファイル
    let p = url.pathname === "/" ? "/index.html" : url.pathname;
    const file = path.normalize(path.join(PUBLIC_DIR, p));
    if (!file.startsWith(PUBLIC_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, "Not found", "text/plain");
    return send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || "application/octet-stream");
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: "サーバーでエラーが起きました" });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`BPMナビ起動中: http://localhost:${PORT}`);
  console.log(`データの保存先: ${DATA_DIR}`);
  if (!API_KEY) console.log("※ GetSongBPM の APIキーが未設定です。.env に GETSONGBPM_API_KEY を書くと自動取得が使えます。");
  console.log("終了するには このウィンドウで Ctrl+C を押してください。");
});
