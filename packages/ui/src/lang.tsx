import { createContext, useContext } from 'react';
import type { Lang } from '@ckasa/core';

export interface LangCtx {
  lang: Lang;
  setLang(l: Lang): void;
}
export const LangContext = createContext<LangCtx>({ lang: 'zh', setLang: () => {} });

/** Both languages sit side by side where they are used, so neither can go stale unseen. */
export function useLang() {
  const { lang, setLang } = useContext(LangContext);
  return {
    lang,
    setLang,
    t: (zh: string, en: string) => (lang === 'zh' ? zh : en),
    /** For names that come from the database */
    pick: (o: { nameZh: string; nameEn: string }) => (lang === 'zh' ? o.nameZh : o.nameEn),
  };
}
