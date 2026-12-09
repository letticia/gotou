import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildOutline,
  buildPages,
  firstPageIndexOfItem,
  loadGongyoPresets,
  loadGongyoUnits,
  resolveDisplayRuby,
  resolveProgressPageIndex,
  sizeTierFor,
  verticalColumnCount,
  verticalMaxLineLength,
} from "./lib/gongyo";
import type { GongyoPage, GongyoPageLine, GongyoPreset } from "./lib/gongyo";
import type { GongyoProgress } from "./lib/gongyoProgress";
import {
  clearProgress,
  isResumable,
  loadProgress,
  saveProgress,
} from "./lib/gongyoProgress";
import {
  formatGohogoIntroLabel,
  getGohogoChapter,
  chapterNumberForDate,
  presetUsesDailyGohogo,
  withDailyGohogo,
} from "./lib/gohogo";
import { loadGohogoHen } from "./lib/gohogoHen";
import { DEFAULT_PRESET_ID } from "./lib/home";
import { loadCounterMode } from "./lib/gongyoCounterMode";
import { RUBY_TO_TEXT_RATIO, loadRubySize } from "./lib/gongyoRubySize";
import { loadOrientation, saveOrientation, toggleOrientation } from "./lib/gongyoOrientation";
import { advance, goBack, initState } from "./lib/gongyoNav";
import type { GongyoNavState } from "./lib/gongyoNav";
import {
  deleteUserPreset,
  duplicatePreset,
  generateUserPresetId,
  loadLastPresetId,
  loadUserPresets,
  saveLastPresetId,
  saveUserPreset,
} from "./lib/userPresets";
import GongyoOutline from "./GongyoOutline";
import GongyoPractice from "./GongyoPractice";
import { findSamePreset, receivedInIosBrowser } from "./lib/presetDistribution";
import { buildShareUrl } from "./lib/presetSharing";
import { isStandalonePwa } from "./lib/pwaDisplayMode";
import PresetEditor from "./PresetEditor";
import PresetPicker from "./PresetPicker";
import { ListIcon } from "./Icons";

/** 表紙から勤行タブを開くときに「何をするか」を渡す。
 *  recite … 前回の差定をはじめからつとめる / resume … 中断したところから /
 *  practice … 稽古(読みと言葉を確かめる) / picker … 差定を選ぶ */
export type GongyoStart = "recite" | "resume" | "practice" | "picker";

// Screen Wake Lock API: 対応ブラウザでのみ有効。取得に失敗しても機能に支障はないため無視する。
// 回転ロックはFullscreen API依存で環境により不安定なため今回はスコープ外。
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    navigator.wakeLock
      .request("screen")
      .then((s) => {
        if (cancelled) {
          s.release();
        } else {
          sentinel = s;
        }
      })
      .catch(() => {
        // 非対応・拒否時は静かに諦める
      });

    return () => {
      cancelled = true;
      sentinel?.release().catch(() => {});
    };
  }, [active]);
}

type View =
  | { name: "reciting" }
  | { name: "practice" }
  | { name: "picker" }
  | { name: "editor"; preset: GongyoPreset }
  | { name: "import"; preset: GongyoPreset };

interface GongyoModeProps {
  pendingImport?: GongyoPreset | null;
  onImportHandled?: () => void;
  /** 表紙から渡された、開いてすぐにすること */
  start?: GongyoStart | null;
  onStartHandled?: () => void;
  /** 読誦中(=画面全体を経本にすべき状態)かどうかをAppに伝える */
  onImmersiveChange?: (immersive: boolean) => void;
  /** おつとめを終えて表紙へ戻る */
  onExit?: () => void;
  /** 稽古の語釈から「辞書で開く」で辞書タブのその項目へ渡す */
  onOpenDictionaryEntry?: (entryId: number) => void;
}

export default function GongyoMode({
  pendingImport,
  onImportHandled,
  start,
  onStartHandled,
  onImmersiveChange,
  onExit,
  onOpenDictionaryEntry,
}: GongyoModeProps = {}) {
  const unitsById = useMemo(() => loadGongyoUnits(), []);
  const builtinPresetsById = useMemo(() => loadGongyoPresets(), []);
  const [userPresets, setUserPresets] = useState<GongyoPreset[]>(() => loadUserPresets());
  const [presetId, setPresetId] = useState<string>(() => loadLastPresetId() ?? DEFAULT_PRESET_ID);
  const [view, setView] = useState<View>({ name: "reciting" });
  const [introShown, setIntroShown] = useState(false);
  // 式次第の一覧。viewには載せない(理由はGongyoOutline.tsx冒頭)
  const [showOutline, setShowOutline] = useState(false);
  // 前回の中断位置。扉の「続きから」を出すかどうかの判断に使う
  const [savedProgress, setSavedProgress] = useState(() => loadProgress());
  const [orientation, setOrientation] = useState(() => loadOrientation());
  // 十念・三唱礼の数え方(簡易表示/カウントダウン)。切り替えは設定画面でのみ行う
  // (Appは設定画面表示中GongyoModeをアンマウントするため、再マウント時にここで
  // 読み直すだけで最新の設定が反映される。orientationのようなヘッダートグルは無い)
  const [counterMode] = useState(() => loadCounterMode());
  // 読み(ルビ)の大きさ。設定画面で変える(再マウント時に読み直す)
  const [rubySize] = useState(() => loadRubySize());
  const rubyRatio = RUBY_TO_TEXT_RATIO[rubySize];
  // 日替わり御法語で読む篇。counterModeと同じく、再マウント時に読み直す
  const [gohogoHen] = useState(() => loadGohogoHen());
  // その日の章を1回だけ決め、勤行の間は動かさない。日付をまたいでもおつとめの
  // 途中で章が入れ替わらないようにするため(docs/saijo-spec.md)。
  // 勤行モードを離れると再マウントされ、そのとき改めて当日の章になる。
  const [sessionDate] = useState(() => new Date());

  // 共有URLを開いた直後に取り込み確認画面へ遷移する
  useEffect(() => {
    if (pendingImport) {
      setView({ name: "import", preset: pendingImport });
    }
  }, [pendingImport]);

  // 読誦画面(扉を過ぎた本編)だけが没入表示。扉・差定選択・編集・取り込みは
  // 通常のクロム付き画面のまま(扉から辞書タブへ戻れる必要があるため)。
  const immersive = view.name === "reciting" && introShown;
  useEffect(() => {
    onImmersiveChange?.(immersive);
  }, [immersive, onImmersiveChange]);

  // 勤行モードを抜けるとき(アンマウント時)は必ず没入を解除する。
  // 解除し損ねるとタブバーが出ないまま辞書へ戻れなくなる。
  useEffect(() => {
    return () => onImmersiveChange?.(false);
  }, [onImmersiveChange]);

  const userPresetsById = useMemo(() => {
    const map = new Map<string, GongyoPreset>();
    for (const p of userPresets) map.set(p.id, p);
    return map;
  }, [userPresets]);

  const preset = userPresetsById.get(presetId) ?? builtinPresetsById.get(presetId) ?? null;
  // 差定を組む前に gohogo-daily を当日の章へ解決する。buildPagesには手を入れない
  // (unitsById.get(item.unit)で引かれる表に入れておけば足りる)。
  const resolvedUnits = useMemo(
    () => withDailyGohogo(unitsById, sessionDate, gohogoHen),
    [unitsById, sessionDate, gohogoHen],
  );
  // 縦書きと横書きでは1タップで進む行数が異なるため、向きが変わるとページ構成も変わる
  const pages = useMemo(
    () =>
      preset ? buildPages(preset, resolvedUnits, orientation, counterMode, rubyRatio) : [],
    [preset, resolvedUnits, orientation, counterMode, rubyRatio],
  );

  const outline = useMemo(() => buildOutline(pages), [pages]);

  const [nav, setNav] = useState<GongyoNavState>(() => initState(pages));
  // 縦横の切り替え時に、戻り先として覚えておく差定内の位置(向き変更でページ番号が変わるため)
  const restoreItemIndexRef = useRef<number | null>(null);

  // プリセット切り替え時に読書位置をリセットする。
  // ただし向きの切り替えでpagesが作り直された場合は、読誦中の偈文の先頭に留まる。
  useEffect(() => {
    const restoreItemIndex = restoreItemIndexRef.current;
    restoreItemIndexRef.current = null;
    setNav(
      initState(
        pages,
        restoreItemIndex === null ? 0 : firstPageIndexOfItem(pages, restoreItemIndex),
      ),
    );
  }, [pages]);

  // 表紙から渡された指示を実行する。上の「pagesが変わったら先頭へ」の後に
  // 置くこと(同じ描画のあとに両方が走り、後から設定したこちらの位置が残る)。
  useEffect(() => {
    if (!start) return;
    onStartHandled?.();
    if (start === "picker" || start === "practice") {
      setView(start === "picker" ? { name: "picker" } : { name: "practice" });
      return;
    }
    setView({ name: "reciting" });
    if (pages.length === 0) return;
    if (start === "resume" && preset && isResumable(savedProgress, preset.id, Date.now())) {
      setNav(navFromProgress(pages, savedProgress!));
    } else {
      // はじめから。扉でタップして始めるのと同じ扱い(表紙がすでに扉の役をしている)
      setNav(initState(pages));
    }
    setIntroShown(true);
    // 渡された瞬間の状態で1回だけ実行する(depsはstartだけ)
  }, [start]);

  useWakeLock(view.name === "reciting" && pages.length > 0);

  // 読誦中の位置を保存し続ける。アプリが不意に終了しても読み手が戻れるようにする。
  // 扉に居る間は保存しない(まだ読み始めていないのに前回の中断位置を潰さないため)。
  useEffect(() => {
    if (!introShown || !preset || pages.length === 0) return;
    const pageIndex = Math.min(nav.pageIndex, pages.length - 1);
    const page = pages[pageIndex];
    if (!page) return;
    saveProgress({
      presetId: preset.id,
      itemIndex: page.itemIndex,
      // 向きの切り替えでページ分割が変わるため、絶対ページ番号ではなく
      // その項目の何ページ目かで持つ
      pageOffset: pageIndex - firstPageIndexOfItem(pages, page.itemIndex),
      counterRemaining: nav.counterRemaining,
      savedAt: Date.now(),
    });
  }, [introShown, preset, pages, nav]);

  /** 中断位置を捨てる(明示的に読み始め直したとき・読み終えたとき) */
  function forgetProgress() {
    clearProgress();
    setSavedProgress(null);
  }

  function handleStart(id: string) {
    setPresetId(id);
    saveLastPresetId(id);
    setIntroShown(false);
    setShowOutline(false);
    // 差定を選び直すのは「はじめから始める」という意思表示なので、中断位置は捨てる
    forgetProgress();
    setView({ name: "reciting" });
  }

  function handleDuplicateEdit(source: GongyoPreset) {
    const draft = duplicatePreset(source, generateUserPresetId(), `${source.name}(コピー)`);
    setView({ name: "editor", preset: draft });
  }

  function handleEditUser(id: string) {
    const target = userPresetsById.get(id);
    if (target) setView({ name: "editor", preset: target });
  }

  function handleDeleteUser(id: string) {
    deleteUserPreset(id);
    setUserPresets(loadUserPresets());
    if (id === presetId) {
      setPresetId(DEFAULT_PRESET_ID);
      saveLastPresetId(DEFAULT_PRESET_ID);
    }
  }

  function handleSaveEditor(updated: GongyoPreset) {
    saveUserPreset(updated);
    setUserPresets(loadUserPresets());
    setView({ name: "picker" });
  }

  /**
   * 受け取った差定をマイ差定に入れ、そのidを返す。
   * 送信元のidは使わず、自分の差定として新しいidを振る。
   * 中身(名前・配布元・並び)が同じものが既にあれば、重複を作らずそれを使う
   * (お寺で配られたリンクを2回開く、は普通に起こる)。
   */
  function importPreset(incoming: GongyoPreset): string {
    const same = findSamePreset(loadUserPresets(), incoming);
    if (same) return same.id;
    const id = generateUserPresetId();
    // 雛形の対象(audience)は受け取った側では意味を持たないので持ち込まない
    const { audience: _audience, ...rest } = incoming;
    saveUserPreset({ ...rest, id });
    setUserPresets(loadUserPresets());
    return id;
  }

  /** 差定選択の画面でリンク・JSONを貼り付けた場合も、同じ受け取り画面を通す */
  function handleImportFromPaste(incoming: GongyoPreset) {
    setView({ name: "import", preset: incoming });
  }

  /** 受け取ったらその差定を選び、扉まで直行する(差定選択に戻さない) */
  function handleConfirmImport(incoming: GongyoPreset) {
    const id = importPreset(incoming);
    onImportHandled?.();
    handleStart(id);
  }

  function handleDeclineImport() {
    onImportHandled?.();
    setView({ name: "reciting" });
  }

  if (view.name === "picker") {
    return (
      <PresetPicker
        builtinPresets={Array.from(builtinPresetsById.values())}
        userPresets={userPresets}
        onStart={handleStart}
        onDuplicateEdit={handleDuplicateEdit}
        onEditUser={handleEditUser}
        onDeleteUser={handleDeleteUser}
        onImportPreset={handleImportFromPaste}
        onClose={() => setView({ name: "reciting" })}
      />
    );
  }

  if (view.name === "import") {
    const importPages = buildPages(view.preset, resolvedUnits);
    const includedUnitTitles = Array.from(
      new Set(
        view.preset.items
          .map((item) => resolvedUnits.get(item.unit)?.title)
          .filter((title): title is string => Boolean(title)),
      ),
    );
    const showIosNote = receivedInIosBrowser(
      navigator.userAgent,
      navigator.maxTouchPoints ?? 0,
      isStandalonePwa(),
    );
    return (
      <div className="preset-picker">
        <div className="preset-picker-header">
          <h2>差定を受け取りました</h2>
        </div>
        {view.preset.from && (
          <p className="preset-import-from">{view.preset.from} から届いた差定です</p>
        )}
        <p className="preset-name">{view.preset.name}</p>
        <p className="preset-import-summary">
          偈文{includedUnitTitles.length}種類・全{importPages.length}ページ
        </p>
        <ul className="preset-list">
          {includedUnitTitles.map((title) => (
            <li key={title} className="preset-list-item">
              <span className="preset-name">{title}</span>
            </li>
          ))}
        </ul>
        <div className="preset-actions">
          <button type="button" className="preset-save" onClick={() => handleConfirmImport(view.preset)}>
            追加して始める
          </button>
          <button type="button" className="gongyo-back" onClick={handleDeclineImport}>
            追加しない
          </button>
        </div>
        {showIosNote && <IosInstallNote preset={view.preset} />}
      </div>
    );
  }

  if (view.name === "editor") {
    return (
      <PresetEditor
        preset={view.preset}
        unitsById={resolvedUnits}
        onSave={handleSaveEditor}
        onCancel={() => setView({ name: "picker" })}
      />
    );
  }

  if (!preset || pages.length === 0) {
    return (
      <div className="gongyo">
        <p className="gongyo-error">差定を読み込めませんでした。</p>
        <button type="button" className="gongyo-back" onClick={() => setView({ name: "picker" })}>
          差定を選ぶ
        </button>
      </div>
    );
  }

  if (view.name === "practice") {
    return (
      <GongyoPractice
        preset={preset}
        unitsById={resolvedUnits}
        onClose={() => setView({ name: "reciting" })}
        onReciteFrom={(itemIndex) => {
          setNav(initState(pages, firstPageIndexOfItem(pages, itemIndex)));
          setIntroShown(true);
          setView({ name: "reciting" });
        }}
        onOpenDictionaryEntry={onOpenDictionaryEntry}
      />
    );
  }

  function handleOpenPicker(event: React.MouseEvent) {
    event.stopPropagation();
    setView({ name: "picker" });
  }

  function handleToggleOrientation() {
    setShowOutline(false);
    // 向きが変わると1タップで進む行数が変わりページ番号がずれるため、
    // 読誦中の偈文を覚えておき、切り替え後はその先頭から続けられるようにする
    restoreItemIndexRef.current = pages[nav.pageIndex]?.itemIndex ?? null;
    const next = toggleOrientation(orientation);
    setOrientation(next);
    saveOrientation(next);
  }

  /** 中断位置から読み始める。扉は全面が「始める」タップ領域なので伝播を止める */
  function handleResume(event: React.MouseEvent) {
    event.stopPropagation();
    if (!savedProgress) return;
    setNav(navFromProgress(pages, savedProgress));
    setIntroShown(true);
  }

  // 扉に当日の御法語を示す。日替わり御法語を含む差定のときだけ出す
  // (どの章を読むことになるかを、始める前に分かるようにする)
  const gohogoChapter = presetUsesDailyGohogo(preset)
    ? getGohogoChapter(gohogoHen, chapterNumberForDate(sessionDate))
    : null;
  const gohogoIntroLabel = gohogoChapter
    ? formatGohogoIntroLabel(gohogoHen, gohogoChapter)
    : null;

  // 「続きから」は、同じ差定の・半日以内の・先頭ではない中断位置があるときだけ出す
  const canResume = isResumable(savedProgress, presetId, Date.now());
  const resumeTitle = canResume
    ? pages[
        resolveProgressPageIndex(pages, savedProgress!.itemIndex, savedProgress!.pageOffset)
      ]?.unitTitle
    : undefined;

  if (!introShown) {
    // 扉(導入画面)は差定名だけを表示する経本の表紙のようなもののため、
    // 縦/横トグルの対象にせず常に縦書き・中央表示にする(#6)。
    // 本文と同じ.gongyo-line/.gongyo-textの構造に乗せることで、
    // 字送り・中央揃えのロジックをそのまま再利用する。
    const introLines: GongyoPageLine[] = [{ text: preset.name }];
    return (
      <div className="gongyo gongyo-vertical gongyo-intro" onClick={() => setIntroShown(true)}>
        <div className="gongyo-header">
          {/* 稽古への入口。本文の下に置くと差定名の高さを削って折り返すので、
              ヘッダーに置く。扉は全面が「始める」のタップ領域なので伝播を止める */}
          <button
            type="button"
            className="gongyo-intro-practice"
            onClick={(event) => {
              event.stopPropagation();
              setView({ name: "practice" });
            }}
          >
            稽古する
          </button>
          <button type="button" className="gongyo-preset-select" onClick={handleOpenPicker}>
            差定を選ぶ
          </button>
        </div>
        <div className="gongyo-body">
          <div
            className="gongyo-lines"
            style={
              {
                "--gongyo-columns": verticalColumnCount(introLines),
                "--gongyo-max-chars": Math.ceil(verticalMaxLineLength(introLines)),
              } as React.CSSProperties
            }
          >
            <div className="gongyo-line-group">
              <div className="gongyo-line">
                <p className="gongyo-text">{preset.name}</p>
              </div>
            </div>
          </div>
        </div>
        {preset.from && <p className="gongyo-intro-from">{preset.from}</p>}
        {gohogoIntroLabel && (
          <p className="gongyo-intro-gohogo">{gohogoIntroLabel}</p>
        )}
        {canResume && resumeTitle && (
          <div className="gongyo-resume">
            <button type="button" onClick={handleResume}>
              続きから ─ {resumeTitle}
            </button>
            <p className="gongyo-resume-note">画面をタップすると、はじめから読みます</p>
          </div>
        )}
      </div>
    );
  }

  // 向き切り替え直後は、新しいpagesが確定した後の再描画1回だけ、まだ古い向きの
  // nav.pageIndexが残っている(navを打ち直すuseEffectはこの描画の後にしか走らない)。
  // ページ数が向きによって大きく変わるunit(阿弥陀如来根本陀羅尼・一枚起請文等)では
  // 添字が新しいpagesの範囲外になり得るため、その1回の描画だけ安全にクランプする。
  const page = pages[Math.min(nav.pageIndex, pages.length - 1)];
  const isFinished = nav.pageIndex === pages.length - 1 && (nav.counterRemaining ?? 0) === 0;
  // 横書きは字数から決めた段階クラスで、縦書きは列数と必要字数をCSSへ渡して
  // min()に実寸から決めさせる(端末幅ごとの閾値調整が要らなくなる)
  const isVertical = orientation === "vertical";
  const linesClassName = isVertical
    ? "gongyo-lines"
    : `gongyo-lines gongyo-lines-size-${sizeTierFor(page, rubySize === "large")}`;
  const linesStyle = isVertical
    ? ({
        "--gongyo-columns": page.verticalColumns ?? verticalColumnCount(page.lines),
        "--gongyo-max-chars": Math.ceil(
          page.verticalMaxChars ?? verticalMaxLineLength(page.lines, rubyRatio),
        ),
      } as React.CSSProperties)
    : undefined;
  // カウンター(十念等の残り回数)が出る回は本文の領域がそのぶん狭くなる。
  // 縦書きの字送りは空き高さから決まるので、有無をCSSへ知らせる。
  const rootClassName = [
    "gongyo",
    `gongyo-${orientation}`,
    nav.counterRemaining !== null && "gongyo-has-counter",
    rubySize === "large" && "gongyo-ruby-large",
  ]
    .filter(Boolean)
    .join(" ");

  function handleTap() {
    // 最終ページまで読み終えた後のタップはこれ以上進めず行き止まりになるため、
    // 表紙へ戻す(表紙が無い使われ方のときは差定選択へ)
    if (isFinished) {
      // 読み終えた位置を「続きから」として勧めても意味がないので捨てる
      forgetProgress();
      if (onExit) onExit();
      else setView({ name: "picker" });
      return;
    }
    setNav((prev) => advance(prev, pages));
  }

  function handleOpenOutline(event: React.MouseEvent) {
    event.stopPropagation();
    setShowOutline(true);
  }

  /** 式次第一覧から任意の偈文へ飛ぶ。その項目の先頭ページに着ける */
  function handleJump(itemIndex: number) {
    setNav(initState(pages, firstPageIndexOfItem(pages, itemIndex)));
    setShowOutline(false);
  }

  function handleBack(event: React.MouseEvent) {
    event.stopPropagation();
    setNav((prev) => goBack(prev, pages));
  }

  // エコー行(前ページ最終行の薄い表示)は経本の続きの目印として右端寄りに留め、
  // 実際に読む本文だけを.gongyo-line-groupでまとめて中央揃えの対象にする(縦書き)。
  function renderLine(line: GongyoPageLine, absoluteIndex: number) {
    const ruby = absoluteIndex === 0 ? resolveDisplayRuby(page, nav.counterRemaining) : line.ruby;
    const className = ["gongyo-line", line.dimmed && "gongyo-line-dimmed", ruby && "gongyo-line-has-ruby"]
      .filter(Boolean)
      .join(" ");
    // 陀羅尼等、結合句を全角スペースで区切ったテキストは、区切り位置でのみ
    // 改行させたい(#3)。一方、一枚起請文等の地の文には区切りの全角スペースが
    // 無く、これをスペース基準の改行と同じ扱いにすると長文全体が改行不能な
    // 1単語とみなされ、はみ出た際に句読点が行頭に取り残される禁則違反が
    // 起きていた(2026-08、iPhone Airで発見)。全角スペースの有無で切り替える
    const textClassName = line.text.includes("　") ? "gongyo-text gongyo-text-grouped" : "gongyo-text";
    const rubyClassName = ruby?.includes("　") ? "gongyo-ruby gongyo-ruby-grouped" : "gongyo-ruby";
    return (
      <div key={absoluteIndex} className={className}>
        {ruby && <p className={rubyClassName}>{ruby}</p>}
        <p className={textClassName}>{line.text}</p>
      </div>
    );
  }

  const hasEcho = page.lines[0]?.dimmed === true;
  const echoLine = hasEcho ? page.lines[0] : undefined;
  const bodyLines = hasEcho ? page.lines.slice(1) : page.lines;

  const currentOrdinal =
    outline.find((item) => item.itemIndex === page.itemIndex)?.ordinal ?? 1;
  // 全体の進み具合。数字を増やさずに残りの見当がつくようにするための細い帯
  const progressRatio = pages.length > 0 ? (nav.pageIndex + 1) / pages.length : 0;

  return (
    <div className={rootClassName} onClick={handleTap}>
      <div
        className="gongyo-progress"
        style={{ "--gongyo-progress": progressRatio } as React.CSSProperties}
        aria-hidden="true"
      >
        <div className="gongyo-progress-fill" />
      </div>
      <div className="gongyo-header">
        {nav.pageIndex > 0 && (
          <button type="button" className="gongyo-back" onClick={handleBack}>
            ← 前へ
          </button>
        )}
        {/* 読誦中のヘッダーは「前へ」と現在地だけ。縦横の切り替え・差定選択・
            終了は、現在地を押して開く式次第の下にある(GongyoOutline.tsx)。
            現在地のボタンが常にあるのでヘッダーの高さは変わらない
            (--gongyo-chrome の見積りを動かさないこと)。 */}
        {/* 通しのページ番号ではなく式次第の何番目かを示す。ここを押すと一覧が開く
            (ヘッダーにボタンを増やさず、「いまどこ?」と目をやる場所をそのまま入口にする) */}
        <button
          type="button"
          className="gongyo-position"
          onClick={handleOpenOutline}
          aria-label="式次第を開く"
        >
          <ListIcon className="gongyo-position-icon" />
          {currentOrdinal} / {outline.length}
        </button>
      </div>
      <div className="gongyo-labels">
        <span className="gongyo-preset-name">{preset.name}</span>
        <span className="gongyo-unit-title">{page.unitTitle}</span>
      </div>
      <div className="gongyo-body">
        {/* key=pageIndexで各ページを別要素として強制的に作り直す。paginated unit(誦経等)は
            ページごとの行数が同じことが多く、renderLineのkey(0,1,2...)だけでは
            Reactが既存のDOMノードを使い回してテキストだけ差し替える形になる。
            iPhone Safariはこの「同一要素内でのテキスト差し替え」を、縦書き
            (writing-mode: vertical-rl)+ネストしたflexという構成では正しく再描画
            しないことがあり、ページ送り後も画面下部に前のページの残像が残る
            不具合が報告された。要素ごと作り直せばSafariが必ず新規に描画するため
            この種の再描画漏れを避けられる。 */}
        <div key={nav.pageIndex} className={linesClassName} style={linesStyle}>
          {hasEcho ? (
            <>
              {renderLine(echoLine!, 0)}
              <div className="gongyo-line-group">
                {bodyLines.map((line, i) => renderLine(line, i + 1))}
              </div>
            </>
          ) : (
            bodyLines.map((line, i) => renderLine(line, i))
          )}
        </div>
        {nav.counterRemaining !== null && (
          <p className="gongyo-counter">{nav.counterRemaining}</p>
        )}
        {isFinished && <p className="gongyo-finished">おつとめ、終わりです</p>}
      </div>
      {showOutline && (
        <GongyoOutline
          presetName={preset.name}
          outline={outline}
          currentItemIndex={page.itemIndex}
          onJump={handleJump}
          orientationLabel={orientation === "vertical" ? "横書き" : "縦書き"}
          onToggleOrientation={handleToggleOrientation}
          onOpenPicker={() => {
            setShowOutline(false);
            setView({ name: "picker" });
          }}
          onExit={() => {
            setShowOutline(false);
            if (onExit) onExit();
            else setView({ name: "picker" });
          }}
          onClose={() => setShowOutline(false)}
        />
      )}
    </div>
  );
}

/** 保存してあった中断位置から、読誦の位置を組み立てる */
function navFromProgress(pages: GongyoPage[], progress: GongyoProgress): GongyoNavState {
  const index = resolveProgressPageIndex(pages, progress.itemIndex, progress.pageOffset);
  const base = initState(pages, index);
  return {
    ...base,
    // カウントダウンの途中で中断していたなら、その残り回数から続ける
    // (設定を簡易表示に変えた等でカウンターが無くなっている場合はbaseに従う)
    counterRemaining:
      base.counterRemaining !== null && progress.counterRemaining !== null
        ? Math.min(progress.counterRemaining, base.counterRemaining)
        : base.counterRemaining,
  };
}

/**
 * iPhone・iPad のブラウザで受け取ったときの案内。
 *
 * iOS ではホーム画面に追加したアプリとブラウザで保存場所が分かれているため、
 * ここで追加した差定はホーム画面のアプリには引き継がれない。アプリの
 * 「差定を選ぶ」→「リンク・JSONから読み込む」に貼り付け直してもらう。
 */
function IosInstallNote({ preset }: { preset: GongyoPreset }) {
  const [copied, setCopied] = useState(false);
  const url = buildShareUrl(preset);

  function copy() {
    navigator.clipboard
      .writeText(url)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {
        // 権限が無い等。リンクは下に表示してあるので長押しでコピーできる
      });
  }

  return (
    <div className="preset-ios-note">
      <p>
        {"ホーム画面に追加したアプリで使う場合は、この差定をアプリの側でもう一度"
          + "読み込んでください(iPhoneでは、ブラウザとホーム画面のアプリで保存場所が別のため)。"}
      </p>
      <ol>
        <li>下の「リンクをコピー」を押す</li>
        <li>ホーム画面のアプリを開き、勤行の「差定を選ぶ」へ</li>
        <li>「リンク・JSONから読み込む」に貼り付けて「読み込む」</li>
      </ol>
      <button type="button" onClick={copy}>
        {copied ? "コピーしました" : "リンクをコピー"}
      </button>
      <p className="share-url">{url}</p>
    </div>
  );
}
