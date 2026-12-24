import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { languageDirection, resolveLanguage, translate, type LanguageCode, type LanguagePreference, type TranslationVars } from './translations';

interface I18nValue {
  language: LanguageCode;
  direction: 'ltr' | 'rtl';
  t: (source: string, vars?: TranslationVars) => string;
}

const I18nContext = createContext<I18nValue>({
  language: 'en',
  direction: 'ltr',
  t: (source) => source,
});

export function I18nProvider({ preference, children }: { preference: LanguagePreference; children: ReactNode }) {
  const value = useMemo<I18nValue>(() => {
    const language = resolveLanguage(preference);
    return {
      language,
      direction: languageDirection(language),
      t: (source, vars) => translate(language, source, vars),
    };
  }, [preference]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useTranslation() {
  return useContext(I18nContext);
}
