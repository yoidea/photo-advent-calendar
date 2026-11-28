export type DrawingPoint = [number, number];
export type Drawing = { width: number; height: number; strokes: DrawingPoint[][] };
export const DRAWING_MAX_STROKES = 100;
export const DRAWING_MAX_POINTS = 6000;
export const DRAWING_MAX_BYTES = 150000;

export function parseDrawing(value: unknown): Drawing | null {
  if (value === null) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("落書きの形式が正しくありません。");
  const d = value as Record<string, unknown>;
  if (!Number.isInteger(d.width) || !Number.isInteger(d.height) || Number(d.width) < 1 || Number(d.height) < 1 || Number(d.width) > 16384 || Number(d.height) > 16384 || !Array.isArray(d.strokes) || d.strokes.length > DRAWING_MAX_STROKES) throw new Error("落書きの形式が正しくありません。");
  let count = 0;
  const strokes: DrawingPoint[][] = d.strokes.map(stroke => {
    if (!Array.isArray(stroke) || !stroke.length || (count += stroke.length) > DRAWING_MAX_POINTS) throw new Error("落書きが多すぎます。少し消してから保存してください。");
    return stroke.map(point => {
      if (!Array.isArray(point) || point.length !== 2 || !point.every(n => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1)) throw new Error("落書きの座標が正しくありません。");
      return point.map(n => Math.round(n * 10000) / 10000) as DrawingPoint;
    });
  });
  return strokes.length ? { width: Number(d.width), height: Number(d.height), strokes } : null;
}
