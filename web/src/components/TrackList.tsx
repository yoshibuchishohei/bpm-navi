import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Track } from "../types";
import { fmtPitch, isEasy, isOutOfRange, needPitch, r1 } from "../lib/pitch";
import { needsCheck, sourceLabel, sourceShort } from "../lib/labels";

interface Props {
  tracks: Track[];
  /** 検索中のとき、↑↓で選んでいる行 */
  highlight: number | null;
  tempo: number | null;
  nextId: string | null;
  emptyNote: ReactNode;
  onChoose: (t: Track) => void;
  onHalf: (t: Track) => void;
  onDouble: (t: Track) => void;
  onEdit: (t: Track) => void;
  onDelete: (t: Track) => void;
  /** 複数選択モード */
  selecting: boolean;
  selected: Set<string>;
  onToggleSelect: (t: Track) => void;
  onTagClick: (tag: string) => void;
}

/** ライブラリの曲の一覧 */
export function TrackList(p: Props) {
  const hlRef = useRef<HTMLDivElement>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  useEffect(() => { hlRef.current?.scrollIntoView({ block: "nearest" }); }, [p.highlight]);

  return (
    <div className="rows" role="list">
      {p.tracks.map((t, i) => {
        const pitch = needPitch(p.tempo, t.bpm);
        const far = isOutOfRange(pitch);
        const isHl = p.highlight === i;
        const cls = ["row", far && "far", t.played && "played", t.id === p.nextId && "isnext", isHl && "hl"].filter(Boolean).join(" ");
        return (
          <div key={t.id} ref={isHl ? hlRef : undefined} className={cls} role="listitem"
            onClick={e => {
              if ((e.target as HTMLElement).closest("button")) return;
              if (p.selecting) p.onToggleSelect(t); else p.onChoose(t);
            }}>
            <div className="name">
              {p.selecting && <input type="checkbox" className="sel" checked={p.selected.has(t.id)} readOnly aria-label="選択" />}
              {t.artist} – {t.title}
              {t.id === p.nextId && <span className="badge">NEXT</span>}
              {t.played && <small>かけ済み</small>}
              {needsCheck(t.check) && t.bpmSource !== "manual" && <span className="badge warn" title="2社の値がずれています。修正から確認してください">要確認</span>}
              <span className="src" title={`BPMの出どころ：${sourceLabel[t.bpmSource]}`}>{sourceShort[t.bpmSource]}</span>
              {t.tags?.map(tag => (
                <button key={tag} className="rowtag" title={`「${tag}」で絞り込む`} onClick={() => p.onTagClick(tag)}>{tag}</button>
              ))}
            </div>
            <div className="bpm num">{r1(t.bpm).toFixed(1)}</div>
            <div className={"p num" + (isEasy(pitch) ? " good" : "")}>{far ? "範囲外" : fmtPitch(pitch)}</div>
            <div className="act">
              <button title="BPMを半分に" onClick={() => p.onHalf(t)}>÷2</button>
              <button title="BPMを倍に" onClick={() => p.onDouble(t)}>×2</button>
              <button title="曲を修正" onClick={() => p.onEdit(t)}>修正</button>
              <button title="削除" onClick={() => {
                if (confirmId === t.id) { p.onDelete(t); setConfirmId(null); } else setConfirmId(t.id);
              }}>{confirmId === t.id ? "本当に削除" : "削除"}</button>
            </div>
          </div>
        );
      })}
      {!p.tracks.length && <div className="note pad">{p.emptyNote}</div>}
    </div>
  );
}
