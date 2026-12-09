/**
 * このアプリを使う人。表紙(「今日」の画面)の並びを変えるためだけに使う。
 * どちらを選んでも機能は隠さない(僧侶向けの差定も檀信徒から見える)。
 *
 * lay … 檀信徒・一般の方。おつとめを先頭に置く。
 * priest … 僧侶。辞書と差定の棚を先頭に置く。
 */
export type Audience = "lay" | "priest";

const STORAGE_KEY = "gotou:audience";

/** まだ選んでいない人に見せる表紙。お寺から配られて開く檀信徒を基準にする */
export const DEFAULT_AUDIENCE: Audience = "lay";

export const AUDIENCE_LABELS: Record<Audience, string> = {
  lay: "檀信徒・一般の方",
  priest: "僧侶",
};

function isAudience(value: unknown): value is Audience {
  return value === "lay" || value === "priest";
}

/** まだ選んでいなければ null(初回の問いを出すかどうかの判断に使う) */
export function loadAudience(): Audience | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return isAudience(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveAudience(audience: Audience): void {
  try {
    localStorage.setItem(STORAGE_KEY, audience);
  } catch {
    // プライベートブラウズ等で書き込めない場合は諦める(次回もう一度尋ねるだけ)
  }
}
