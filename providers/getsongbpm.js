// GetSongBPM：APIキーが .env にあるときだけ使う
"use strict";

const key = () => process.env.GETSONGBPM_API_KEY || "";
// 公式ドキュメントにURLが2種類載っているため、最初が通信エラーならもう一方を試す
const BASES = (process.env.GETSONGBPM_BASE ? [process.env.GETSONGBPM_BASE] : ["https://api.getsong.co", "https://api.getsongbpm.com"])
  .map(b => b.replace(/\/$/, ""));

async function search({ artist, song }) {
  const params = new URLSearchParams({ api_key: key(), limit: "15" });
  if (artist) { params.set("type", "both"); params.set("lookup", `song:${song} artist:${artist}`); }
  else { params.set("type", "song"); params.set("lookup", song); }
  let res, lastErr;
  for (const base of BASES) {
    try { res = await fetch(`${base}/search/?${params}`, { headers: { "X-API-KEY": key() } }); break; }
    catch (e) { lastErr = e; }
  }
  if (!res) throw new Error(`GetSongBPM に接続できません（${lastErr && lastErr.message}）`);
  if (!res.ok) throw new Error(`GetSongBPM が ${res.status} を返しました`);
  const body = await res.json();
  const list = Array.isArray(body.search) ? body.search : []; // 0件のときは {search:{error:...}} が返る
  return list.map(s => ({
    source: "getsongbpm",
    id: String(s.id || ""),
    artist: (s.artist && s.artist.name) || "",
    title: s.title || "",
    album: (s.album && s.album.title) || "",
    bpm: Number(s.tempo) > 0 ? Number(s.tempo) : null,
  }));
}

module.exports = { name: "getsongbpm", label: "GetSongBPM", enabled: () => !!key(), search };
