import type { Track } from "../types";
import { norm } from "./text";

/** 前後の空白を取り、連続した空白を1つにする。先頭の # は外す */
export const cleanTag = (s: string) => s.replace(/^#+/, "").replace(/\s+/g, " ").trim();

export const sameTag = (a: string, b: string) => norm(a) === norm(b);

export const hasTag = (t: Track, tag: string) => (t.tags || []).some(x => sameTag(x, tag));

/** タグを足す（同じタグは重ねない） */
export function withTags(tags: string[] | undefined, add: string[]): string[] {
  const out = [...(tags || [])];
  for (const raw of add) {
    const tag = cleanTag(raw);
    if (tag && !out.some(x => sameTag(x, tag))) out.push(tag);
  }
  return out;
}

export const withoutTag = (tags: string[] | undefined, tag: string) => (tags || []).filter(x => !sameTag(x, tag));

/** ライブラリ内のタグと曲数。多い順 */
export function tagCounts(tracks: Track[]): { tag: string; count: number }[] {
  const m = new Map<string, { tag: string; count: number }>();
  for (const t of tracks) for (const tag of t.tags || []) {
    const k = norm(tag);
    const e = m.get(k);
    if (e) e.count++; else m.set(k, { tag, count: 1 });
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "ja"));
}
