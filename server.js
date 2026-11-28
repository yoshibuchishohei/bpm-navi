// BPMナビ ローカルサーバー（外部ライブラリなし）
// - web/dist（Reactでビルドした画面）を配信
// - Deezer / GetSongBPM に問い合わせ、結果を照らし合わせて返す
// - 曲リストを ~/BPMNavi/library.json に保存
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");

// ---- .env 読み込み ----
const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const providers = [require("./providers/getsongbpm"), require("./providers/deezer")];

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(os.homedir(), "BPMNavi");
const STATE_FILE = path.join(DATA_DIR, "library.json");
const CACHE_FILE = path.join(DATA_DIR, "lookup-cache.json");
const PUBLIC_DIR = path.join(__dirname, "web", "dist");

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

// ---- 検索と照らし合わせ ----
const norm = s => String(s || "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, "");

function parseQuery(q) {
  // 「アーティスト - 曲名」なら両方で検索、それ以外は曲名（キーワード）で検索
  const parts = q.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) return { artist: parts[0].trim(), song: parts.slice(1).join(" - ").trim() };
  return { artist: "", song: q.trim() };
}

// 2つの値を比べて判定する
function judge(sources) {
  const vals = Object.values(sources).filter(v => v != null);
  if (vals.length === 0) return "none";
  if (vals.length === 1) return "single";
  const [a, b] = vals, r = a / b;
  if (Math.abs(r - 1) <= 0.02) return "match";
  if (Math.abs(r - 2) <= 0.04 || Math.abs(r - 0.5) <= 0.01) return "double";
  return "mismatch";
}

async function lookup(q) {
  const active = providers.filter(p => p.enabled());
  const cacheKey = active.map(p => p.name).join("+") + "|" + q.trim().toLowerCase();
  if (cache[cacheKey]) return { results: cache[cacheKey], warnings: [] };

  const parsed = parseQuery(q);
  const settled = await Promise.allSettled(active.map(p => p.search(parsed)));
  const warnings = [];
  const merged = new Map();
  settled.forEach((s, i) => {
    if (s.status === "rejected") { warnings.push(`${active[i].label}: ${s.reason && s.reason.message}`); return; }
    for (const r of s.value) {
      const key = norm(r.artist) + "|" + norm(r.title);
      let e = merged.get(key);
      if (!e) { e = { artist: r.artist, title: r.title, album: r.album, sources: {}, ids: {} }; merged.set(key, e); }
      if (!(r.source in e.sources)) { e.sources[r.source] = r.bpm; e.ids[r.source] = r.id; }
    }
  });

  const results = [...merged.values()].map(e => {
    const bpmSource = e.sources.getsongbpm != null ? "getsongbpm" : e.sources.deezer != null ? "deezer" : null;
    return { ...e, bpm: bpmSource ? e.sources[bpmSource] : null, bpmSource, check: judge(e.sources) };
  });
  // 2社一致 → 片方のみ → ずれあり → 不明 の順に並べる
  const rank = { match: 0, single: 1, double: 2, mismatch: 2, none: 3 };
  results.sort((a, b) => rank[a.check] - rank[b.check]);

  if (!warnings.length) { cache[cacheKey] = results; saveCacheSoon(); } // エラーのときは保存しない
  return { results, warnings };
}

// ---- HTTP ----
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2" };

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
      return send(res, 200, { providers: providers.map(p => ({ name: p.name, label: p.label, enabled: p.enabled() })), dataDir: DATA_DIR });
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
      if (q.length < 2) return send(res, 200, { results: [], warnings: [] });
      return send(res, 200, await lookup(q));
    }
    if (url.pathname.startsWith("/api/")) return send(res, 404, { error: "not found" });

    // 画面（ビルド済みファイル）
    if (!fs.existsSync(path.join(PUBLIC_DIR, "index.html"))) {
      return send(res, 503, "画面がまだビルドされていません。start.command で起動するか、npm run build を実行してください。", "text/plain; charset=utf-8");
    }
    const p = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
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
  console.log("BPMの取得先: " + providers.map(p => `${p.label}（${p.enabled() ? "有効" : "未設定"}）`).join("、"));
  console.log("終了するには このウィンドウで Ctrl+C を押してください。");
});
