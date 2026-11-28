import type { ReactNode } from "react";
import type { Track } from "../types";
import { PITCH_RANGE, fmtPitch, isOutOfRange, r1 } from "../lib/pitch";

/** SL-1200 と同じく、上が −、下が ＋ の縦フェーダー */
function Fader({ pitch }: { pitch: number | null }) {
  const pos = (v: number) => `calc(10px + (100% - 20px) * ${(v + PITCH_RANGE) / (PITCH_RANGE * 2)})`;
  const clamped = pitch == null ? 0 : Math.max(-PITCH_RANGE, Math.min(PITCH_RANGE, pitch));
  return (
    <div className="fader" aria-hidden="true">
      <div className="slot" />
      {[-8, -4, 0, 4, 8].map(v => (
        <div key={v} className="tick" style={{ top: pos(v) }}>{v > 0 ? `+${v}` : v}</div>
      ))}
      {pitch != null && <div className={"knob" + (isOutOfRange(pitch) ? " out" : "")} style={{ top: pos(clamped) }} />}
    </div>
  );
}

interface Props {
  label: "NOW" | "NEXT";
  track: Track | null;
  pitch: number | null;
  /** NOW なら実際のテンポ、NEXT なら説明文 */
  note?: ReactNode;
}

export function Deck({ label, track, pitch, note }: Props) {
  return (
    <div className={"deck " + (label === "NOW" ? "now" : "next")}>
      <div>
        <div className="tag">{label}</div>
        {track ? (
          <>
            <div className="ttl">{track.title}</div>
            <div className="art">{track.artist}</div>
            <div className="big">
              <span className={"pitch num" + (isOutOfRange(pitch) ? " over" : "")}>{fmtPitch(pitch)}</span>
              <span className="sub">元のBPM <b className="num lg">{r1(track.bpm).toFixed(1)}</b></span>
            </div>
            {note && <div className="sub" style={{ marginTop: 6 }}>{note}</div>}
          </>
        ) : (
          <div className="empty">
            {label === "NOW"
              ? "まだ何もかけていません。次の曲を選んで Space でかけます。"
              : "曲を検索して Enter、またはリストの曲をクリックで設定します。"}
          </div>
        )}
      </div>
      <Fader pitch={track ? pitch : null} />
    </div>
  );
}
