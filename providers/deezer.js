// Deezer：APIキー不要。検索結果にはBPMがないので、上位の曲ごとに詳細を取りにいく
"use strict";

const BASE = (process.env.DEEZER_BASE || "https://api.deezer.com").replace(/\/$/, "");
const DETAIL_LIMIT = 5; // 1回の検索で詳細を取る曲数（Deezerの上限はおよそ5秒で50回）

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Deezer が ${res.status} を返しました`);
  const body = await res.json();
  if (body && body.error) throw new Error(`Deezer エラー: ${body.error.message || body.error.type || "不明"}`);
  return body;
}

async function searchRaw(q) {
  const body = await getJson(`${BASE}/search?${new URLSearchParams({ q, limit: "10" })}`);
  return Array.isArray(body.data) ? body.data : [];
}

async function search({ artist, song }) {
  // まず「アーティスト＋曲名」の絞り込み検索、0件なら普通のキーワード検索
  let hits = artist ? await searchRaw(`artist:"${artist}" track:"${song}"`) : [];
  if (!hits.length) hits = await searchRaw(artist ? `${artist} ${song}` : song);
  const top = hits.slice(0, DETAIL_LIMIT);
  const details = await Promise.all(top.map(h => getJson(`${BASE}/track/${h.id}`).catch(() => null)));
  return top.map((h, i) => {
    const bpm = details[i] && Number(details[i].bpm);
    return {
      source: "deezer",
      id: String(h.id),
      artist: (h.artist && h.artist.name) || "",
      title: h.title || "",
      album: (h.album && h.album.title) || "",
      bpm: bpm > 0 ? Math.round(bpm * 10) / 10 : null, // 0 は「不明」
    };
  });
}

module.exports = { name: "deezer", label: "Deezer", enabled: () => true, search };
