import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { LookupResult } from "../types";
import { lookup } from "../lib/api";
import { checkText, needsCheck } from "../lib/labels";
import { r1 } from "../lib/pitch";
import { splitArtistTitle } from "../lib/text";
import type { NewTrack } from "../useAppState";
import { BulkAdd } from "./BulkAdd";
import { TrackEditor, type EditorInit } from "./TrackEditor";

type Tab = "search" | "bulk" | "manual";

interface Props {
  initialQuery: string;
  /** 追加した曲に自動で付けるタグ（絞り込み中のタグ） */
  autoTags: string[];
  tagSuggestions: string[];
  inLibrary: (artist: string, title: string) => boolean;
  /** 追加して id を返す */
  onAdd: (n: NewTrack) => string;
  onSetNext: (id: string) => void;
  onClose: () => void;
  toast: (m: string) => void;
}

/** 曲を追加する画面：ネットで検索／まとめて追加／手入力。開いたまま続けて追加できる */
export function AddPanel(p: Props) {
  const [tab, setTab] = useState<Tab>("search");
  const [query, setQuery] = useState(p.initialQuery);
  const [results, setResults] = useState<{ q: string; list: LookupResult[]; note: string }>({ q: "", list: [], note: "" });
  const [hl, setHl] = useState(0);
  const [asNext, setAsNext] = useState(false);
  const [manual, setManual] = useState<EditorInit | null>(null);
  const [, bump] = useState(0); // 追加後に「登録済み」表示を更新するため
  const inputRef = useRef<HTMLInputElement>(null);
  const hlRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (tab === "search") inputRef.current?.focus(); }, [tab]);
  useEffect(() => { hlRef.current?.scrollIntoView({ block: "nearest" }); }, [hl]);

  // 入力が止まってからネット検索
  const q = query.trim();
  useEffect(() => {
    setHl(0);
    if (q.length < 2) { setResults({ q: "", list: [], note: "" }); return; }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setResults(r => ({ ...r, note: "検索中…" }));
      lookup(q, ctrl.signal)
        .then(d => setResults({
          q,
          list: d.results || [],
          note: [d.warnings?.length ? `一部の検索に失敗：${d.warnings.join(" / ")}` : "",
            d.results?.length ? "" : "候補がありません。Enterで手入力に切り替えます。"].filter(Boolean).join(" "),
        }))
        .catch(e => { if (e.name !== "AbortError") setResults({ q, list: [], note: "サーバーに接続できませんでした" }); });
    }, 350);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);

  const list = results.q === q ? results.list : [];

  const finish = (id: string, msg: string) => {
    if (asNext) p.onSetNext(id);
    p.toast(msg + (asNext ? "（次の曲に設定）" : ""));
    bump(n => n + 1);
  };

  const addResult = (r: LookupResult) => {
    if (p.inLibrary(r.artist, r.title)) { p.toast("すでに登録済みです"); return; }
    if (r.bpm == null || !r.bpmSource) {
      setManual({ mode: "add", artist: r.artist, title: r.title, sources: r.sources, check: r.check, tags: p.autoTags });
      setTab("manual");
      return;
    }
    const id = p.onAdd({ artist: r.artist, title: r.title, bpm: r.bpm, bpmSource: r.bpmSource, sources: r.sources, check: r.check, tags: p.autoTags });
    finish(id, needsCheck(r.check) ? "追加しました（2社の値がずれているので要確認）" : "追加しました");
    // 続けて次の曲を探せるように、検索語を選択状態にしておく
    setTimeout(() => inputRef.current?.select(), 0);
  };

  const openManual = () => {
    const { artist, title } = splitArtistTitle(query);
    setManual({ mode: "add", artist, title, tags: p.autoTags });
    setTab("manual");
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setHl(h => Math.min(h + 1, list.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHl(h => Math.max(h - 1, 0)); }
    else if (e.key === "Enter") {
      e.preventDefault();
      if (!q) return;
      if (list.length) addResult(list[hl]); else if (results.q === q) openManual();
    }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); p.onClose(); }
  };

  return (
    <div className="panel addpanel">
      <div className="addhead">
        <h3>曲を追加</h3>
        <div className="tabs" role="tablist">
          {([["search", "ネットで検索"], ["bulk", "まとめて追加"], ["manual", "手入力"]] as [Tab, string][]).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""}
              onClick={() => { if (k === "manual" && !manual) openManual(); else setTab(k); }}>{label}</button>
          ))}
        </div>
        <button onClick={p.onClose}>閉じる</button>
      </div>
      <div className="btnrow addopts">
        <label className="check"><input type="checkbox" checked={asNext} onChange={e => setAsNext(e.target.checked)} /> 追加したら次の曲（NEXT）にする</label>
        {p.autoTags.length > 0 && <span className="note" style={{ margin: 0 }}>タグ「{p.autoTags.join("」「")}」を付けて追加します</span>}
      </div>

      {tab === "search" && (
        <>
          <div className="search">
            <input ref={inputRef} value={query} onChange={e => setQuery(e.target.value)} onKeyDown={onKey} autoComplete="off"
              aria-label="ネットで曲を探す" placeholder="曲名、または「アーティスト - 曲名」（↑↓で選んでEnterで追加）" />
          </div>
          <div className="rows addrows" role="list">
            {list.map((r, i) => {
              const exists = p.inLibrary(r.artist, r.title);
              return (
                <div key={i} ref={i === hl ? hlRef : undefined} role="listitem"
                  className={"row remote" + (i === hl ? " hl" : "") + (exists ? " played" : "")}
                  onClick={() => { setHl(i); addResult(r); }}>
                  <div className="name">
                    {r.artist} – {r.title}
                    {r.album && <small>{r.album}</small>}
                    <span className={"chk " + r.check}>{checkText(r)}</span>
                  </div>
                  <div className="bpm num">{r.bpm == null ? "—" : r1(r.bpm).toFixed(1)}</div>
                  <div className="act">{exists ? <span className="note" style={{ margin: 0 }}>登録済み</span>
                    : <button onClick={e => { e.stopPropagation(); addResult(r); }}>{r.bpm == null ? "BPMを入れて追加" : "＋追加"}</button>}</div>
                </div>
              );
            })}
          </div>
          {results.note && <p className="note">{results.note}</p>}
          {!q && <p className="note">追加した曲はライブラリに入ります。この画面は開いたままなので、続けて何曲でも追加できます。</p>}
        </>
      )}

      {tab === "bulk" && (
        <BulkAdd inLibrary={p.inLibrary} embedded
          onAdd={tracks => {
            tracks.forEach(n => p.onAdd({ ...n, tags: [...(n.tags || []), ...p.autoTags] }));
            p.toast(`${tracks.length}曲を追加しました`);
          }} />
      )}

      {tab === "manual" && manual && (
        <TrackEditor key={JSON.stringify(manual)} init={manual} embedded submitLabel="追加" tagSuggestions={p.tagSuggestions} onError={p.toast}
          onCancel={() => setTab("search")}
          onSubmit={v => {
            const id = p.onAdd({ artist: v.artist, title: v.title, bpm: v.bpm, bpmSource: v.fromSource ?? "manual", sources: manual.sources, tags: v.tags });
            finish(id, "追加しました");
            setManual({ mode: "add", artist: "", title: "", tags: p.autoTags });
          }} />
      )}
    </div>
  );
}
