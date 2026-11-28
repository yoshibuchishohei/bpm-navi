import { useState } from "react";
import type { LookupResult } from "../types";
import { lookup } from "../lib/api";
import { checkText } from "../lib/labels";
import { norm, splitArtistTitle } from "../lib/text";
import type { NewTrack } from "../useAppState";

interface Row {
  artist: string;
  title: string;
  bpm: number | null;
  cands: LookupResult[];
  pick: number; // -1 = 手入力
  exists: boolean;
}

interface Props {
  inLibrary: (artist: string, title: string) => boolean;
  onAdd: (tracks: NewTrack[]) => void;
  onClose?: () => void;
  /** 追加画面の中に埋め込むとき（枠と見出しを出さない） */
  embedded?: boolean;
}

export function BulkAdd({ inLibrary, onAdd, onClose, embedded }: Props) {
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);

  async function find() {
    const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
    if (!lines.length) return;
    setBusy(true);
    const out: Row[] = [];
    for (let i = 0; i < lines.length; i++) {
      setProgress(`${i + 1} / ${lines.length} 曲目を検索中…`);
      // 末尾が「 - 92」ならBPMとして扱う
      let line = lines[i], bpm: number | null = null;
      const m = line.match(/^(.*\S)\s+[-–—]\s+(\d+(?:\.\d+)?)$/);
      if (m && /\s[-–—]\s/.test(m[1])) { line = m[1]; bpm = parseFloat(m[2]); }
      const { artist, title } = splitArtistTitle(line);
      const row: Row = { artist, title, bpm, cands: [], pick: -1, exists: inLibrary(artist, title) };
      if (bpm == null && !row.exists) {
        try {
          const d = await lookup(artist ? `${artist} - ${title}` : title);
          row.cands = d.results || [];
          const exact = row.cands.findIndex(c => c.bpm != null && norm(c.title) === norm(title) && (!artist || norm(c.artist) === norm(artist)));
          row.pick = exact;
          if (exact >= 0) row.bpm = row.cands[exact].bpm;
        } catch { /* 見つからない扱い */ }
      }
      out.push(row);
    }
    setRows(out);
    setProgress("");
    setBusy(false);
  }

  const setRow = (i: number, patch: Partial<Row>) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const addable = rows.filter(r => !r.exists && r.bpm != null && r.bpm >= 30 && r.bpm <= 300);

  function add() {
    onAdd(addable.map(r => {
      const c = r.pick >= 0 ? r.cands[r.pick] : null;
      const fromCand = c && c.bpm === r.bpm;
      return {
        artist: r.artist || c?.artist || "",
        title: r.title,
        bpm: r.bpm!,
        bpmSource: fromCand && c.bpmSource ? c.bpmSource : "manual",
        sources: c?.sources,
        check: fromCand ? c.check : undefined,
      };
    }));
    setRows([]);
    setText("");
  }

  return (
    <div className={embedded ? "" : "panel"}>
      {!embedded && <h3>まとめて追加</h3>}
      <textarea value={text} onChange={e => setText(e.target.value)}
        placeholder={"1行に1曲：アーティスト - 曲名\nBPMが分かっていれば末尾に「 - 92」のように付けてもOK"} />
      <div className="btnrow">
        <button className="primary" onClick={find} disabled={busy}>BPMを探す</button>
        {onClose && <button onClick={onClose}>閉じる</button>}
        <span className="note">{progress}</span>
      </div>
      {rows.length > 0 && (
        <>
          <table className="review">
            <thead><tr><th>入力</th><th>候補</th><th>BPM</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className={!r.exists && r.bpm == null ? "need" : ""}>
                  <td>{r.artist ? `${r.artist} – ` : ""}{r.title}</td>
                  <td>
                    {r.exists ? "登録済み" : r.cands.length ? (
                      <select value={r.pick} onChange={e => {
                        const pick = Number(e.target.value);
                        setRow(i, { pick, bpm: pick >= 0 ? r.cands[pick].bpm : null });
                      }}>
                        <option value={-1}>{r.pick < 0 ? "選んでください" : "手入力"}</option>
                        {r.cands.map((c, j) => (
                          <option key={j} value={j}>{c.artist} – {c.title}（{c.bpm ?? "不明"}・{checkText(c)}）</option>
                        ))}
                      </select>
                    ) : r.bpm != null ? "入力どおり" : "見つかりません"}
                  </td>
                  <td className="b">
                    {!r.exists && (
                      <input inputMode="decimal" placeholder="BPM" value={r.bpm ?? ""}
                        onChange={e => { const v = parseFloat(e.target.value); setRow(i, { bpm: v > 0 ? v : null }); }} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="btnrow">
            <button className="primary" onClick={add} disabled={!addable.length}>{addable.length}曲を追加</button>
            <span className="note">赤い印の行は、BPMを選ぶか入力してください。空欄の行は追加しません。</span>
          </div>
        </>
      )}
    </div>
  );
}
