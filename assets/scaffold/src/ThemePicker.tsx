import type { Strings } from "./i18n";
import type { ThemeMode } from "./theme";

const MODES: ThemeMode[] = ["light", "dark", "system"];

export function ThemePicker({ mode, onChange, t }: { mode: ThemeMode; onChange: (m: ThemeMode) => void; t: Strings }) {
  return (
    <div className="themePick" role="radiogroup" aria-label={t.theme.label}>
      {MODES.map((m) => (
        <button
          type="button"
          key={m}
          role="radio"
          aria-checked={mode === m}
          onClick={() => onChange(m)}
        >
          {t.theme[m]}
        </button>
      ))}
    </div>
  );
}
