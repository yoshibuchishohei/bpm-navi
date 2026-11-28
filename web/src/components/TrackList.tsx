import { useEffect, useRef, useState } from "react";
import type { ListItem, Track } from "../types";
import { fmtPitch, isEasy, isOutOfRange, needPitch, r1 } from "../lib/pitch";
import { checkText, needsCheck, sourceLabel, sourceShort } from "../lib/labels";

interface Props {
  items: ListItem[];
  localCount: number;
  query: string;
  highlight: number;
  tempo: number | null;
  nextId: string | null;
  remoteNote: string;
  hasTracks: boolean;
  onChoose: (item: ListItem) => void;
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

export function TrackList(p: Props) {
  const hlRef = useRef<HTMLDivElement>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  useEffect(() => { hlRef.current?.scrollIntoView({ block: "nearest" }); }, [p.highlight, p.query]);

  const row = (item: ListItem, i: number) => {
    const isLocal = item.kind === "local";
    const t = isLocal ? item.track : null;
    const r = isLocal ? null : item.result;
    const bpm = isLocal ? item.track.bpm : item.result.bpm;
    const pitch = bpm != null ? needPitch(p.tempo, bpm) : null;
    const far = isOutOfRange(pitch);
    const cls = ["row", far && "far", t?.played && "played", t && t.id === p.nextId && "isnext", !isLocal && "remote", p.query && i === p.highlight && "hl"]
      .filter(Boolean).join(" ");
    const key = isLocal ? item.track.id : `r${i}`;
    return (
      <div key={key} ref={p.query && i === p.highlight ? hlRef : undefined} className={cls} role="listitem"
        onClick={e => {
          if ((e.target as HTMLElement).closest("button")) return;
          if (p.selecting && t) p.onToggleSelect(t); else p.onChoose(item);
        }}>
        <div className="name">
          {p.selecting && t && <input type="checkbox" className="sel" checked={p.selected.has(t.id)} readOnly aria-label="選択" />}
          {isLocal ? `${t!.artist} – ${t!.title}` : `${r!.artist} – ${r!.title}`}
          {t && t.id === p.nextId && <span className="badge">NEXT</span>}
          {t?.played && <small>かけ済み</small>}
          {t && needsCheck(t.check) && t.bpmSource !== "manual" && <span className="badge warn" title="2社の値がずれています。修正から確認してください">要確認</span>}
          {t && <span className="src" title={`BPMの出どころ：${sourceLabel[t.bpmSource]}`}>{sourceShort[t.bpmSource]}</span>}
          {t?.tags?.map(tag => (
            <button key={tag} className="rowtag" title={`「${tag}」で絞り込む`} onClick={() => p.onTagClick(tag)}>{tag}</button>
          ))}
          {r && <span className={"chk " + r.check}>{checkText(r)}</span>}
        </div>
        <div className="bpm num">{bpm == null ? "—" : r1(bpm).toFixed(1)}</div>
        <div className={"p num" + (isEasy(pitch) ? " good" : "")}>{bpm == null ? "不明" : far ? "範囲外" : fmtPitch(pitch)}</div>
        <div className="act">
          {r ? (
            <button onClick={() => p.onChoose(item)}>{r.bpm == null ? "BPMを入れて追加" : "＋追加"}</button>
          ) : (
            <>
              <button title="BPMを半分に" onClick={() => p.onHalf(t!)}>÷2</button>
              <button title="BPMを倍に" onClick={() => p.onDouble(t!)}>×2</button>
              <button title="曲を修正" onClick={() => p.onEdit(t!)}>修正</button>
              <button title="削除" onClick={() => {
                if (confirmId === t!.id) { p.onDelete(t!); setConfirmId(null); } else setConfirmId(t!.id);
              }}>{confirmId === t!.id ? "本当に削除" : "削除"}</button>
            </>
          )}
        </div>
      </div>
    );
  };

  const local = p.items.slice(0, p.localCount);
  const remote = p.items.slice(p.localCount);
  return (
    <div className="rows" role="list">
      {p.query && <div className="sec">ライブラリ {local.length}曲</div>}
      {local.map((it, i) => row(it, i))}
      {p.query && (
        <>
          <div className="sec">ネットの候補{remote.length ? ` ${remote.length}曲（Enterで追加して次の曲に）` : ""}</div>
          {remote.map((it, j) => row(it, p.localCount + j))}
          {p.remoteNote && <p className="note pad">{p.remoteNote}</p>}
        </>
      )}
      {!p.query && !p.hasTracks && (
        <p className="note pad">まだ曲がありません。上の検索欄に曲名を入れるか、「まとめて追加」から登録してください。</p>
      )}
    </div>
  );
}
