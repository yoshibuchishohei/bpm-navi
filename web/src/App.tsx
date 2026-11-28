import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { ProviderStatus, SortMode, Track } from "./types";
import { useAppState } from "./useAppState";
import { getStatus } from "./lib/api";
import { needPitch, r1, isOutOfRange } from "./lib/pitch";
import { norm } from "./lib/text";
import { hasTag, sameTag, tagCounts } from "./lib/tags";
import { Deck } from "./components/Deck";
import { TrackList } from "./components/TrackList";
import { TrackEditor, type EditorInit } from "./components/TrackEditor";
import { AddPanel } from "./components/AddPanel";
import { TagBar } from "./components/TagBar";
import { TagInput } from "./components/TagInput";

const SORTS: [SortMode, string][] = [["auto", "つなぎやすい順"], ["bpm", "BPM順"], ["artist", "アーティスト順"], ["added", "追加した順"]];

export function App() {
  const app = useAppState();
  const { state } = app;
  const [query, setQuery] = useState("");
  const [hl, setHl] = useState(0);
  const [editor, setEditor] = useState<(EditorInit & { trackId: string }) | null>(null);
  const [adding, setAdding] = useState<{ query: string } | null>(null);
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
    toastTimer.current = window.setTimeout(() => setToastMsg(""), 1800);
  }, []);

  useEffect(() => { getStatus().then(s => setProviders(s.providers)).catch(() => {}); }, []);
  useEffect(() => { if (app.loaded) searchRef.current?.focus(); }, [app.loaded]);

  // ---- ライブラリの一覧（検索・タグで絞り込み、並べ替え） ----
  const q = query.trim();
  const byId = (id: string | null | undefined) => state.tracks.find(t => t.id === id) || null;
  const filterTags = state.filterTags || [];
  const sortMode = state.sortMode || "auto";
  const counts = useMemo(() => tagCounts(state.tracks), [state.tracks]);
  const list = useMemo(() => {
    const tagOnly = q.startsWith("#");
    const nq = norm(tagOnly ? q.slice(1) : q);
    const matchQuery = (t: Track) => {
      if (!nq) return true;
      const tagHit = (t.tags || []).some(tag => norm(tag).includes(nq));
      return tagOnly ? tagHit : tagHit || norm(t.artist + t.title).includes(nq);
    };
    const pitchAbs = (t: Track) => Math.abs(needPitch(state.tempo, t.bpm) ?? 0);
    const cmp: Record<SortMode, (a: Track, b: Track) => number> = {
      auto: (a, b) => (state.tempo == null ? a.bpm - b.bpm : pitchAbs(a) - pitchAbs(b)),
      bpm: (a, b) => a.bpm - b.bpm,
      artist: (a, b) => a.artist.localeCompare(b.artist, "ja") || a.title.localeCompare(b.title, "ja"),
      added: (a, b) => b.added.localeCompare(a.added),
    };
    return state.tracks
      .filter(t => t.id !== state.now?.id && filterTags.every(f => hasTag(t, f)) && matchQuery(t))
      .sort((a, b) => Number(a.played) - Number(b.played) || cmp[sortMode](a, b));
  }, [state, q, filterTags, sortMode]);

  useEffect(() => { setHl(0); }, [q]);
  useEffect(() => { if (hl >= list.length) setHl(Math.max(0, list.length - 1)); }, [list.length, hl]);

  // ---- 操作 ----
  const clearSearch = () => { setQuery(""); setHl(0); };
  const focusSearch = () => setTimeout(() => searchRef.current?.focus(), 0);

  const choose = (t: Track) => {
    app.setNext(t.id); clearSearch(); setEditor(null); toast("次の曲に設定しました"); focusSearch();
  };

  const play = (zero: boolean) => {
    const x = app.play(zero);
    if (!x) toast("次の曲が選ばれていません");
    else toast(zero ? "ピッチ0でかけました。テンポを切り替えました" : "かけ始めました");
  };

  const openAdd = (initial = "") => { setAdding({ query: initial.startsWith("#") ? "" : initial }); setEditor(null); clearSearch(); };
  const closeAdd = () => { setAdding(null); focusSearch(); };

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
    if (e.key === "Escape" && adding && !e.defaultPrevented) { closeAdd(); return; }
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
    if (e.key === "ArrowDown") { e.preventDefault(); setHl(h => Math.min(h + 1, list.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHl(h => Math.max(h - 1, 0)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (empty) return;
      if (list.length) choose(list[hl]);
      else if (q.startsWith("#")) toast("そのタグの曲はありません");
      else toast("ライブラリにありません。Tab でネットから探して追加できます");
    }
    else if (e.key === "Tab" && q && !list.length && !q.startsWith("#")) { e.preventDefault(); openAdd(q); }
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
  const sortLabel = sortMode === "auto" ? (state.tempo == null ? "BPM順" : "つなぎやすい順") : SORTS.find(s => s[0] === sortMode)![1];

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
                autoComplete="off" aria-label="ライブラリから探す"
                placeholder="ライブラリから探す：曲名・アーティスト・#タグ（Enterで次の曲に）" />
            </div>
            <div className="keys">
              <span><kbd>Enter</kbd> 次の曲に設定</span>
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

        {adding && (
          <AddPanel key={adding.query} initialQuery={adding.query} autoTags={filterTags} tagSuggestions={counts.map(c => c.tag)}
            inLibrary={app.inLibrary} onAdd={app.addTrack} onSetNext={app.setNext} onClose={closeAdd} toast={toast} />
        )}

        {editor && (
          <TrackEditor key={editor.trackId} init={editor} onError={toast} tagSuggestions={counts.map(c => c.tag)}
            onCancel={() => { setEditor(null); focusSearch(); }}
            onSubmit={v => {
              const old = byId(editor.trackId);
              const bpmChanged = !old || r1(v.bpm) !== old.bpm || v.fromSource != null;
              app.updateTrack(editor.trackId, bpmChanged
                ? { artist: v.artist, title: v.title, tags: v.tags, bpm: r1(v.bpm), bpmSource: v.fromSource ?? "manual", check: undefined }
                : { artist: v.artist, title: v.title, tags: v.tags });
              toast("修正しました");
              setEditor(null); focusSearch();
            }} />
        )}

        <div className="listhead">
          <h2>
            ライブラリ <span className="dim num">{state.tracks.length}曲</span>
            {q && <span className="dim">「{q}」で絞り込み中 {list.length}曲</span>}
          </h2>
          <div className="tools">
            <button className="primary" onClick={() => (adding ? closeAdd() : openAdd())}>{adding ? "追加を閉じる" : "＋ 曲を追加"}</button>
            <button className={selecting ? "on" : ""} onClick={() => (selecting ? endSelecting() : setSelecting(true))}>
              {selecting ? "選択を終える" : "選んでタグ付け"}
            </button>
            <label className="sort">
              <span className="sr">並び順</span>
              <select value={sortMode} onChange={e => app.setSortMode(e.target.value as SortMode)} aria-label="並び順">
                {SORTS.map(([k, label]) => <option key={k} value={k}>{k === "auto" ? "自動（つなぎやすい順）" : label}</option>)}
              </select>
            </label>
            <button onClick={() => {
              if (!resetArmed) { setResetArmed(true); setTimeout(() => setResetArmed(false), 3000); return; }
              app.resetSession(); setResetArmed(false); toast("セッションをリセットしました（曲リストは残ります）");
            }}>{resetArmed ? "もう一度押すとリセット" : "セッションをリセット"}</button>
          </div>
        </div>

        <TagBar counts={counts} active={filterTags} total={state.tracks.length}
          onToggle={toggleFilter} onClear={() => app.setFilterTags([])} />

        {selecting && (
          <div className="panel selbar">
            <div className="btnrow" style={{ marginTop: 0 }}>
              <b>{selected.size}曲を選択中</b>
              <button onClick={() => setSelected(new Set(list.map(t => t.id)))}>表示中を全部選ぶ</button>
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

        <p className="note listsort">{sortLabel}（かけ済みの曲は下へ）</p>
        <TrackList tracks={list} highlight={q ? hl : null} tempo={state.tempo} nextId={state.next}
          emptyNote={
            q && !q.startsWith("#") ? <>ライブラリに「{q}」はありません。<button className="linkbtn" onClick={() => openAdd(q)}>ネットで探して追加する（Tab）</button></>
            : !state.tracks.length ? <>まだ曲がありません。「＋ 曲を追加」から登録してください。</>
            : <>条件に合う曲がありません。</>
          }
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
