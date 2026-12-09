import { useEffect, useState } from "react";
import HomeScreen from "./HomeScreen";
import SearchMode from "./SearchMode";
import GongyoMode from "./GongyoMode";
import GohogoMode from "./GohogoMode";
import FontScaleRow from "./FontScaleRow";
import SettingsScreen from "./SettingsScreen";
import AboutScreen from "./AboutScreen";
import HelpScreen from "./HelpScreen";
import NenkaikiScreen from "./NenkaikiScreen";
import AudienceChooser from "./AudienceChooser";
import { BookIcon, FlameIcon, GearIcon, ScrollIcon, SunriseIcon } from "./Icons";
import type { GongyoStart } from "./GongyoMode";
import type { GongyoPreset } from "./lib/gongyo";
import { parseShareHash } from "./lib/presetSharing";
import { useServiceWorkerUpdate } from "./useServiceWorkerUpdate";
import type { FontChoice } from "./lib/fontChoice";
import { fontStackFor, loadFontChoice, saveFontChoice } from "./lib/fontChoice";
import type { GongyoCounterMode } from "./lib/gongyoCounterMode";
import { loadCounterMode, saveCounterMode } from "./lib/gongyoCounterMode";
import type { GohogoHen } from "./lib/gohogoHen";
import { loadGohogoHen, saveGohogoHen } from "./lib/gohogoHen";
import type { GongyoRubySize } from "./lib/gongyoRubySize";
import { loadRubySize, saveRubySize } from "./lib/gongyoRubySize";
import type { Audience } from "./lib/audience";
import { DEFAULT_AUDIENCE, loadAudience, saveAudience } from "./lib/audience";

type Mode = "home" | "search" | "gohogo" | "gongyo";

const MODE_TITLES: Record<Mode, string> = {
  home: "今日",
  search: "辞書",
  gohogo: "御法語",
  gongyo: "勤行",
};

const FALLBACK_FONT_STACK = 'system-ui, -apple-system, "Hiragino Sans", sans-serif';

export default function App() {
  // いつも表紙(「今日」)から始める。開いたら今日やることが見えるようにするため。
  // 差定の共有リンクで開いたときだけは、受け取りの画面がある勤行から始める
  const [mode, setMode] = useState<Mode>(() =>
    parseShareHash(window.location.hash) ? "gongyo" : "home",
  );
  const [showSettings, setShowSettings] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showNenkaiki, setShowNenkaiki] = useState(false);
  // 表紙から開いた年回忌の早見表(設定を経由しないので、閉じたら表紙へ戻る)
  const [nenkaikiFromHome, setNenkaikiFromHome] = useState(false);
  // 表紙から勤行タブへ「何をするか」を渡すための受け渡し
  const [gongyoStart, setGongyoStart] = useState<GongyoStart | null>(null);
  // 表紙の検索窓から辞書タブへ検索語を渡すための受け渡し
  const [dictionaryQuery, setDictionaryQuery] = useState<string | null>(null);
  // 使う人(僧侶/檀信徒)。まだ選んでいなければ null で、初回の問いを出す
  const [audience, setAudience] = useState<Audience | null>(() => loadAudience());
  // 差定の共有URLで開いたかどうかは最初の描画の前に決める。お寺で配られたリンクを
  // 開いた人に、受け取りより先に「どなたが使うか」を尋ねないため
  const [pendingImport, setPendingImport] = useState<GongyoPreset | null>(() =>
    parseShareHash(window.location.hash),
  );
  const [arrivedByShare] = useState(() => parseShareHash(window.location.hash) !== null);
  // 辞書の「今日の御法語」から御法語タブのその章へ渡すための受け渡し
  // (差定の共有URLで勤行へ飛ばす pendingImport と同じ流儀)
  const [gohogoTarget, setGohogoTarget] = useState<{ hen: GohogoHen; chapter: number } | null>(
    null,
  );
  // 御法語の語釈から「辞書で開く」で辞書タブのその項目へ渡すための受け渡し
  const [dictionaryTarget, setDictionaryTarget] = useState<number | null>(null);
  const [fontChoice, setFontChoice] = useState<FontChoice>(() => loadFontChoice());
  // GongyoMode自身はマウント時にloadCounterMode()を直接読むため、ここでの状態は
  // 設定画面へ値を渡し・変更を保存する橋渡し役のみ(GongyoModeへは渡さない)
  const [counterMode, setCounterMode] = useState<GongyoCounterMode>(() => loadCounterMode());
  // 篇の選択も同様。GongyoModeは再マウント時にloadGohogoHen()を直接読む
  const [gohogoHen, setGohogoHen] = useState<GohogoHen>(() => loadGohogoHen());
  // 勤行の読みの大きさも同様(GongyoModeは再マウント時に直接読む)
  const [rubySize, setRubySize] = useState<GongyoRubySize>(() => loadRubySize());
  // 勤行の読誦中は画面全体を経本にする(タブバー・ナビバーを隠す)。
  // 「画面下半分どこでもタップでページ送り」(CLAUDE.md)とボトムタブバーは
  // 操作が衝突するため、読誦中だけは必ず隠す。GongyoModeが状態を教えてくれる。
  const [gongyoImmersive, setGongyoImmersive] = useState(false);
  const { updateAvailable, applyUpdate } = useServiceWorkerUpdate();

  // 差定の共有URL(#share=...)を開いた場合は勤行モードで受け取りの確認を出す
  // (上の初期値で決めてある)。ここではURLから差定を消すだけ
  useEffect(() => {
    if (parseShareHash(window.location.hash)) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }, []);

  // 選択中のフォントをCSS変数(--app-font-family)経由でアプリ全体(辞書・勤行両方)に反映する。
  // Webフォントが読み込めない場合に備え、既存のシステムフォント列を後段に残す。
  useEffect(() => {
    document.documentElement.style.setProperty(
      "--app-font-family",
      `${fontStackFor(fontChoice)}, ${FALLBACK_FONT_STACK}`,
    );
  }, [fontChoice]);

  function handleFontChange(next: FontChoice) {
    setFontChoice(next);
    saveFontChoice(next);
  }

  function handleCounterModeChange(next: GongyoCounterMode) {
    setCounterMode(next);
    saveCounterMode(next);
  }

  function handleRubySizeChange(next: GongyoRubySize) {
    setRubySize(next);
    saveRubySize(next);
  }

  function handleAudienceChange(next: Audience) {
    setAudience(next);
    saveAudience(next);
  }

  function handleGohogoHenChange(next: GohogoHen) {
    setGohogoHen(next);
    saveGohogoHen(next);
  }

  function handleOpenDictionaryEntry(entryId: number) {
    setDictionaryTarget(entryId);
    setMode("search");
  }

  function handleStartGongyo(start: GongyoStart) {
    setGongyoStart(start);
    setMode("gongyo");
  }

  function handleSearchFromHome(query: string) {
    setDictionaryQuery(query || null);
    setMode("search");
  }

  function handleOpenGohogo(hen: GohogoHen, chapter: number) {
    setGohogoTarget({ hen, chapter });
    setMode("gohogo");
  }

  // 初回の問い。共有リンクで開いた回は出さない(受け取ってそのままおつとめに入れる
  // ようにし、次に開いたときに尋ねる)
  const choosingAudience = audience === null && !arrivedByShare;
  // 設定とその配下、または表紙から開いた早見表。タブの中身の代わりに全面に出す
  const overlayOpen = showSettings || nenkaikiFromHome;
  const immersive = mode === "gongyo" && gongyoImmersive && !overlayOpen;
  const showTabBar = !overlayOpen && !immersive && !choosingAudience;

  const shellClassName = [
    "shell",
    mode === "gongyo" && !overlayOpen && !choosingAudience && "shell-gongyo",
    overlayOpen && "shell-settings",
    showTabBar && "shell-with-tab-bar",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={shellClassName}>
      <div className="prototype-notice">
        これは開発中のプロトタイプです。浄土宗の公式アプリではありません。
      </div>
      {updateAvailable && (
        <div className="update-banner">
          <span>アプリの更新があります。</span>
          <button type="button" onClick={applyUpdate}>
            再読み込み
          </button>
        </div>
      )}
      {choosingAudience ? (
        <AudienceChooser onChoose={handleAudienceChange} />
      ) : nenkaikiFromHome ? (
        <NenkaikiScreen onClose={() => setNenkaikiFromHome(false)} backLabel="今日" />
      ) : showSettings ? (
        showHelp ? (
          <HelpScreen onClose={() => setShowHelp(false)} />
        ) : showNenkaiki ? (
          <NenkaikiScreen onClose={() => setShowNenkaiki(false)} />
        ) : showAbout ? (
          <AboutScreen onClose={() => setShowAbout(false)} />
        ) : (
          <SettingsScreen
            audience={audience}
            onAudienceChange={handleAudienceChange}
            fontChoice={fontChoice}
            onFontChange={handleFontChange}
            counterMode={counterMode}
            onCounterModeChange={handleCounterModeChange}
            gohogoHen={gohogoHen}
            onGohogoHenChange={handleGohogoHenChange}
            rubySize={rubySize}
            onRubySizeChange={handleRubySizeChange}
            onClose={() => setShowSettings(false)}
            onOpenHelp={() => setShowHelp(true)}
            onOpenAbout={() => setShowAbout(true)}
            onOpenNenkaiki={() => setShowNenkaiki(true)}
          />
        )
      ) : (
        <>
          {!immersive && (
            <header className="nav-bar">
              <h1 className="nav-bar-title">{MODE_TITLES[mode]}</h1>
              <button
                type="button"
                className="nav-bar-button"
                onClick={() => setShowSettings(true)}
                aria-label="設定"
              >
                <GearIcon />
              </button>
            </header>
          )}
          {mode === "home" && (
            <HomeScreen
              audience={audience ?? DEFAULT_AUDIENCE}
              onRecite={() => handleStartGongyo("recite")}
              onResume={() => handleStartGongyo("resume")}
              onPractice={() => handleStartGongyo("practice")}
              onOpenPicker={() => handleStartGongyo("picker")}
              onOpenGohogo={handleOpenGohogo}
              onOpenNenkaiki={() => setNenkaikiFromHome(true)}
              onSearch={handleSearchFromHome}
            />
          )}
          {mode === "search" && (
            <SearchMode
              initialQuery={dictionaryQuery}
              onQueryHandled={() => setDictionaryQuery(null)}
              initialEntryId={dictionaryTarget}
              onEntryHandled={() => setDictionaryTarget(null)}
            />
          )}
          {mode === "gohogo" && (
            <GohogoMode
              initialTarget={gohogoTarget}
              onTargetHandled={() => setGohogoTarget(null)}
              fontScaleRow={<FontScaleRow />}
              onOpenDictionaryEntry={handleOpenDictionaryEntry}
            />
          )}
          {mode === "gongyo" && (
            <GongyoMode
              pendingImport={pendingImport}
              onImportHandled={() => setPendingImport(null)}
              start={gongyoStart}
              onStartHandled={() => setGongyoStart(null)}
              onImmersiveChange={setGongyoImmersive}
              onExit={() => setMode("home")}
              onOpenDictionaryEntry={handleOpenDictionaryEntry}
            />
          )}
        </>
      )}
      {showTabBar && (
        <nav className="tab-bar">
          <button
            type="button"
            className={mode === "home" ? "tab-bar-item active" : "tab-bar-item"}
            onClick={() => setMode("home")}
            aria-current={mode === "home" ? "page" : undefined}
          >
            <SunriseIcon />
            <span>今日</span>
          </button>
          <button
            type="button"
            className={mode === "search" ? "tab-bar-item active" : "tab-bar-item"}
            onClick={() => setMode("search")}
            aria-current={mode === "search" ? "page" : undefined}
          >
            <BookIcon />
            <span>辞書</span>
          </button>
          <button
            type="button"
            className={mode === "gohogo" ? "tab-bar-item active" : "tab-bar-item"}
            onClick={() => setMode("gohogo")}
            aria-current={mode === "gohogo" ? "page" : undefined}
          >
            <ScrollIcon />
            <span>御法語</span>
          </button>
          <button
            type="button"
            className={mode === "gongyo" ? "tab-bar-item active" : "tab-bar-item"}
            onClick={() => setMode("gongyo")}
            aria-current={mode === "gongyo" ? "page" : undefined}
          >
            <FlameIcon />
            <span>勤行</span>
          </button>
        </nav>
      )}
    </div>
  );
}
