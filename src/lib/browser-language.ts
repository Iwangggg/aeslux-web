import { translateMessages, type Messages } from "./languages";

export function browserAdminTranslator() {
  const bundled = document.getElementById("aeslux-interface-messages")?.textContent;
  return translateMessages(bundled ? JSON.parse(bundled) as Messages : {});
}
