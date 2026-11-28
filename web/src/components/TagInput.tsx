import { useId, useState } from "react";
import { cleanTag } from "../lib/tags";

interface Props {
  /** 付いているタグ（チップとして表示し、×で外せる）。省略するとチップは出さない */
  tags?: string[];
  suggestions: string[];
  placeholder?: string;
  autoFocus?: boolean;
  onAdd: (tag: string) => void;
  onRemove?: (tag: string) => void;
}

/** タグのチップと入力欄。Enter または「,」で確定。既存タグを候補に出す */
export function TagInput({ tags, suggestions, placeholder = "タグを追加（Enter）", autoFocus, onAdd, onRemove }: Props) {
  const [text, setText] = useState("");
  const listId = useId();
  const commit = () => {
    const tag = cleanTag(text);
    if (tag) onAdd(tag);
    setText("");
  };
  return (
    <div className="taginput">
      {tags?.map(t => (
        <span key={t} className="tagchip">
          {t}
          {onRemove && <button type="button" aria-label={`${t} を外す`} onClick={() => onRemove(t)}>×</button>}
        </span>
      ))}
      <input value={text} list={listId} placeholder={placeholder} autoFocus={autoFocus}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          if (e.key === "Enter" || e.key === ",") { e.preventDefault(); e.stopPropagation(); commit(); }
          else if (e.key === "Backspace" && !text && tags?.length && onRemove) onRemove(tags[tags.length - 1]);
        }} />
      <datalist id={listId}>{suggestions.map(s => <option key={s} value={s} />)}</datalist>
    </div>
  );
}
