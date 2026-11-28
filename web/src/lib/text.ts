/** 比較用に記号・空白・大小文字の違いをならす */
export const norm = (s: string) =>
  String(s || "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, "");

/** 「アーティスト - 曲名」を分ける。区切りがなければ曲名だけとみなす */
export function splitArtistTitle(text: string): { artist: string; title: string } {
  const parts = text.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) return { artist: parts[0].trim(), title: parts.slice(1).join(" - ").trim() };
  return { artist: "", title: text.trim() };
}
