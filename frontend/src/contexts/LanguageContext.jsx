import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { TRANSLATIONS } from '../i18n/translations';
import {
  getProductDisplayName,
  getCategoryDisplayName,
  getBrandDisplayName,
  getUnitDisplayCode,
} from '../i18n/catalogTa';

const LANG_STORAGE_KEY = 'smartmart_lang';

const LanguageContext = createContext(null);

function resolveKey(obj, path) {
  if (!obj || !path) return undefined;
  return path.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'ta' ? 'ta' : 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage quota errors
    }
  }, [lang]);

  const setLang = useCallback((next) => {
    setLangState(next === 'ta' ? 'ta' : 'en');
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((cur) => (cur === 'ta' ? 'en' : 'ta'));
  }, []);

  const t = useCallback(
    (key, vars = null) => {
      let str = resolveKey(TRANSLATIONS[lang], key);
      if (str === undefined) {
        str = resolveKey(TRANSLATIONS.en, key);
      }
      if (typeof str !== 'string') return key;
      if (vars && typeof vars === 'object') {
        Object.entries(vars).forEach(([k, v]) => {
          str = str.replaceAll(`{${k}}`, String(v));
        });
      }
      return str;
    },
    [lang]
  );

  const productName = useCallback((p) => getProductDisplayName(p, lang), [lang]);
  const categoryName = useCallback((c) => getCategoryDisplayName(c, lang), [lang]);
  const brandName = useCallback((b) => getBrandDisplayName(b, lang), [lang]);
  const unitCode = useCallback((u) => getUnitDisplayCode(u, lang), [lang]);

  return (
    <LanguageContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        isTamil: lang === 'ta',
        t,
        productName,
        categoryName,
        brandName,
        unitCode,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}
