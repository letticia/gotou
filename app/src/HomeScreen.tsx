import { useMemo, useState } from "react";
import { ChevronRightIcon } from "./Icons";
import type { Audience } from "./lib/audience";
import { loadGongyoPresets, loadGongyoUnits } from "./lib/gongyo";
import { chapterToKanji } from "./lib/gohogo";
import type { GohogoHen } from "./lib/gohogoHen";
import { GOHOGO_HEN_LABELS } from "./lib/gohogoHen";
import { isResumable, loadProgress } from "./lib/gongyoProgress";
import { homeSections, resolveServicePreset, todayGohogo } from "./lib/home";
import type { HomeSection } from "./lib/home";
import { formatJaDate } from "./lib/jaDate";
import { loadLastPresetId, loadUserPresets } from "./lib/userPresets";

// 表紙(「今日」の画面)。開いたら今日やることが1画面で見えるようにする。
// 並びは使う人(僧侶/檀信徒)で変える(src/lib/home.ts)。
// ここは入口だけを置き、中身は各タブに任せる(受け渡しは App が持つ)。

interface HomeScreenProps {
  audience: Audience;
  /** 前回の差定ではじめからつとめる */
  onRecite: () => void;
  /** 中断したところからつとめる */
  onResume: () => void;
  /** 前回の差定で稽古する(読みと言葉を確かめる) */
  onPractice: () => void;
  onOpenPicker: () => void;
  onOpenGohogo: (hen: GohogoHen, chapter: number) => void;
  onOpenNenkaiki: () => void;
  /** 辞書タブへ移り、この語で引く(空なら辞書を開くだけ) */
  onSearch: (query: string) => void;
}

export default function HomeScreen({
  audience,
  onRecite,
  onResume,
  onPractice,
  onOpenPicker,
  onOpenGohogo,
  onOpenNenkaiki,
  onSearch,
}: HomeScreenProps) {
  // 日付はマウント時に1回だけ決める(日をまたいだら次に表紙を開いたときに変わればよい)
  const [today] = useState(() => new Date());
  const [query, setQuery] = useState("");

  const service = useMemo(() => {
    const preset = resolveServicePreset(
      loadLastPresetId(),
      loadUserPresets(),
      loadGongyoPresets(),
    );
    if (!preset) return null;
    const progress = loadProgress();
    const canResume = isResumable(progress, preset.id, Date.now());
    // 中断した偈文の名前。日替わり御法語のように表に無いものは名前を出さない
    const resumeUnitId = canResume ? preset.items[progress!.itemIndex]?.unit : undefined;
    const resumeTitle = resumeUnitId ? loadGongyoUnits().get(resumeUnitId)?.title : undefined;
    return { preset, canResume, resumeTitle };
  }, []);

  const gohogo = useMemo(() => todayGohogo(today), [today]);

  function handleSearchSubmit(event: React.FormEvent) {
    event.preventDefault();
    onSearch(query.trim());
  }

  const sections: Record<HomeSection, React.ReactNode> = {
    service: service && (
      <section key="service" className="home-section">
        <h2 className="home-heading">おつとめ</h2>
        <div className="home-service">
          <p className="home-service-name">{service.preset.name}</p>
          {service.preset.from && <p className="home-service-from">{service.preset.from}</p>}
          {/* 中断したところがあれば、続きを主にする(戻ってきた人はたいてい続きを読む) */}
          {service.canResume ? (
            <>
              <button type="button" className="home-primary" onClick={onResume}>
                {service.resumeTitle ? `続きから ─ ${service.resumeTitle}` : "続きから"}
              </button>
              <button type="button" className="home-secondary" onClick={onRecite}>
                はじめからつとめる
              </button>
            </>
          ) : (
            <button type="button" className="home-primary" onClick={onRecite}>
              おつとめを始める
            </button>
          )}
        </div>
        <ul className="home-links">
          <li>
            <button type="button" onClick={onPractice}>
              <span>
                稽古する<span className="home-link-note">読みと言葉を確かめる</span>
              </span>
              <ChevronRightIcon />
            </button>
          </li>
          <li>
            <button type="button" onClick={onOpenPicker}>
              <span>{audience === "priest" ? "差定を選ぶ・配る" : "ほかの差定を選ぶ"}</span>
              <ChevronRightIcon />
            </button>
          </li>
        </ul>
      </section>
    ),
    gohogo: gohogo.length > 0 && (
      <section key="gohogo" className="home-section">
        <h2 className="home-heading">今日の御法語</h2>
        <ul className="gohogo-today-list home-card">
          {gohogo.map(({ hen, chapter }) => (
            <li key={hen}>
              <button type="button" onClick={() => onOpenGohogo(hen, chapter.chapter)}>
                <span className="gohogo-today-hen">{GOHOGO_HEN_LABELS[hen]}</span>
                <span className="gohogo-today-chapter">第{chapterToKanji(chapter.chapter)}章</span>
                <span className="gohogo-today-title">{chapter.title}</span>
                <ChevronRightIcon />
              </button>
            </li>
          ))}
        </ul>
      </section>
    ),
    nenkaiki: (
      <section key="nenkaiki" className="home-section">
        <ul className="home-links">
          <li>
            <button type="button" onClick={onOpenNenkaiki}>
              <span>年回忌の早見表</span>
              <ChevronRightIcon />
            </button>
          </li>
        </ul>
      </section>
    ),
    search: (
      <section key="search" className="home-section">
        <h2 className="home-heading">辞書を引く</h2>
        <form className="home-search" onSubmit={handleSearchSubmit}>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="読みまたは見出し語"
            className="search-input"
            enterKeyHint="search"
          />
          <button type="submit" className="home-search-submit">
            引く
          </button>
        </form>
      </section>
    ),
  };

  return (
    <div className="home">
      <p className="home-date">{formatJaDate(today)}</p>
      {homeSections(audience).map((section) => sections[section])}
    </div>
  );
}
