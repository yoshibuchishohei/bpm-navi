import { sameTag } from "../lib/tags";

interface Props {
  counts: { tag: string; count: number }[];
  active: string[];
  total: number;
  onToggle: (tag: string) => void;
  onClear: () => void;
}

/** リストの上のタグ。押すとその曲だけに絞り込む（複数押すと全部付いている曲） */
export function TagBar({ counts, active, total, onToggle, onClear }: Props) {
  if (!counts.length) return null;
  const on = (t: string) => active.some(a => sameTag(a, t));
  return (
    <div className="tagbar" role="toolbar" aria-label="タグで絞り込む">
      <button className={"tagbtn" + (active.length ? "" : " on")} aria-pressed={!active.length} onClick={onClear}>
        すべて <span className="num">{total}</span>
      </button>
      {counts.map(({ tag, count }) => (
        <button key={tag} className={"tagbtn" + (on(tag) ? " on" : "")} aria-pressed={on(tag)} onClick={() => onToggle(tag)}>
          {tag} <span className="num">{count}</span>
        </button>
      ))}
    </div>
  );
}
