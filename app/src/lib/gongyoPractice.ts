import type { GohogoToken } from "./gohogo";
import type { GongyoPreset, GongyoUnit } from "./gongyo";

/**
 * 稽古(読みと言葉を確かめる画面)のための組み立て。
 *
 * 勤行の経本(縦書き・タップでページ送り)とは別物で、差定の全体を
 * 横書き・縦スクロールの1本の読み物として出す。ページ割り(buildPages)は通さず、
 * 差定の並びと偈文の本文をそのまま使う。
 */
export interface PracticeSection {
  /** preset.items内の位置。「ここからおつとめ」で本番のその偈文へ移るのに使う */
  itemIndex: number;
  unitId: string;
  title: string;
  reading: string;
  /** 十念・三唱礼などの回数。無ければ1回読むだけ */
  counter?: number;
  lines: { text: string; ruby?: string }[];
}

/** 差定から稽古用の節を組む。無効にした項目と、解決できない偈文は飛ばす(buildPagesと同じ) */
export function buildPracticeSections(
  preset: GongyoPreset,
  unitsById: Map<string, GongyoUnit>,
): PracticeSection[] {
  const sections: PracticeSection[] = [];
  preset.items.forEach((item, itemIndex) => {
    if (item.enabled === false) return;
    const unit = unitsById.get(item.unit);
    if (!unit) return;
    sections.push({
      itemIndex,
      unitId: unit.id,
      title: unit.title,
      reading: unit.reading,
      counter: item.counter,
      lines: unit.body.map((b) => ({ text: b.text, ruby: b.ruby })),
    });
  });
  return sections;
}

/**
 * 偈文の本文を語釈リンク(glossLinks.ts)に渡す形にする。
 *
 * 御法語は語ごとのトークン列を持っているが、偈文の本文はただの文字列で、
 * 読みは句ごとのかな1行である。語の途中で割ってもルビとの対応は崩れないので、
 * 1字を1トークンとして渡し、どこからでも見出しに一致できるようにする。
 */
export function textToGlossTokens(text: string): GohogoToken[] {
  return Array.from(text, (char): GohogoToken => [char]);
}
