const AESLUX_SITE = "https://aeslux.aesluxindo.workers.dev";
const ACCOUNT_SUBJECT = {
  registered: "Akun Aesluxindo berhasil dibuat",
  password: "Kata sandi Aesluxindo berhasil diubah",
  profile: "Profil akun Aesluxindo berhasil diubah",
  previous_email: "Alamat email akun Aesluxindo telah diubah",
};

function setupAccountMail() {
  const properties = PropertiesService.getScriptProperties();
  if (!properties.getProperty("AESLUX_STOCK_MAIL_KEY")) {
    properties.setProperty("AESLUX_STOCK_MAIL_KEY", Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, ""));
  }
  MailApp.getRemainingDailyQuota();
}

function doPost(event) {
  if (!event.postData || event.postData.length > 8192) return respond(false);
  try {
    const { payload, signature } = JSON.parse(event.postData.contents);
    const properties = PropertiesService.getScriptProperties();
    const key = properties.getProperty("AESLUX_STOCK_MAIL_KEY");
    if (!key || typeof payload !== "string" || typeof signature !== "string") return respond(false);
    const hmac = Utilities.computeHmacSha256Signature(payload, key, Utilities.Charset.UTF_8);
    const expected = Utilities.base64EncodeWebSafe(hmac).replace(/=+$/, "");
    if (signature.length !== expected.length) return respond(false);
    let different = 0;
    for (let i = 0; i < expected.length; i++) different |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
    if (different) return respond(false);

    const mail = JSON.parse(payload);
    const now = Date.now();
    if (!Number.isFinite(mail.sentAt) || Math.abs(now - mail.sentAt) > 300000) return respond(false);
    if (mail.ping === true) return respond(MailApp.getRemainingDailyQuota() > 0);
    if (!Object.prototype.hasOwnProperty.call(ACCOUNT_SUBJECT, mail.kind) || !/^[a-f0-9]{32}$/.test(mail.id)
      || typeof mail.to !== "string" || mail.to.length > 254 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(mail.to)
      || typeof mail.username !== "string" || !/^[A-Za-z0-9._-]{3,40}$/.test(mail.username)) return respond(false);

    const lock = LockService.getScriptLock();
    lock.waitLock(5000);
    try {
      const marker = "aeslux_account_" + mail.id;
      if (properties.getProperty(marker)) return respond(true);
      if (MailApp.getRemainingDailyQuota() < 1) return respond(false);
      const subject = ACCOUNT_SUBJECT[mail.kind];
      MailApp.sendEmail({
        to: mail.to,
        subject,
        body: "Halo " + mail.username + ",\n\n" + subject + ".\n\n"
          + (mail.kind === "registered" ? "Kamu dapat masuk di " : "Jika kamu tidak melakukan perubahan ini, hubungi pengelola Aesluxindo.\n\n")
          + AESLUX_SITE + "/login",
        name: "Aesluxindo",
      });
      properties.setProperty(marker, String(now));
      if (now - Number(properties.getProperty("aeslux_account_pruned")) > 86400000) {
        for (const [name, time] of Object.entries(properties.getProperties())) {
          if (/^aeslux_account_[a-f0-9]{32}$/.test(name) && now - Number(time) > 604800000) properties.deleteProperty(name);
        }
        properties.setProperty("aeslux_account_pruned", String(now));
      }
      return respond(true);
    } finally {
      lock.releaseLock();
    }
  } catch {
    return respond(false);
  }
}

function respond(ok) {
  return ContentService.createTextOutput(JSON.stringify({ ok })).setMimeType(ContentService.MimeType.JSON);
}
