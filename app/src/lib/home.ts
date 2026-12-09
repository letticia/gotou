import type { Audience } from "./audience";
import type { GongyoPreset } from "./gongyo";
import type { GohogoChapter } from "./gohogo";
import { chapterNumberForDate, getGohogoChapter } from "./gohogo";
import type { GohogoHen } from "./gohogoHen";

/**
 * 表紙(「今日」の画面)。開いたら今日やることが1画面で見えるようにする。
 * 載せるものは使う人によらず同じで、並びだけを変える(機能は隠さない)。
 *
 * service … おつとめ(前回の差定)。続きからもここに出す
 * gohogo … 今日の御法語
 * nenkaiki … 年回忌の早見表
 * search … 辞書の検索窓
 */
export type HomeSection = "service" | "gohogo" | "nenkaiki" | "search";

/** 檀信徒はおつとめから、僧侶は辞書から(開発者=僧侶と決めた並び、2026-12) */
const SECTION_ORDER: Record<Audience, HomeSection[]> = {
  lay: ["service", "gohogo", "nenkaiki", "search"],
  priest: ["search", "service", "gohogo", "nenkaiki"],
};

export function homeSections(audience: Audience): HomeSection[] {
  return SECTION_ORDER[audience];
}

/** 何も選んだことが無い人の差定(選択UIが無い頃からの既定値) */
export const DEFAULT_PRESET_ID = "nichijo-gongyo-sanbujo";

/**
 * 表紙の「おつとめ」で始める差定。前回使ったもの、無ければ既定のもの。
 * 前回の差定が消されていた場合(マイ差定の削除)も既定へ戻す。
 */
export function resolveServicePreset(
  lastPresetId: string | null,
  userPresets: GongyoPreset[],
  builtinPresets: Map<string, GongyoPreset>,
): GongyoPreset | null {
  if (lastPresetId) {
    const found =
      userPresets.find((p) => p.id === lastPresetId) ?? builtinPresets.get(lastPresetId);
    if (found) return found;
  }
  return builtinPresets.get(DEFAULT_PRESET_ID) ?? null;
}

export interface TodayGohogo {
  hen: GohogoHen;
  chapter: GohogoChapter;
}

/** その日の御法語(前篇・後篇それぞれ、日付と同じ番号の章) */
export function todayGohogo(date: Date): TodayGohogo[] {
  const number = chapterNumberForDate(date);
  const result: TodayGohogo[] = [];
  for (const hen of ["zenpen", "kohen"] as GohogoHen[]) {
    const chapter = getGohogoChapter(hen, number);
    if (chapter) result.push({ hen, chapter });
  }
  return result;
}
