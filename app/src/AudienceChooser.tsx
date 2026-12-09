import type { Audience } from "./lib/audience";
import { AUDIENCE_LABELS } from "./lib/audience";

interface AudienceChooserProps {
  onChoose: (audience: Audience) => void;
}

const DESCRIPTIONS: Record<Audience, string> = {
  lay: "おつとめを先頭に置きます。",
  priest: "辞書と差定を先頭に置きます。",
};

/** 初めて開いたときに一度だけ出す問い。表紙の並びを決めるだけで、機能は変わらない */
export default function AudienceChooser({ onChoose }: AudienceChooserProps) {
  return (
    <div className="audience-chooser">
      <h2 className="audience-chooser-title">どなたがお使いになりますか</h2>
      <div className="audience-chooser-options">
        {(Object.keys(AUDIENCE_LABELS) as Audience[]).map((audience) => (
          <button
            key={audience}
            type="button"
            className="audience-chooser-option"
            onClick={() => onChoose(audience)}
          >
            <span className="audience-chooser-label">{AUDIENCE_LABELS[audience]}</span>
            <span className="audience-chooser-description">{DESCRIPTIONS[audience]}</span>
          </button>
        ))}
      </div>
      <p className="audience-chooser-note">
        {"最初の画面の並びが変わるだけで、どちらを選んでもすべての機能を使えます。"
          + "あとから設定で変えられます。"}
      </p>
    </div>
  );
}
