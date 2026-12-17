export const languages = {
  id: "Bahasa Indonesia", en: "English", ms: "Bahasa Melayu", "zh-CN": "简体中文",
  ja: "日本語", ko: "한국어", ar: "العربية", fr: "Français", es: "Español", de: "Deutsch",
  vi: "Tiếng Việt", th: "ไทย",
} as const;

export type AdminLanguage = keyof typeof languages;
export type Messages = Record<string, string>;

export function isAdminLanguage(value: unknown): value is AdminLanguage {
  return typeof value === "string" && Object.hasOwn(languages, value);
}

export function adminLanguage(value: unknown): AdminLanguage {
  return isAdminLanguage(value) ? value : "id";
}

export function languageDirection(language?: AdminLanguage) {
  return language && ["ar", "he", "fa", "ur"].includes(language) ? "rtl" : "ltr";
}

export function translateMessages(messages: Messages) {
  return (message: string, values?: Record<string, string | number>) => {
    const pattern = Object.hasOwn(messages, message) ? messages[message] : message;
    return values ? pattern.replace(/\{(\w+)\}/g, (match, key: string) => (
      Object.hasOwn(values, key) ? String(values[key]) : match
    )) : pattern;
  };
}
