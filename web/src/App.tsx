import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { ListItem, LookupResult, ProviderStatus, Track } from "./types";
import { useAppState } from "./useAppState";
import { lookup, getStatus } from "./lib/api";
import { needPitch, r1, isOutOfRange } from "./lib/pitch";
import { norm, splitArtistTitle } from "./lib/text";
import { Deck } from "./components/Deck";
import { TrackList } from "./components/TrackList";
import { TrackEditor, type EditorInit } from "./components/TrackEditor";
import { BulkAdd } from "./components/BulkAdd";
import { TagBar } from "./components/TagBar";
import { TagInput } from "./components/TagInput";
import { hasTag, sameTag, tagCounts, withTags } from "./lib/tags";

type Editor = (EditorInit & { trackId?: string; result?: LookupResult }) | null;

export function App() {
  const app = useAppState();
  const { state } = app;
  const [query, setQuery] = useState("");
  const [hl, setHl] = useState(0);
  const [remote, setRemote] = useState<{ q: string; results: LookupResult[]; note: string }>({ q: "", results: [], note: "" });
  const [editor, setEditor] = useState<Editor>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [toastMsg, setToastMsg] = useState("");
  const [resetArmed, setResetArmed] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const searchRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<number>(undefined);

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(""), 1600);
  }, []);

  useEffect(() => { getStatus().then(s => setProviders(s.providers)).catch(() => {}); }, []);
  useEffect(() => { if (app.loaded) searchRef.current?.focus(); }, [app.loaded]);

  // ---- ネット検索（入力が止まってから） ----
  const q = query.trim();
  useEffect(() => {
    if (q.length < 2 || q.startsWith("#")) { setRemote({ q: "", results: [], note: "" }); return; }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setRemote(r => ({ ...r, note: "ネットで検索中…" }));
      lookup(q, ctrl.signal)
        .then(d => setRemote({
          q,
          results: d.results || [],
          note: [d.warnings?.length ? `一部の検索に失敗：${d.warnings.join(" / ")}` : "",
            d.results?.length ? "" : "ネットに候補がありません。Enterで手入力して追加できます。"].filter(Boolean).join(" "),
        }))
        .catch(e => { if (e.name !== "AbortError") setRemote({ q, results: [], note: "サーバーに接続できませんでした" }); });
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);

  // ---- リストに並べる曲 ----
  const byId = (id: string | null | undefined) => state.tracks.find(t => t.id === id) || null;
  const filterTags = state.filterTags || [];
  const counts = useMemo(() => tagCounts(state.tracks), [state.tracks]);
  const { items, localCount } = useMemo(() => {
    const tagOnly = q.startsWith("#");
    const nq = norm(tagOnly ? q.slice(1) : q);
    const matchQuery = (t: Track) => {
      if (!nq) return true;
      const tagHit = (t.tags || []).some(tag => norm(tag).includes(nq));
      return tagOnly ? tagHit : tagHit || norm(t.artist + t.title).includes(nq);
    };
    const local = state.tracks
      .filter(t => t.id !== state.now?.id && filterTags.every(f => hasTag(t, f)) && matchQuery(t))
      .sort((a, b) => Number(a.played) - Number(b.played)
        || (state.tempo == null ? a.bpm - b.bpm : Math.abs(needPitch(state.tempo, a.bpm)!) - Math.abs(needPitch(state.tempo, b.bpm)!)));
    const rem = q && remote.q === q ? remote.results.filter(r => !app.inLibrary(r.artist, r.title)) : [];
    const items: ListItem[] = [...local.map(track => ({ kind: "local" as const, track })), ...rem.map(result => ({ kind: "remote" as const, result }))];
    return { items, localCount: local.length };
  }, [state, q, remote, app, filterTags]);

  useEffect(() => { setHl(0); }, [q]);
  useEffect(() => { if (hl >= items.length) setHl(Math.max(0, items.length - 1)); }, [items.length, hl]);

  // ---- 操作 ----
  const clearSearch = () => { setQuery(""); setHl(0); };
  const focusSearch = () => setTimeout(() => searchRef.current?.focus(), 0);

  const choose = (item: ListItem) => {
    if (item.kind === "local") {
      app.setNext(item.track.id); clearSearch(); setEditor(null); toast("次の曲に設定しました");
    } else {
      const r = item.result;
      if (r.bpm == null || !r.bpmSource) {
        setEditor({ mode: "add", artist: r.artist, title: r.title, sources: r.sources, check: r.check, result: r, tags: filterTags });
        return;
      }
      const id = app.addTrack({ artist: r.artist, title: r.title, bpm: r.bpm, bpmSource: r.bpmSource, sources: r.sources, check: r.check, tags: filterTags });
      app.setNext(id); clearSearch(); toast(r.check === "mismatch" || r.check === "double" ? "追加しました（2社の値がずれているので要確認）" : "追加して次の曲に設定しました");
    }
    focusSearch();
  };

  const play = (zero: boolean) => {
    const x = app.play(zero);
    if (!x) toast("次の曲が選ばれていません");
    else toast(zero ? "ピッチ0でかけました。テンポを切り替えました" : "かけ始めました");
  };

  const openManual = () => {
    const { artist, title } = splitArtistTitle(query);
    setEditor({ mode: "add", artist, title, tags: filterTags });
  };

  const editTrack = (t: Track) => setEditor({ mode: "edit", trackId: t.id, artist: t.artist, title: t.title, bpm: t.bpm, sources: t.sources, check: t.check, tags: t.tags });

  const toggleFilter = (tag: string) =>
    app.setFilterTags(filterTags.some(f => sameTag(f, tag)) ? filterTags.filter(f => !sameTag(f, tag)) : [...filterTags, tag]);

  const toggleSelect = (t: Track) => setSelected(prev => {
    const n = new Set(prev);
    if (n.has(t.id)) n.delete(t.id); else n.add(t.id);
    return n;
  });
  const endSelecting = () => { setSelecting(false); setSelected(new Set()); };
  const selectedTags = tagCounts(state.tracks.filter(t => selected.has(t.id)));

  // キーボード（入力欄の外）。最新の関数を参照するため ref 経由にする
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    const tag = (document.activeElement?.tagName || "").toUpperCase();
    if (["INPUT", "TEXTAREA", "SELECT"].includes(tag)) return;
    if (e.key === " ") { e.preventDefault(); play(e.shiftKey); }
    else if (e.key === "+" || e.key === ";") app.nudge(0.1);
    else if (e.key === "-") app.nudge(-0.1);
    else if (e.key === "/") { e.preventDefault(); searchRef.current?.focus(); }
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e);
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  }, []);

  const onSearchKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    const empty = query === "";
    if (e.key === "ArrowDown") { e.preventDefault(); setHl(h => Math.min(h + 1, items.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHl(h => Math.max(h - 1, 0)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (empty) return;
      if (items.length) choose(items[hl]);
      else if (q.startsWith("#")) toast("そのタグの曲はありません");
      else openManual();
    }
    else if (e.key === "Escape") clearSearch();
    else if (empty && e.key === " ") { e.preventDefault(); play(e.shiftKey); }
    else if (empty && (e.key === "+" || e.key === ";")) { e.preventDefault(); app.nudge(0.1); }
    else if (empty && e.key === "-") { e.preventDefault(); app.nudge(-0.1); }
  };

  // ---- 表示用 ----
  const nowTrack = state.now ? byId(state.now.id) : null;
  const nextTrack = byId(state.next);
  const nextPitch = nextTrack ? needPitch(state.tempo, nextTrack.bpm) : null;
  const gsb = providers.find(p => p.name === "getsongbpm");

  if (app.loadError) {
    return <div className="wrap"><div className="warn">サーバーに接続できません。start.command（または npm start）で起動しているか確認して、ページを再読み込みしてください。</div></div>;
  }

  return (
    <>
      <div className="wrap">
        <header>
          <div>
            <h1>BPMナビ</h1>
            <div className="tempo">
              <button className="step" aria-label="テンポを0.1下げる" onClick={() => app.nudge(-0.1)}>−</button>
              <div>
                <div className="lab">今のテンポ</div>
                <div className="tempo-row"><span className="val num">{state.tempo == null ? "—" : state.tempo.toFixed(1)}</span><span className="unit">BPM</span></div>
              </div>
              <button className="step" aria-label="テンポを0.1上げる" onClick={() => app.nudge(0.1)}>＋</button>
            </div>
          </div>
          <div>
            <div className="search">
              <input ref={searchRef} value={query} onChange={e => setQuery(e.target.value)} onKeyDown={onSearchKey}
                autoComplete="off" aria-label="曲を探す"
                placeholder="曲名・「アーティスト - 曲名」・#タグ で探す（Enterで次の曲に）" />
            </div>
            <div className="keys">
              <span><kbd>Enter</kbd> 次の曲に設定／追加</span>
              <span><kbd>↑</kbd><kbd>↓</kbd> 候補を選ぶ</span>
              <span>入力欄が空のとき：<kbd>Space</kbd> 次の曲をかける</span>
              <span><kbd>Shift</kbd>+<kbd>Space</kbd> ピッチ0でかける</span>
              <span><kbd>+</kbd><kbd>−</kbd> テンポ調整</span>
            </div>
          </div>
        </header>

        <section className="decks" aria-label="デッキ">
          <Deck label="NOW" track={nowTrack} pitch={nowTrack ? state.now!.pitch : null}
            note={nowTrack && <>実際に鳴っているテンポ <b className="num lg">{r1(nowTrack.bpm * (1 + state.now!.pitch / 100)).toFixed(1)}</b></>} />
          <Deck label="NEXT" track={nextTrack} pitch={nextPitch}
            note={nextTrack && (nextPitch == null ? "最初の曲はピッチ0でかけます"
              : isOutOfRange(nextPitch) ? "±8%を超えるので、ビートを合わせるのは難しい曲です"
              : "このピッチにすると今のテンポに揃います")} />
        </section>

        {editor && (
          <TrackEditor key={JSON.stringify(editor)} init={editor} onError={toast} tagSuggestions={counts.map(c => c.tag)}
            onCancel={() => { setEditor(null); focusSearch(); }}
            onSubmit={v => {
              if (editor.mode === "edit" && editor.trackId) {
                const old = byId(editor.trackId);
                const bpmChanged = !old || r1(v.bpm) !== old.bpm;
                app.updateTrack(editor.trackId, bpmChanged
                  ? { artist: v.artist, title: v.title, tags: v.tags, bpm: r1(v.bpm), bpmSource: v.fromSource ?? "manual", check: undefined }
                  : { artist: v.artist, title: v.title, tags: v.tags });
                toast("修正しました");
              } else {
                const id = app.addTrack({ artist: v.artist, title: v.title, bpm: v.bpm, bpmSource: v.fromSource ?? "manual", sources: editor.sources, tags: v.tags });
                app.setNext(id); clearSearch(); toast("追加して次の曲に設定しました");
              }
              setEditor(null); focusSearch();
            }} />
        )}

        <div className="listhead">
          <h2>{q ? `「${q}」の候補` : state.tempo == null ? "BPM順" : "つなぎやすい順"}</h2>
          <div className="tools">
            <button className={selecting ? "on" : ""} onClick={() => (selecting ? endSelecting() : setSelecting(true))}>
              {selecting ? "選択を終える" : "選んでタグ付け"}
            </button>
            <button onClick={openManual}>手入力で追加</button>
            <button onClick={() => setBulkOpen(o => !o)}>まとめて追加</button>
            <button onClick={() => {
              if (!resetArmed) { setResetArmed(true); setTimeout(() => setResetArmed(false), 3000); return; }
              app.resetSession(); setResetArmed(false); toast("セッションをリセットしました（曲リストは残ります）");
            }}>{resetArmed ? "もう一度押すとリセット" : "セッションをリセット"}</button>
          </div>
        </div>

        {bulkOpen && (
          <BulkAdd inLibrary={app.inLibrary} onClose={() => setBulkOpen(false)}
            onAdd={list => {
              list.forEach(n => app.addTrack({ ...n, tags: withTags(n.tags, filterTags) }));
              toast(`${list.length}曲を追加しました` + (filterTags.length ? `（タグ：${filterTags.join("、")}）` : ""));
            }} />
        )}

        <TagBar counts={counts} active={filterTags} total={state.tracks.length}
          onToggle={toggleFilter} onClear={() => app.setFilterTags([])} />

        {selecting && (
          <div className="panel selbar">
            <div className="btnrow" style={{ marginTop: 0 }}>
              <b>{selected.size}曲を選択中</b>
              <button onClick={() => setSelected(new Set(items.flatMap(it => (it.kind === "local" ? [it.track.id] : []))))}>表示中を全部選ぶ</button>
              <button onClick={() => setSelected(new Set())}>選択を外す</button>
            </div>
            <div className="tagrow">
              <TagInput suggestions={counts.map(c => c.tag)} placeholder="選んだ曲に付けるタグ（Enter）"
                onAdd={tag => {
                  if (!selected.size) { toast("先に曲を選んでください"); return; }
                  app.tagTracks([...selected], tag, true); toast(`${selected.size}曲に「${tag}」を付けました`);
                }} />
            </div>
            {selectedTags.length > 0 && (
              <div className="cands">選んだ曲から外す：
                {selectedTags.map(({ tag, count }) => (
                  <button key={tag} onClick={() => { app.tagTracks([...selected], tag, false); toast(`「${tag}」を外しました`); }}>
                    {tag}（{count}） ×
                  </button>
                ))}
              </div>
            )}
            <p className="note">リストの曲をクリックすると選択／解除します。</p>
          </div>
        )}

        <TrackList items={items} localCount={localCount} query={q} highlight={hl} tempo={state.tempo} nextId={state.next}
          remoteNote={remote.note} hasTracks={state.tracks.length > 0}
          onChoose={choose}
          onHalf={t => app.updateTrack(t.id, { bpm: r1(t.bpm / 2), bpmSource: "manual", check: undefined })}
          onDouble={t => app.updateTrack(t.id, { bpm: r1(t.bpm * 2), bpmSource: "manual", check: undefined })}
          onEdit={editTrack}
          onDelete={t => { app.deleteTrack(t.id); toast("削除しました"); }}
          selecting={selecting} selected={selected} onToggleSelect={toggleSelect} onTagClick={toggleFilter} />

        <footer>
          <span>
            BPMデータ：<a href="https://www.deezer.com" target="_blank" rel="noopener">Deezer</a>
            {" ／ "}<a href="https://getsongbpm.com" target="_blank" rel="noopener">GetSongBPM.com</a>
            {gsb && !gsb.enabled && <span className="dim">（GetSongBPMは未設定：.env にAPIキーを書くと照らし合わせが有効になります）</span>}
          </span>
          <span>{{ "": "", saving: "保存中…", saved: "保存しました", error: "保存に失敗しました" }[app.saveStatus]}</span>
        </footer>
      </div>
      <div className={"toast" + (toastMsg ? " on" : "")}>{toastMsg}</div>
    </>
  );
}
