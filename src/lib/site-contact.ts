import { getLegacyContact, getSetting, inDemoDatabase, setSetting } from "#aeslux-database";

import { marketplaces } from "./sales-channels";

export { marketplaces };

export const whatsappAdmins = [
  { id: "1", key: "whatsapp", label: "WhatsApp Admin 1" },
  { id: "2", key: "whatsapp2", label: "WhatsApp Admin 2" },
] as const;

const defaults = {
  whatsapp: "6281219202608",
  whatsapp2: "6285313617849",
  address: "MGK Kemayoran, Jakarta Pusat",
  mapsUrl: "",
  tokopediaUrl: "",
  shopeeUrl: "",
};

export async function getContact(): Promise<typeof defaults> {
  const raw = getSetting("contact") ?? (inDemoDatabase() ? undefined : await getLegacyContact());
  const saved: Partial<typeof defaults> = raw ? JSON.parse(raw) : {};
  return {
    whatsapp: saved.whatsapp ?? defaults.whatsapp,
    whatsapp2: saved.whatsapp2 ?? defaults.whatsapp2,
    address: saved.address ?? defaults.address,
    mapsUrl: saved.mapsUrl ?? defaults.mapsUrl,
    tokopediaUrl: saved.tokopediaUrl ?? defaults.tokopediaUrl,
    shopeeUrl: saved.shopeeUrl ?? defaults.shopeeUrl,
  };
}

function phone(value: FormDataEntryValue | null) {
  return String(value ?? "").trim().replace(/[\s()+-]/g, "").replace(/^0/, "62");
}

export async function saveContact(form: FormData) {
  const whatsapp = phone(form.get("whatsapp"));
  const address = String(form.get("address") ?? "").trim();
  const mapsUrl = String(form.get("mapsUrl") ?? "").trim();
  const contact = await getContact();
  const whatsapp2 = form.has("whatsapp2") ? phone(form.get("whatsapp2")) : contact.whatsapp2;

  if (!/^[1-9]\d{7,14}$/.test(whatsapp)) return "Masukkan nomor WhatsApp dengan kode negara, misalnya +62 812 3456 7890.";
  if (whatsapp2 && !/^[1-9]\d{7,14}$/.test(whatsapp2)) return "Masukkan nomor WhatsApp Admin 2 yang valid.";
  if (!address || address.length > 220) return "Masukkan alamat lokasi hingga 220 karakter.";
  if (mapsUrl) {
    try {
      const { protocol, hostname, pathname, username, password, port } = new URL(mapsUrl);
      const isMaps = ((hostname === "www.google.com" || hostname === "google.com") && /^\/maps(?:\/|$)/.test(pathname))
        || hostname === "maps.google.com" || hostname === "maps.app.goo.gl"
        || (hostname === "goo.gl" && pathname.startsWith("/maps/"));
      if (protocol !== "https:" || !isMaps || username || password || port || mapsUrl.length > 800) {
        return "Masukkan tautan HTTPS yang dibagikan dari Google Maps.";
      }
    } catch {
      return "Masukkan tautan HTTPS yang dibagikan dari Google Maps.";
    }
  }

  for (const { key, label, domains } of marketplaces) {
    if (!form.has(key)) continue;
    const value = String(form.get(key) ?? "").trim();
    if (value) {
      try {
        const { protocol, hostname, pathname, username, password, port } = new URL(value);
        if (value.length > 1000 || protocol !== "https:" || pathname === "/" || username || password || port ||
          !domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`))) throw new Error();
      } catch {
        return `Masukkan tautan HTTPS toko ${label} yang valid.`;
      }
    }
    contact[key] = value;
  }

  setSetting("contact", JSON.stringify({ ...contact, whatsapp, whatsapp2, address, mapsUrl }));
}

export function whatsappHref(number: string, message = "Halo Aesluxindo, saya ingin bertanya tentang suku cadang.") {
  return "https://wa.me/" + number + "?text=" + encodeURIComponent(message);
}

export function mapsHref(contact: Awaited<ReturnType<typeof getContact>>) {
  return contact.mapsUrl || "https://www.google.com/maps/dir/?api=1&destination=" + encodeURIComponent(contact.address);
}
