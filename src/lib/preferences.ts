export type ThemeMode = 'light' | 'dark' | 'system';

export interface AppPreferences {
  themeMode: ThemeMode;
  highContrast: boolean;
  reducedMotion: boolean;
  legibleFont: boolean;
  interfaceScale: number;
}

const PREFERENCES_KEY = 'screenwriter-preferences-v1';
const LEGACY_THEME_KEY = 'screenwriter-theme-v2';

export const defaultPreferences: AppPreferences = {
  themeMode: 'light',
  highContrast: false,
  reducedMotion: false,
  legibleFont: false,
  interfaceScale: 100,
};

function validTheme(value: unknown): ThemeMode {
  return value === 'dark' || value === 'system' ? value : 'light';
}

function validScale(value: unknown): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return defaultPreferences.interfaceScale;
  return Math.min(120, Math.max(90, Math.round(numeric)));
}

export function loadPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREFERENCES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppPreferences>;
      return {
        themeMode: validTheme(parsed.themeMode),
        highContrast: parsed.highContrast === true,
        reducedMotion: parsed.reducedMotion === true,
        legibleFont: parsed.legibleFont === true,
        interfaceScale: validScale(parsed.interfaceScale),
      };
    }
    const legacyTheme = localStorage.getItem(LEGACY_THEME_KEY) as ThemeMode | null;
    return {
      ...defaultPreferences,
      themeMode: validTheme(legacyTheme),
    };
  } catch {
    return defaultPreferences;
  }
}

export function savePreferences(preferences: AppPreferences) {
  localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
}
