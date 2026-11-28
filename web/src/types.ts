export type ProviderName = "deezer" | "getsongbpm";
export type BpmSource = ProviderName | "manual";
/** match: 2社一致 / single: 1社のみ / double: 倍・半分の差 / mismatch: ずれあり / none: BPM不明 */
export type CheckStatus = "match" | "single" | "double" | "mismatch" | "none";

export interface Track {
  id: string;
  artist: string;
  title: string;
  bpm: number;
  bpmSource: BpmSource;
  sources?: Partial<Record<ProviderName, number | null>>;
  check?: CheckStatus;
  played: boolean;
  added: string;
}

export interface AppState {
  tracks: Track[];
  /** 今鳴っているテンポ。まだ何もかけていなければ null */
  tempo: number | null;
  now: { id: string; pitch: number } | null;
  next: string | null;
  seq: number;
}

export interface LookupResult {
  artist: string;
  title: string;
  album?: string;
  bpm: number | null;
  bpmSource: ProviderName | null;
  sources: Partial<Record<ProviderName, number | null>>;
  ids: Partial<Record<ProviderName, string>>;
  check: CheckStatus;
}

export interface ProviderStatus {
  name: ProviderName;
  label: string;
  enabled: boolean;
}

/** リストに並ぶ1行：ライブラリの曲か、検索で見つかった候補 */
export type ListItem = { kind: "local"; track: Track } | { kind: "remote"; result: LookupResult };
