import { useEffect, useState } from "react";
import { openDatabaseFromBytes } from "./lib/db";
import type { DictionaryDb } from "./lib/db";
import { hasCachedLiveDictionary, readCachedLiveDictionaryBytes } from "./lib/dictionaryStorage";
import { MIN_GLOSS_LENGTH, buildHeadwordIndex } from "./lib/glossLinks";
import type { HeadwordIndex } from "./lib/glossLinks";
import { isStandalonePwa } from "./lib/pwaDisplayMode";

// 語釈リンク(src/lib/glossLinks.ts)のための辞書。御法語の読み物と、勤行の稽古で使う。

/**
 * 辞書(端末にダウンロード済みの浄土宗大辞典)を開き、語釈リンク用の見出しの
 * 索引を作る。辞書タブと同じく、この画面を開いている間だけ開いておく
 * (辞書タブとは同時に表示されないので、それぞれが開いて閉じる)。
 * 辞書がまだ無い・ホーム画面に追加していない場合は null のまま(リンクは出ない)。
 */
export function useGlossDictionary(): {
  db: DictionaryDb | null;
  index: HeadwordIndex | null;
  unavailable: boolean;
} {
  const [state, setState] = useState<{
    db: DictionaryDb | null;
    index: HeadwordIndex | null;
    unavailable: boolean;
  }>({ db: null, index: null, unavailable: false });

  useEffect(() => {
    let cancelled = false;
    let opened: DictionaryDb | null = null;
    async function open() {
      // 辞書タブと同じ条件(本番ではホーム画面に追加したアプリでだけ辞書を持てる)
      if (!isStandalonePwa() && !import.meta.env.DEV) throw new Error("not-installed");
      if (!(await hasCachedLiveDictionary())) throw new Error("not-downloaded");
      const bytes = await readCachedLiveDictionaryBytes();
      if (!bytes) throw new Error("not-downloaded");
      opened = await openDatabaseFromBytes(bytes);
      if (cancelled) {
        opened.close();
        return;
      }
      const index = buildHeadwordIndex(opened.listHeadwords(MIN_GLOSS_LENGTH));
      setState({ db: opened, index, unavailable: false });
    }
    open().catch(() => {
      if (!cancelled) setState({ db: null, index: null, unavailable: true });
    });
    return () => {
      cancelled = true;
      opened?.close();
    };
  }, []);

  return state;
}
