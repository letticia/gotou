import { useMemo, useState } from "react";
import FontScaleRow from "./FontScaleRow";
import GlossSheet from "./GlossSheet";
import { ChevronLeftIcon } from "./Icons";
import { findGlossSpans } from "./lib/glossLinks";
import type { GlossEntry, HeadwordIndex } from "./lib/glossLinks";
import type { GongyoPreset, GongyoUnit } from "./lib/gongyo";
import { buildPracticeSections, textToGlossTokens } from "./lib/gongyoPractice";
import { useGlossDictionary } from "./useGlossDictionary";

// 稽古。おつとめの前に、読みと言葉を確かめるための画面。
//
// 本番の経本(縦書き・全面タップでページ送り)とは別物として作る。こちらは
// 横書き・縦スクロールで差定の全体を通して見られ、辞書があれば本文の語から
// 意味を引ける(本番の画面は全面がページ送りなので、語のタップと両立しない)。

interface GongyoPracticeProps {
  preset: GongyoPreset;
  unitsById: Map<string, GongyoUnit>;
  onClose: () => void;
  /** その偈文から本番のおつとめを始める */
  onReciteFrom: (itemIndex: number) => void;
  onOpenDictionaryEntry?: (entryId: number) => void;
}

/** 本文1行。辞書が開けていれば、見出しに一致した語を語釈リンクにする */
function PracticeText({
  text,
  index,
  onGloss,
}: {
  text: string;
  index: HeadwordIndex | null;
  onGloss: (entry: GlossEntry) => void;
}) {
  const parts = useMemo(() => {
    if (!index) return [text];
    const tokens = textToGlossTokens(text);
    const nodes: React.ReactNode[] = [];
    let i = 0;
    for (const span of findGlossSpans(tokens, index)) {
      if (span.start > i) nodes.push(tokens.slice(i, span.start).map((t) => t[0]).join(""));
      nodes.push(
        <button
          key={span.start}
          type="button"
          className="gloss-link"
          onClick={() => onGloss(span.entry)}
        >
          {tokens.slice(span.start, span.end).map((t) => t[0]).join("")}
        </button>,
      );
      i = span.end;
    }
    if (i < tokens.length) nodes.push(tokens.slice(i).map((t) => t[0]).join(""));
    return nodes;
  }, [text, index, onGloss]);
  return <p className="practice-text">{parts}</p>;
}

export default function GongyoPractice({
  preset,
  unitsById,
  onClose,
  onReciteFrom,
  onOpenDictionaryEntry,
}: GongyoPracticeProps) {
  const sections = useMemo(() => buildPracticeSections(preset, unitsById), [preset, unitsById]);
  const gloss = useGlossDictionary();
  const [glossEntry, setGlossEntry] = useState<GlossEntry | null>(null);

  return (
    <div className="app gongyo-practice">
      <div className="detail-toolbar">
        <button type="button" className="back-button" onClick={onClose}>
          <ChevronLeftIcon />
          <span>戻る</span>
        </button>
        <FontScaleRow />
      </div>
      <p className="practice-preset-name">{preset.name}</p>
      <p className="practice-note">
        おつとめの前に、読みと言葉を確かめるための画面です。
        {gloss.index && "点線の付いた語を押すと、辞書の意味が出ます。"}
      </p>
      {sections.map((section, i) => (
        <section key={section.itemIndex} className="practice-section">
          <div className="practice-heading">
            <span className="practice-ordinal">{i + 1}</span>
            <h3>
              {section.title}
              {section.counter !== undefined && (
                <span className="practice-counter">×{section.counter}</span>
              )}
            </h3>
            <button
              type="button"
              className="practice-recite"
              onClick={() => onReciteFrom(section.itemIndex)}
            >
              ここからおつとめ
            </button>
          </div>
          <p className="practice-reading">{section.reading}</p>
          {section.lines.map((line, k) => (
            <div key={k} className="practice-line">
              {line.ruby && <p className="practice-ruby">{line.ruby}</p>}
              <PracticeText text={line.text} index={gloss.index} onGloss={setGlossEntry} />
            </div>
          ))}
        </section>
      ))}
      {gloss.unavailable && (
        <p className="gloss-unavailable">
          辞書をダウンロードすると、本文の語をタップして意味を引けるようになります。
        </p>
      )}
      {glossEntry && (
        <GlossSheet
          entry={glossEntry}
          db={gloss.db}
          onClose={() => setGlossEntry(null)}
          onOpenDictionaryEntry={onOpenDictionaryEntry}
        />
      )}
    </div>
  );
}
