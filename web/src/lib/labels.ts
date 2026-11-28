import type { BpmSource, CheckStatus, LookupResult } from "../types";

export const sourceLabel: Record<BpmSource, string> = {
  deezer: "Deezer",
  getsongbpm: "GetSongBPM",
  manual: "手入力",
};

export const sourceShort: Record<BpmSource, string> = { deezer: "DZ", getsongbpm: "GS", manual: "手" };

/** 要確認かどうか（2社の値がずれている） */
export const needsCheck = (c?: CheckStatus) => c === "mismatch" || c === "double";

export function checkText(r: Pick<LookupResult, "check" | "sources">): string {
  const v = (n?: number | null) => (n == null ? "—" : String(n));
  switch (r.check) {
    case "match": return "2社一致";
    case "single": return r.sources.getsongbpm != null ? "GetSongBPMのみ" : "Deezerのみ";
    case "double": return `倍・半分の差（GS ${v(r.sources.getsongbpm)} / DZ ${v(r.sources.deezer)}）`;
    case "mismatch": return `ずれあり（GS ${v(r.sources.getsongbpm)} / DZ ${v(r.sources.deezer)}）`;
    case "none": return "BPM不明";
  }
}
