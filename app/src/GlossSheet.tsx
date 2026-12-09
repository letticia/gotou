import { useMemo } from "react";
import type { DictionaryDb } from "./lib/db";
import type { GlossEntry } from "./lib/glossLinks";

// 語釈の小窓。語釈リンクを押した語の、辞書の書き出しを画面の下に出す。
// 御法語の読み物と、勤行の稽古で使う。

interface GlossSheetProps {
  entry: GlossEntry;
  db: DictionaryDb | null;
  onClose: () => void;
  /** 「辞書で開く」を押したとき、辞書タブのその項目へ渡す */
  onOpenDictionaryEntry?: (entryId: number) => void;
}

export default function GlossSheet({ entry, db, onClose, onOpenDictionaryEntry }: GlossSheetProps) {
  const excerpt = useMemo(() => (db ? db.getExcerpt(entry.id, 120) : ""), [entry, db]);
  return (
    <div className="gloss-sheet-backdrop" onClick={onClose}>
      <div
        className="gloss-sheet"
        role="dialog"
        aria-label={`${entry.title}の意味`}
        onClick={(e) => e.stopPropagation()}
      >
        <p className="gloss-sheet-title">
          {entry.title}
          <span className="gloss-sheet-reading">{entry.reading}</span>
        </p>
        <p className="gloss-sheet-excerpt">{excerpt}</p>
        <p className="gloss-sheet-source">出典: 浄土宗大辞典(非公式・本アプリ独自の変換による表示です)</p>
        <div className="gloss-sheet-actions">
          {onOpenDictionaryEntry && (
            <button
              type="button"
              className="gloss-sheet-open"
              onClick={() => {
                onClose();
                onOpenDictionaryEntry(entry.id);
              }}
            >
              辞書で開く
            </button>
          )}
          <button type="button" onClick={onClose}>
            閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
