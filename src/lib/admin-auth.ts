import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { database } from "#aeslux-database";

const registrationCode = process.env.AESLUX_ADMIN_INVITE?.trim();
export const demoAdmin = import.meta.env.DEV && !process.env.AESLUX_ADMIN_PASSWORD && !registrationCode;
export const minAdminPasswordLength = 12;
export const maxAdminPasswordLength = 240;
export const adminUsernamePattern = "[A-Za-z0-9._\\-]{3,40}";
const usernamePattern = new RegExp(`^${adminUsernamePattern}$`);
const digest = (value: string) => createHash("sha256").update(value).digest();
const emailPattern = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/u;
const profileColumns = "invite_hash AS accountId, username, email";

type AdminProfile = { accountId: string; username: string; email: string | null };
type AdminIdentity = { accountId?: string; username: string };
type AdminAccount = AdminProfile & { password_hash: string };

function passwordKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32_768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function canRegisterAdmin() {
  if (!registrationCode) return false;
  const inviteHash = digest(registrationCode).toString("hex");
  const db = await database();
  return !(await db.get("SELECT 1 FROM admin_accounts WHERE invite_hash = ?", [inviteHash]));
}

function validateProfile(username: string, email: string) {
  if (!usernamePattern.test(username)) return "Username harus 3–40 karakter. Gunakan huruf, angka, titik, garis bawah, atau tanda hubung.";
  if (email.length > 254 || !emailPattern.test(email)) return "Masukkan alamat email yang valid.";
}

function reservedUsername(username: string) {
  const expectedUser = process.env.AESLUX_ADMIN_USER || "admin";
  return Boolean(process.env.AESLUX_ADMIN_PASSWORD || demoAdmin) && username.toLowerCase() === expectedUser.toLowerCase();
}

async function matchesPassword(password: string, passwordHash: string) {
  if (!password || password.length > maxAdminPasswordLength) return false;
  const [salt, hash] = passwordHash.split(":");
  const expected = Buffer.from(hash ?? "", "hex");
  return expected.length === 64 && timingSafeEqual(await passwordKey(password, Buffer.from(salt, "hex")), expected);
}

function sessionAccountId(admin: unknown) {
  if (admin && typeof admin === "object" && "accountId" in admin && typeof admin.accountId === "string") return admin.accountId;
}

export async function getAdminProfile(admin: unknown) {
  const accountId = sessionAccountId(admin);
  if (!accountId) return;
  const db = await database();
  return await db.get<AdminProfile>(`SELECT ${profileColumns} FROM admin_accounts WHERE invite_hash = ?`, [accountId]);
}

export async function registerAdmin(username: string, email: string, password: string, invite: string) {
  const profileError = validateProfile(username, email);
  if (profileError) return profileError;
  if (password.trim().length < minAdminPasswordLength || password.length > maxAdminPasswordLength) {
    return `Gunakan kata sandi sepanjang ${minAdminPasswordLength}–${maxAdminPasswordLength} karakter.`;
  }
  if (!registrationCode || invite.length > 240 || !timingSafeEqual(digest(invite), digest(registrationCode))) {
    return "Kode undangan tidak sesuai. Periksa kodenya lalu coba lagi.";
  }
  if (!(await storeAdmin(username, email, password, digest(registrationCode).toString("hex")))) {
    return "Username, email, atau kode undangan sudah digunakan.";
  }
}

async function storeAdmin(username: string, email: string, password: string, accountId: string) {
  if (reservedUsername(username)) return false;
  const salt = randomBytes(16);
  const key = await passwordKey(password, salt);
  const db = await database();
  const result = await db.exec(
    "INSERT IGNORE INTO admin_accounts (username, email, password_hash, invite_hash) VALUES (?, ?, ?, ?)",
    [username, email.toLowerCase(), `${salt.toString("hex")}:${key.toString("hex")}`, accountId],
  );
  return Boolean(result.changes);
}

export function canAddAdmin(admin: unknown): admin is AdminIdentity {
  return Boolean(admin && typeof admin === "object" && "username" in admin && typeof admin.username === "string");
}

export async function addAdmin(admin: AdminIdentity, form: FormData) {
  const username = String(form.get("username") ?? "").trim();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("newPassword") ?? "");
  const profileError = validateProfile(username, email);
  if (profileError) return profileError;
  if (password.trim().length < minAdminPasswordLength || password.length > maxAdminPasswordLength) {
    return `Gunakan kata sandi sepanjang ${minAdminPasswordLength}–${maxAdminPasswordLength} karakter.`;
  }
  if (password !== String(form.get("confirmation") ?? "")) return "Ulangi kata sandi admin baru yang sama.";

  const currentUsername = (await getAdminProfile(admin))?.username ?? admin.username;
  const current = await verifyAdmin(currentUsername, String(form.get("currentPassword") ?? ""));
  if (!current || current.accountId !== admin.accountId) return "Kata sandi akun yang sedang digunakan tidak sesuai.";
  if (!(await storeAdmin(username, email, password, randomBytes(32).toString("hex")))) {
    return "Username atau email sudah digunakan. Pilih yang lain dan coba lagi.";
  }
}

export async function linkGoogleAdmin(subject: string, email: string, googleOwnsEmail: boolean) {
  const db = await database();
  const existing = await db.get<AdminIdentity>(
    "SELECT username, invite_hash AS accountId FROM admin_accounts WHERE google_sub = ?",
    [subject],
  );
  if (existing) return existing;
  if (!googleOwnsEmail) return;
  await db.exec(
    `UPDATE IGNORE admin_accounts SET google_sub = ?
     WHERE email = ? AND (google_sub IS NULL OR google_sub = ?)`,
    [subject, email.toLowerCase(), subject],
  );
  return await db.get<AdminIdentity>(
    "SELECT username, invite_hash AS accountId FROM admin_accounts WHERE google_sub = ?",
    [subject],
  );
}

export async function verifyAdmin(username: string, password: string): Promise<AdminIdentity | undefined> {
  if (username.length > 120 || !password || password.length > maxAdminPasswordLength) return;
  const db = await database();
  const account = await db.get<AdminAccount>(
    `SELECT ${profileColumns}, password_hash FROM admin_accounts WHERE username = ?`,
    [username],
  );
  if (account) {
    if (await matchesPassword(password, account.password_hash)) return { username: account.username, accountId: account.accountId };
    return;
  }

  const expectedUser = process.env.AESLUX_ADMIN_USER || "admin";
  const expectedPassword = process.env.AESLUX_ADMIN_PASSWORD || (demoAdmin ? "admin" : "");
  if (expectedPassword && timingSafeEqual(digest(password), digest(expectedPassword)) && username === expectedUser) return { username: expectedUser };
}

export async function changeAdminPassword(admin: unknown, current: string, password: string, confirmation: string) {
  const accountId = sessionAccountId(admin);
  if (!accountId) return "Masuk kembali dengan akun terdaftar untuk mengganti kata sandi.";
  if (password.trim().length < minAdminPasswordLength || password.length > maxAdminPasswordLength) {
    return `Gunakan kata sandi sepanjang ${minAdminPasswordLength}–${maxAdminPasswordLength} karakter.`;
  }
  if (password !== confirmation) return "Ulangi kata sandi baru yang sama.";
  if (password === current) return "Gunakan kata sandi yang berbeda dari kata sandi saat ini.";

  const db = await database();
  const account = await db.get<{ password_hash: string }>(
    "SELECT password_hash FROM admin_accounts WHERE invite_hash = ?",
    [accountId],
  );
  if (typeof account?.password_hash !== "string" || !(await matchesPassword(current, account.password_hash))) {
    return "Kata sandi saat ini tidak sesuai.";
  }

  const salt = randomBytes(16);
  const key = await passwordKey(password, salt);
  const result = await db.exec(
    "UPDATE admin_accounts SET password_hash = ? WHERE invite_hash = ? AND password_hash = ?",
    [`${salt.toString("hex")}:${key.toString("hex")}`, accountId, account.password_hash],
  );
  if (!result.changes) return "Akun baru saja diperbarui. Masuk kembali dan coba lagi.";
}

export async function updateAdminProfile(admin: unknown, currentUsername: string, username: string, email: string, password: string) {
  const db = await database();
  const accountId = sessionAccountId(admin);
  let account: AdminAccount | undefined;
  if (accountId) {
    account = await db.get<AdminAccount>(
      `SELECT ${profileColumns}, password_hash FROM admin_accounts WHERE invite_hash = ?`,
      [accountId],
    );
  } else if (admin === true && usernamePattern.test(currentUsername)) {
    account = await db.get<AdminAccount>(
      `SELECT ${profileColumns}, password_hash FROM admin_accounts WHERE username = ?`,
      [currentUsername],
    );
  }
  if (!account || !(await matchesPassword(password, account.password_hash))) {
    return { error: "Username atau kata sandi saat ini tidak sesuai." };
  }

  const newUsername = username || account.username;
  const validationError = validateProfile(newUsername, email);
  if (validationError) return { error: validationError };
  if (reservedUsername(newUsername)) return { error: "Username itu sudah digunakan." };

  const normalizedEmail = email.toLowerCase();
  const result = await db.exec(
    `UPDATE IGNORE admin_accounts
     SET username = ?, email = ?, google_sub = CASE WHEN email <=> ? THEN google_sub ELSE NULL END
     WHERE invite_hash = ? AND password_hash = ?`,
    [newUsername, normalizedEmail, normalizedEmail, account.accountId, account.password_hash],
  );
  if (!result.changes) return { error: "Username atau email sudah digunakan. Pilih yang lain dan coba lagi." };
  const saved = await db.get<AdminIdentity>(
    "SELECT username, invite_hash AS accountId FROM admin_accounts WHERE invite_hash = ?",
    [account.accountId],
  );
  if (!saved) return { error: "Username atau email sudah digunakan. Pilih yang lain dan coba lagi." };
  return { admin: saved };
}
