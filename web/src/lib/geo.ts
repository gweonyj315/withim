/* 절별 장소 (OpenBible.info Bible Geocoding Data, CC BY 4.0) + 개역한글 본문 */
export type Place = { i: number; id: string; ko: string; en: string; lon: number | null; lat: number | null; type: string; conf: number; n: number };
let placesP: Promise<Place[]> | null = null;
export function loadPlaces() {
  if (!placesP) placesP = fetch("geo/places.json").then((r) => r.json()).then((a: any[]) => a.map((x, i) => ({ i, id: x[0], ko: x[1], en: x[2], lon: x[3], lat: x[4], type: x[5], conf: x[6], n: x[7] || 0 })));
  return placesP;
}
const vix: Record<string, Promise<Record<string, Record<string, number[]>>>> = {};
export function loadVerseIndex(book: string) {
  if (!vix[book]) vix[book] = fetch("geo/v_" + book + ".json").then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return vix[book];
}
const krv: Record<string, Promise<string[][]>> = {};
export function loadKRV(book: string) {
  if (!krv[book]) { krv[book] = fetch("../bible/krv/" + book + ".json").then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }); krv[book].catch(() => delete krv[book]); }
  return krv[book];
}
export const placeName = (p: Place) => p.ko || p.en;
/** 확인 정도: 0~1000 점수를 세 단계로 */
export const confLabel = (c: number) => (c >= 700 ? "위치가 거의 확실" : c >= 300 ? "위치 추정" : "위치 불확실");
