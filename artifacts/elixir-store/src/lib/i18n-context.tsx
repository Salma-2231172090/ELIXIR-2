import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  directionForLanguage,
  normalizeLanguage,
  readStoredLanguage,
  translateText,
  writeStoredLanguage,
  type Language,
} from "./i18n";

type LanguageContextValue = {
  language: Language;
  direction: "rtl" | "ltr";
  setLanguage: (language: Language) => void;
  t: (value: string) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() =>
    typeof window === "undefined"
      ? "ar"
      : (() => {
          try {
            return readStoredLanguage(window.localStorage);
          } catch {
            return "ar";
          }
        })(),
  );

  const setLanguage = useCallback((nextLanguage: Language) => {
    const normalized = normalizeLanguage(nextLanguage);
    setLanguageState(normalized);
    if (typeof window !== "undefined") {
      try {
        writeStoredLanguage(window.localStorage, normalized);
      } catch {
        // Keep the selected language in memory if the storage accessor is unavailable.
      }
    }
  }, []);

  useLayoutEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = directionForLanguage(language);
  }, [language]);

  const t = useCallback((value: string) => translateText(value, language), [language]);
  const value = useMemo(
    () => ({
      language,
      direction: directionForLanguage(language),
      setLanguage,
      t,
    }),
    [language, setLanguage, t],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used inside LanguageProvider");
  return context;
}

export function useLanguageForFallback() {
  const context = useContext(LanguageContext);
  if (context) return context;
  const language: Language =
    typeof document !== "undefined" && document.documentElement.lang === "en" ? "en" : "ar";
  return {
    language,
    direction: directionForLanguage(language),
    setLanguage: () => {},
    t: (value: string) => translateText(value, language),
  };
}
