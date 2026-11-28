import { useEffect, useRef, useState, type FormEvent } from "react";
import type { CheckStatus, ProviderName } from "../types";
import { sourceLabel } from "../lib/labels";
import { withTags, withoutTag } from "../lib/tags";
import { TagInput } from "./TagInput";

export interface EditorInit {
  mode: "add" | "edit";
  artist: string;
  title: string;
  bpm?: number | null;
  sources?: Partial<Record<ProviderName, number | null>>;
  check?: CheckStatus;
  tags?: string[];
}

interface Props {
  init: EditorInit;
  tagSuggestions: string[];
  /** 追加画面の中に埋め込むとき（枠を出さない） */
  embedded?: boolean;
  submitLabel?: string;
  onSubmit: (v: { artist: string; title: string; bpm: number; fromSource: ProviderName | null; tags: string[] }) => void;
  onCancel: () => void;
  onError: (msg: string) => void;
}

export function TrackEditor({ init, tagSuggestions, embedded, submitLabel, onSubmit, onCancel, onError }: Props) {
  const [artist, setArtist] = useState(init.artist);
  const [title, setTitle] = useState(init.title);
  const [bpm, setBpm] = useState(init.bpm != null ? String(init.bpm) : "");
  const [fromSource, setFromSource] = useState<ProviderName | null>(null);
  const [tags, setTags] = useState<string[]>(init.tags || []);
  const firstEmpty = useRef<HTMLInputElement>(null);
  const bpmRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (init.artist && init.title ? bpmRef.current : firstEmpty.current)?.focus();
    bpmRef.current?.select();
  }, [init]);

  const candidates = Object.entries(init.sources || {}).filter(([, v]) => v != null) as [ProviderName, number][];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const b = parseFloat(bpm);
    if (!(b >= 30 && b <= 300)) { onError("BPMは30〜300で入力してください"); return; }
    onSubmit({ artist: artist.trim(), title: title.trim(), bpm: b, fromSource, tags });
  };

  return (
    <div className={embedded ? "" : "panel"} onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } }}>
      {!embedded && <h3>{init.mode === "edit" ? "曲を修正" : "BPMを入力して追加"}</h3>}
      <form className="f" onSubmit={submit}>
        <input ref={init.artist ? undefined : firstEmpty} value={artist} onChange={e => setArtist(e.target.value)} placeholder="アーティスト" required />
        <input ref={init.artist && !init.title ? firstEmpty : undefined} value={title} onChange={e => setTitle(e.target.value)} placeholder="曲名" required />
        <input ref={bpmRef} value={bpm} onChange={e => { setBpm(e.target.value); setFromSource(null); }} placeholder="BPM" inputMode="decimal" required />
        <button className="primary" type="submit">{submitLabel ?? (init.mode === "edit" ? "保存" : "追加")}</button>
      </form>
      <div className="tagrow">
        <span className="note">タグ：</span>
        <TagInput tags={tags} suggestions={tagSuggestions.filter(t => !tags.includes(t))}
          onAdd={t => setTags(ts => withTags(ts, [t]))} onRemove={t => setTags(ts => withoutTag(ts, t))} />
      </div>
      {candidates.length > 0 && (
        <div className="cands">
          ネットの値：
          {candidates.map(([src, v]) => (
            <button key={src} type="button" onClick={() => { setBpm(String(v)); setFromSource(src); }}>
              {sourceLabel[src]} {v} を使う
            </button>
          ))}
        </div>
      )}
      <p className="note">
        {init.mode === "edit"
          ? "ここで直したBPMは「手入力」として保存され、要確認の印は消えます。Escで閉じます。"
          : "ネットで見つからなかった曲は、ここでBPMを入れて追加します。"}
      </p>
    </div>
  );
}
