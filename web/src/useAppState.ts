import { useCallback, useEffect, useRef, useState } from "react";
import type { AppState, BpmSource, CheckStatus, ProviderName, SortMode, Track } from "./types";
import { getState, putState } from "./lib/api";
import { needPitch, r1 } from "./lib/pitch";
import { norm } from "./lib/text";
import { withTags, withoutTag } from "./lib/tags";

const empty = (): AppState => ({ tracks: [], tempo: null, now: null, next: null, seq: 0 });

/** 古い形式（初版）の保存データを今の形にそろえる */
function migrate(data: Partial<AppState> | null): AppState {
  const s = { ...empty(), ...(data || {}) };
  s.tracks = (s.tracks || []).map((t: Track & { gsId?: string }) => ({
    ...t,
    bpmSource: t.bpmSource ?? (t.gsId ? "getsongbpm" : "manual"),
    played: !!t.played,
    added: t.added ?? new Date().toISOString(),
  }));
  return s;
}

export interface NewTrack {
  artist: string;
  title: string;
  bpm: number;
  bpmSource: BpmSource;
  sources?: Partial<Record<ProviderName, number | null>>;
  check?: CheckStatus;
  tags?: string[];
}

export type SaveStatus = "" | "saving" | "saved" | "error";

export function useAppState() {
  const [state, setState] = useState<AppState>(empty);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("");
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    getState()
      .then(d => setState(migrate(d)))
      .catch(() => setLoadError(true))
      .finally(() => setLoaded(true));
  }, []);

  // 変更のたびに少し待ってから保存
  useEffect(() => {
    if (!loaded || loadError) return;
    setSaveStatus("saving");
    const t = setTimeout(() => {
      putState(state).then(ok => setSaveStatus(ok ? "saved" : "error")).catch(() => setSaveStatus("error"));
    }, 400);
    return () => clearTimeout(t);
  }, [state, loaded, loadError]);

  const findSame = (s: AppState, artist: string, title: string) =>
    s.tracks.find(t => norm(t.artist) === norm(artist) && norm(t.title) === norm(title));

  /** 追加して id を返す（同じ曲がすでにあればその id） */
  const addTrack = useCallback((n: NewTrack): string => {
    const s = stateRef.current;
    const ex = findSame(s, n.artist, n.title);
    if (ex) {
      // すでにある曲：新しいタグだけ足す
      if (n.tags?.length) {
        const next = { ...s, tracks: s.tracks.map(t => (t.id === ex.id ? { ...t, tags: withTags(t.tags, n.tags!) } : t)) };
        stateRef.current = next;
        setState(next);
      }
      return ex.id;
    }
    const t: Track = { id: "t" + s.seq, ...n, tags: withTags([], n.tags || []), bpm: r1(n.bpm), played: false, added: new Date().toISOString() };
    const next = { ...s, tracks: [...s.tracks, t], seq: s.seq + 1 };
    stateRef.current = next; // 同じ処理の中で続けて追加しても id が重ならないように
    setState(next);
    return t.id;
  }, []);

  const update = useCallback((fn: (s: AppState) => AppState) => {
    const next = fn(stateRef.current);
    stateRef.current = next;
    setState(next);
  }, []);

  const setNext = useCallback((id: string | null) => update(s => ({ ...s, next: id })), [update]);

  /** 次の曲をかける。zero=true ならピッチ0でかけ、テンポをその曲のBPMにする */
  const play = useCallback((zero: boolean): Track | null => {
    const s = stateRef.current;
    const x = s.tracks.find(t => t.id === s.next);
    if (!x) return null;
    let tempo = s.tempo, pitch: number;
    if (zero || tempo == null) { pitch = 0; tempo = x.bpm; }
    else pitch = r1(needPitch(tempo, x.bpm)!);
    update(st => ({
      ...st,
      tempo,
      now: { id: x.id, pitch },
      next: null,
      tracks: st.tracks.map(t => (t.id === x.id ? { ...t, played: true } : t)),
    }));
    return x;
  }, [update]);

  /** 今のテンポを動かす（曲の途中でピッチフェーダーを動かしたとき） */
  const nudge = useCallback((d: number) => update(s => {
    if (s.tempo == null) return s;
    const tempo = r1(s.tempo + d);
    const n = s.now && s.tracks.find(t => t.id === s.now!.id);
    return { ...s, tempo, now: s.now && n ? { ...s.now, pitch: r1((tempo / n.bpm - 1) * 100) } : s.now };
  }), [update]);

  const updateTrack = useCallback((id: string, patch: Partial<Track>) =>
    update(s => ({ ...s, tracks: s.tracks.map(t => (t.id === id ? { ...t, ...patch } : t)) })), [update]);

  const deleteTrack = useCallback((id: string) =>
    update(s => ({ ...s, tracks: s.tracks.filter(t => t.id !== id), next: s.next === id ? null : s.next, now: s.now?.id === id ? null : s.now })), [update]);

  const resetSession = useCallback(() =>
    update(s => ({ ...s, tempo: null, now: null, next: null, tracks: s.tracks.map(t => ({ ...t, played: false })) })), [update]);

  const setSortMode = useCallback((m: SortMode) => update(s => ({ ...s, sortMode: m })), [update]);

  const setFilterTags = useCallback((tags: string[]) => update(s => ({ ...s, filterTags: tags })), [update]);

  /** 複数の曲にタグを付ける／外す */
  const tagTracks = useCallback((ids: string[], tag: string, add: boolean) => update(s => ({
    ...s,
    tracks: s.tracks.map(t => (ids.includes(t.id) ? { ...t, tags: add ? withTags(t.tags, [tag]) : withoutTag(t.tags, tag) } : t)),
  })), [update]);

  const inLibrary = useCallback((artist: string, title: string) => !!findSame(stateRef.current, artist, title), []);

  return { state, loaded, loadError, saveStatus, addTrack, setNext, play, nudge, updateTrack, deleteTrack, resetSession, inLibrary, setFilterTags, tagTracks, setSortMode };
}
