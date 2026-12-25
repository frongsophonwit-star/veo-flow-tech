"use client";

import * as React from "react";
import type { Language } from "@/types/studio";
import { db, getOrInitSettings } from "@/lib/db/database";
import { translations, type TranslationDictionary } from "./translations";

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: TranslationDictionary;
}

const LanguageContext = React.createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = React.useState<Language>("th");

  React.useEffect(() => {
    let mounted = true;
    getOrInitSettings()
      .then((settings) => {
        if (mounted && (settings.language === "th" || settings.language === "en")) {
          setLanguageState(settings.language);
        }
      })
      .catch(() => {
        // Fallback to default language if IndexedDB is unavailable
      });
    return () => {
      mounted = false;
    };
  }, []);

  const setLanguage = React.useCallback((nextLang: Language) => {
    setLanguageState(nextLang);
    db.app_settings
      .update("default", { language: nextLang, updatedAt: Date.now() })
      .catch(() => {
        // Non-blocking persistence error
      });
  }, []);

  const value = React.useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      t: translations[language],
    }),
    [language, setLanguage]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = React.useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return ctx;
}
