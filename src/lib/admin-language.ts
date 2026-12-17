import english from "./admin-en.json";
import { type AdminLanguage, type Messages, translateMessages } from "./languages";

export { adminLanguage, type AdminLanguage } from "./languages";

const packs = import.meta.glob<Messages>("./languages/*.json", { eager: true, import: "default" });

function messages(language?: AdminLanguage): Messages {
  if (language === "en") return english;
  if (!language || language === "id") return {};
  return { ...english, ...packs[`./languages/${language}.json`] };
}

export function adminTranslator(language?: AdminLanguage) {
  return translateMessages(messages(language));
}

export function serializedMessages(language?: AdminLanguage) {
  return JSON.stringify(messages(language)).replace(/</g, "\\u003c");
}
