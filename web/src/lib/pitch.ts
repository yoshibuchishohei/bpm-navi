export const PITCH_RANGE = 8; // SL-1200 の標準レンジ ±8%

export const r1 = (x: number) => Math.round(x * 10) / 10;

/** 今のテンポに合わせるのに必要なピッチ（%）。テンポ未設定なら null */
export function needPitch(tempo: number | null, bpm: number): number | null {
  return tempo == null ? null : (tempo / bpm - 1) * 100;
}

export function fmtPitch(p: number | null): string {
  if (p == null) return "—";
  const v = r1(p);
  if (v === 0) return "±0.0%";
  return (v > 0 ? "+" : "−") + Math.abs(v).toFixed(1) + "%";
}

export const isOutOfRange = (p: number | null) => p != null && Math.abs(p) > PITCH_RANGE;
export const isEasy = (p: number | null) => p != null && Math.abs(p) <= 2;
