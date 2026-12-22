import type { adminTranslator } from "./admin-language";
import { catalogTransaction, getSetting, setSetting } from "#aeslux-database";
import { replaceHeroPhoto } from "./hero-photo";
import { maxPhotoBytes } from "./photo-limits";
import { imageMime } from "./products";

type FieldOption = { value: string; label: string };

function field<K extends string>(
  key: K,
  label: string,
  initial: string,
  note: string,
  type: "text" | "textarea" | "url" | "email" | "select" = "text",
  limit = type === "textarea" ? 600 : type === "url" ? 1200 : 95,
  required = type !== "url",
  options?: readonly FieldOption[],
) {
  return { key, label, initial, note, type, limit, required, options };
}

export const storePages = {
  beranda: {
    title: "Beranda", path: "/", description: "Bagian pembuka, foto, pintasan, barang pilihan, dan ringkasan toko.",
    groups: [
      { id: "pembuka", title: "Bagian pembuka", fields: [
        field("heading", "Judul utama", "Suku cadang tepat.", "Baris pertama judul di samping foto pembuka.", "text", 65),
        field("accent", "Baris kedua judul (opsional)", "Perjalanan lebih tenang.", "Baris kedua judul. Boleh dikosongkan.", "text", 65, false),
        field("description", "Pengantar beranda", "Temukan suku cadang motor dan mobil. Tanyakan kecocokan barang lewat WhatsApp.", "Tulis satu kalimat yang memperkenalkan toko.", "textarea", 380),
        field("catalogButton", "Tombol menuju katalog", "Lihat Katalog", "Tombol merah yang membuka daftar barang."),
        field("whatsappButton", "Tombol konsultasi WhatsApp", "Tanya via WhatsApp", "Tombol di sebelah katalog yang membuka pilihan admin WhatsApp."),
        field("imageUrl", "Tautan foto pembuka (opsional)", "", "Tautan HTTPS ini dipakai jika tidak ada foto unggahan. Kosongkan untuk memakai foto bawaan.", "url"),
        field("imageAlt", "Deskripsi foto untuk pembaca layar", "Mekanik menggunakan kunci ring pada mesin mobil", "Sebutkan isi foto dengan singkat.", "text", 180),
        field("browserTitle", "Judul tab browser", "Aesluxindo | Suku Cadang Motor dan Mobil", "Judul Beranda yang terlihat di tab dan hasil pencarian."),
      ] },
      { id: "pintasan", title: "Pintasan di bawah foto", fields: [
        field("shortcutCatalog", "Judul pintasan katalog", "Katalog Suku Cadang", "Kartu pertama yang mengarah ke Katalog."),
        field("shortcutCatalogText", "Keterangan pintasan katalog", "Cari lewat nama atau kode barang", "Contoh cara mencari barang."),
        field("shortcutWhatsApp", "Judul pintasan WhatsApp", "Konsultasi WhatsApp", "Kartu kedua yang mengarah ke WhatsApp."),
        field("shortcutWhatsAppText", "Keterangan pintasan WhatsApp", "Siapkan tipe kendaraan", "Sebutkan informasi yang perlu disiapkan pelanggan."),
        field("shortcutLocation", "Judul pintasan peta", "Lokasi Aesluxindo", "Kartu ketiga yang mengarah ke peta di Beranda. Alamatnya mengikuti pengaturan Kontak."),
      ] },
      { id: "produk", title: "Barang pilihan", fields: [
        field("featuredTitle", "Judul bagian barang pilihan", "Pilihan Suku Cadang", "Judul tepat di atas kartu-kartu barang.", "text", 90),
        field("featuredDescription", "Pengantar barang pilihan (opsional)", "", "Tampil di bawah judul bagian barang pilihan.", "textarea", 220, false),
        field("featuredButton", "Tombol di bagian barang pilihan", "Lihat Katalog", "Tombol di samping judul barang pilihan yang membuka Katalog."),
        field("featuredCardAction", "Tautan di kartu barang pilihan", "Lihat Detail", "Tulisan di samping harga pada setiap kartu barang pilihan."),
        field("featuredEmpty", "Pesan saat daftar barang kosong", "Belum ada barang di katalog.", "Tampil saat belum ada barang pilihan."),
      ] },
      { id: "ringkasan", title: "Ringkasan Tentang Kami", fields: [
        field("aboutLabel", "Label ringkasan", "Tentang Aesluxindo", "Tulisan kecil pada kartu ringkasan di Beranda."),
        field("aboutTitle", "Judul kartu ringkasan", "Distributor suku cadang otomotif.", "Judul besar di bawah label kecil.", "text", 90),
        field("aboutDescription", "Ringkasan toko di beranda", "Kami melayani pembelian satuan dan kebutuhan bengkel serta reseller.", "Paragraf pada ringkasan di Beranda. Halaman Tentang Kami punya pengaturan tersendiri.", "textarea", 550),
        field("aboutLink", "Tautan menuju Tentang Kami", "Kenali Aesluxindo", "Teks tautan di bawah paragraf ringkasan."),
      ] },
      { id: "peta", title: "Peta di Beranda", fields: [
        field("mapTitle", "Judul peta beranda", "Lokasi Aesluxindo", "Judul di samping peta Beranda. Alamat dan titik peta diatur bersama di pengaturan Kontak."),
        field("mapButton", "Tombol petunjuk arah di Beranda", "Petunjuk Arah", "Tombol di kartu peta yang membuka Google Maps."),
      ] },
    ],
  },
  katalog: {
    title: "Katalog", path: "/katalog", description: "Judul, pengantar, pencarian, filter, dan teks pemesanan.",
    groups: [
      { id: "pembuka", title: "Bagian pembuka", fields: [
        field("heading", "Judul halaman Katalog", "Daftar Suku Cadang", "Judul di atas kolom pencarian."),
        field("description", "Pengantar katalog", "Pilih barang untuk melihat harga, stok, dan pilihan pemesanan.", "Paragraf yang mendampingi judul halaman.", "textarea"),
        field("browserTitle", "Judul tab browser", "Katalog Komponen — Aesluxindo", "Judul Katalog yang terlihat di tab dan hasil pencarian."),
      ] },
      { id: "pencarian", title: "Pencarian dan filter", fields: [
        field("searchLabel", "Judul kolom pencarian", "Cari suku cadang", "Tulisan tepat di atas kotak pencarian."),
        field("searchPlaceholder", "Contoh kata pencarian", "Contoh: filter atau MRK-014", "Petunjuk yang terlihat selama kotak pencarian masih kosong."),
        field("filterLabel", "Judul dropdown kategori", "Kategori", "Tulisan tepat di atas dropdown filter kategori di Katalog.", "text", 40),
        field("filterAll", "Label pilihan semua kategori", "Semua", "Pilihan pertama pada dropdown filter untuk menampilkan semua barang.", "text", 30),
        field(
          "categorySort",
          "Urutan daftar kategori",
          "asc",
          "Atur urutan kategori dari database yang tampil di dropdown Katalog.",
          "select",
          32,
          true,
          [
            { value: "asc", label: "Abjad A–Z (ASC)" },
            { value: "desc", label: "Abjad Z–A (DESC)" },
            { value: "most_products", label: "Barang terbanyak dulu" },
            { value: "newest", label: "Kategori terbaru dulu" },
            { value: "oldest", label: "Kategori terlama dulu" },
          ],
        ),
        field(
          "hideEmptyCategories",
          "Kategori tanpa barang",
          "show",
          "Pilih apakah kategori dari database yang belum memiliki barang tetap tampil di dropdown Katalog.",
          "select",
          16,
          true,
          [
            { value: "show", label: "Tetap tampilkan semua kategori" },
            { value: "hide", label: "Sembunyikan kategori kosong" },
          ],
        ),
        field(
          "showCategoryCount",
          "Tampilkan jumlah barang di dropdown",
          "hide",
          "Menampilkan jumlah barang di samping nama kategori pada dropdown (mis. BILED (3)).",
          "select",
          16,
          true,
          [
            { value: "hide", label: "Jangan tampilkan jumlah" },
            { value: "show", label: "Tampilkan jumlah barang" },
          ],
        ),
        field("searchEmpty", "Pesan hasil kosong", "Tidak ditemukan komponen yang sesuai dengan pencarian Anda.", "Pesan yang tampil jika pencarian atau filter tidak menemukan barang.", "textarea"),
      ] },
      { id: "pemesanan", title: "Detail barang dan cara pesan", fields: [
        field("cardDetails", "Tombol kartu · stok habis", "Lihat Detail", "Tulisan di samping harga pada kartu katalog jika barang habis."),
        field("cardOrder", "Tombol kartu · stok tersedia", "Lihat Detail", "Tulisan di samping harga. Kartu membuka detail sebelum pelanggan memilih cara pesan."),
        field("orderButton", "Tombol pesan · detail barang", "Pilih cara pesan", "Tombol yang membuka lembar pemilihan cara pesan."),
        field("stockButton", "Tombol tanya stok · detail barang", "Tanya Stok", "Tombol detail barang ketika stok habis."),
        field("orderTitle", "Judul lembar cara pesan", "Pilih cara pesan", "Judul lembar setelah pelanggan menekan tombol pesan."),
        field("stockTitle", "Judul lembar tanya stok", "Tanyakan stok", "Judul lembar untuk pelanggan yang menanyakan barang habis."),
        field("buyerLabel", "Nama pembeli · lembar pesan", "Nama pembeli", "Tulisan di atas kolom nama untuk mencatat pesanan."),
        field("buyerPlaceholder", "Contoh nama pembeli", "Nama Anda", "Petunjuk di dalam kotak nama pembeli."),
        field("quantityLabel", "Jumlah unit · lembar pesan", "Jumlah pesanan", "Tulisan di atas kotak jumlah unit yang dipesan."),
      ] },
    ],
  },
  tentang: {
    title: "Tentang Kami", path: "/tentang", description: "Profil toko, tiga kartu layanan, dan ajakan di bagian bawah.",
    groups: [
      { id: "profil", title: "Profil toko", fields: [
        field("heading", "Judul halaman Tentang Kami", "Tentang Aesluxindo", "Judul besar di awal halaman Tentang Kami."),
        field("lead", "Ringkasan profil toko", "Aesluxindo menyediakan suku cadang motor dan mobil untuk pemilik kendaraan, bengkel, dan reseller.", "Paragraf pertama yang tampil tebal untuk memperkenalkan toko.", "textarea"),
        field("description", "Jenis barang yang dijual", "Katalog kami mencakup komponen pengereman, filter mesin, pengapian, dan pencahayaan.", "Paragraf kedua dengan bobot teks biasa untuk detail bisnis atau produk.", "textarea"),
        field("browserTitle", "Judul tab browser", "Tentang Kami — Aesluxindo", "Judul Tentang Kami yang terlihat di tab dan hasil pencarian."),
      ] },
      { id: "layanan", title: "Cara kami membantu Anda", fields: [
        field("servicesTitle", "Judul bagian layanan", "Cara kami membantu Anda", "Teks di atas tiga kartu layanan."),
        field("serviceOneTitle", "Kartu pertama • Judul", "Cek kecocokan", "Judul kartu layanan pertama."),
        field("serviceOneText", "Kartu pertama • Penjelasan", "Kami mencocokkan ukuran dudukan, jenis soket, dan tahun kendaraan sebelum Anda memilih komponen.", "Isi di bawah judul kartu layanan pertama.", "textarea"),
        field("serviceTwoTitle", "Kartu kedua • Judul", "Periksa kondisi barang", "Judul kartu layanan kedua."),
        field("serviceTwoText", "Kartu kedua • Penjelasan", "Kami memeriksa kondisi dan kelengkapan barang sebelum dikirim.", "Isi di bawah judul kartu layanan kedua.", "textarea"),
        field("serviceThreeTitle", "Kartu ketiga • Judul", "Bantu soal pemasangan", "Judul kartu layanan ketiga."),
        field("serviceThreeText", "Kartu ketiga • Penjelasan", "Tim kami siap menjawab pertanyaan pemasangan untuk Anda atau bengkel langganan.", "Isi di bawah judul kartu layanan ketiga.", "textarea"),
      ] },
      { id: "ajakan", title: "Ajakan di bawah halaman", fields: [
        field("ctaTitle", "Judul ajakan membuka Katalog atau Kontak", "Cari suku cadang untuk kendaraan Anda", "Judul bagian terakhir halaman, tepat di atas teks pendamping."),
        field("ctaText", "Catatan di bawah ajakan (opsional)", "", "Isi jika ada informasi tambahan tentang katalog atau bantuan toko.", "textarea", 600, false),
        field("ctaCatalog", "Tombol menuju Katalog", "Buka Katalog", "Tombol pertama di akhir halaman."),
        field("ctaContact", "Tombol menuju Kontak", "Hubungi Kami", "Tombol kedua di akhir halaman."),
      ] },
    ],
  },
  kontak: {
    title: "Kontak", path: "/kontak", description: "Pembuka, formulir WhatsApp, FAQ, peta, dan formulir ulasan.",
    groups: [
      { id: "pembuka", title: "Bagian pembuka", fields: [
        field("heading", "Judul halaman Kontak", "Kontak & Lokasi", "Judul sebelum pengantar dan formulir kontak."),
        field("description", "Pengantar halaman Kontak", "Tanyakan kecocokan suku cadang, ketersediaan stok, atau cara pemesanan kepada tim Aesluxindo.", "Paragraf di bawah judul halaman Kontak.", "textarea"),
        field("browserTitle", "Judul tab browser", "Kontak & Lokasi | Aesluxindo", "Judul Kontak yang terlihat di tab dan hasil pencarian."),
      ] },
      { id: "whatsapp", title: "Formulir WhatsApp", fields: [
        field("whatsappTitle", "Judul kartu formulir WhatsApp", "Siapkan pesan WhatsApp", "Judul kartu untuk menyiapkan pesan konsultasi."),
        field("senderName", "Label kolom nama pengirim", "Nama", "Tulisan di atas kolom nama dalam formulir konsultasi."),
        field("senderNameHint", "Contoh nama pengirim", "Nama Anda", "Tulisan di dalam kolom nama yang masih kosong."),
        field("senderVehicle", "Label kendaraan", "Merek, model, dan tahun kendaraan", "Tulisan di atas kolom informasi kendaraan."),
        field("senderVehicleHint", "Contoh data kendaraan", "Contoh: Honda Vario 160 (2023)", "Tulisan di dalam kolom kendaraan yang masih kosong."),
        field("senderMessage", "Label pertanyaan", "Suku cadang atau pertanyaan Anda", "Tulisan di atas kotak pesan konsultasi."),
        field("whatsappSubmit", "Tombol kirim ke WhatsApp", "Pilih admin WhatsApp", "Tombol yang menyiapkan draf pesan dan membuka pilihan admin."),
      ] },
      { id: "faq", title: "Pertanyaan umum (FAQ)", fields: [
        field("faqTitle", "Judul FAQ", "Pertanyaan Umum", "Judul kartu di atas daftar pertanyaan."),
        field("questionOne", "Pertanyaan 1", "Apakah Aesluxindo melayani pembelian satuan?", "Pertanyaan pertama yang bisa dibuka pelanggan.", "textarea"),
        field("answerOne", "Jawaban 1", "Kami melayani kebutuhan retail maupun grosir. Hubungi tim kami untuk mengecek ketersediaan dan opsi pengiriman.", "Jawaban untuk pertanyaan pertama.", "textarea"),
        field("questionTwo", "Pertanyaan 2", "Bagaimana cara mengecek kecocokan suku cadang?", "Pertanyaan kedua yang bisa dibuka pelanggan.", "textarea"),
        field("answerTwo", "Jawaban 2", "Kirimkan merek, model, tahun kendaraan, dan nomor komponen jika ada. Tim kami akan membantu mengecek kecocokannya.", "Jawaban untuk pertanyaan kedua.", "textarea"),
        field("questionThree", "Pertanyaan 3", "Ke mana saja Aesluxindo bisa mengirim?", "Pertanyaan ketiga yang bisa dibuka pelanggan.", "textarea"),
        field("answerThree", "Jawaban 3", "Kami melayani pengiriman ke seluruh Indonesia melalui mitra logistik. Estimasi mengikuti alamat tujuan dan jenis barang.", "Jawaban untuk pertanyaan ketiga.", "textarea"),
        field("questionFour", "Pertanyaan 4", "Apakah tersedia garansi produk?", "Pertanyaan keempat yang bisa dibuka pelanggan.", "textarea"),
        field("answerFour", "Jawaban 4", "Garansi mengikuti kebijakan masing-masing merek. Tim kami dapat menjelaskan ketentuannya sebelum pesanan dikonfirmasi.", "Jawaban untuk pertanyaan keempat.", "textarea"),
      ] },
      { id: "peta", title: "Peta dan alamat", fields: [
        field("mapTitle", "Judul kartu peta di Kontak", "Lokasi Aesluxindo", "Judul di samping peta pada halaman Kontak."),
        field("mapButton", "Tombol petunjuk arah di Kontak", "Petunjuk Arah", "Teks tombol yang membuka Google Maps."),
      ] },
      { id: "informasi-toko", title: "Informasi toko dan pengaduan", fields: [
        field("legalName", "Nama resmi usaha", "", "Gunakan nama yang sesuai dokumen usaha. Tampil di halaman Bantuan & Privasi.", "text", 160, false),
        field("legalAddress", "Alamat resmi usaha", "", "Cantumkan alamat, lantai atau unit toko, kota, dan kode pos.", "textarea", 350, false),
        field("businessNumber", "NIB untuk publik (opsional)", "", "Isi hanya jika nomor NIB boleh tampil di halaman publik.", "text", 32, false),
        field("supportEmail", "Email layanan pelanggan", "", "Gunakan email bisnis yang dipantau untuk pengaduan dan permintaan data pribadi.", "email", 254, false),
        field("complaintAddress", "Alamat pengaduan (jika berbeda)", "", "Kosongkan jika pengaduan memakai alamat resmi usaha.", "textarea", 350, false),
        field("complaintOfficer", "Petugas pengaduan", "", "Cantumkan nama atau peran petugas yang berwenang menangani pengaduan. Gunakan peran jika nama petugas bersifat pribadi.", "text", 160, false),
        field("returnAddress", "Alamat retur", "", "Cantumkan penerima dan alamat yang sudah disetujui untuk menerima paket retur.", "textarea", 350, false),
        field("deliveryInfo", "Cara pengiriman dan ongkir", "", "Sebutkan cara pengiriman, cara memeriksa biaya, dan estimasi yang berlaku.", "textarea", 600, false),
        field("returnInfo", "Aturan retur, refund, dan garansi", "", "Isi kebijakan toko yang sudah disetujui, termasuk ongkos retur, cara pengembalian dana, dan garansi jika berlaku. Hak konsumen tetap berlaku.", "textarea", 1000, false),
        field("supportHours", "Jam layanan pengaduan", "", "Isi hari dan jam aktif admin. Cantumkan zona waktu.", "text", 160, false),
        field("responseTime", "Waktu balas dan kabar perkembangan", "", "Isi kapan pelanggan mendapat balasan pertama dan bagaimana admin memberi kabar perkembangan.", "textarea", 600, false),
        field("resolutionTime", "Waktu penyelesaian pengaduan", "", "Tuliskan target penyelesaian dan kapan waktunya mulai dihitung.", "textarea", 600, false),
        field("retentionInfo", "Masa simpan data pelanggan", "", "Cantumkan masa simpan per jenis data sesuai proses toko dan kewajiban hukum, termasuk pesanan, bukti bayar, ulasan, dan pengaduan.", "textarea", 650, false),
      ] },
      { id: "ulasan", title: "Formulir ulasan", fields: [
        field("reviewTitle", "Judul bagian ulasan", "Bagikan Pengalaman Anda", "Judul di atas formulir penilaian pelanggan."),
        field("reviewName", "Label nama pemberi ulasan", "Nama", "Kolom pertama dalam formulir ulasan pelanggan."),
        field("reviewCompany", "Label nama bisnis", "Nama bisnis (opsional)", "Kolom opsional di samping atau di bawah nama pemberi ulasan."),
        field("reviewRating", "Label di atas pilihan bintang", "Penilaian", "Tulisan tepat di atas deretan lima bintang."),
        field("reviewMessage", "Label kolom isi ulasan", "Ulasan", "Tulisan di atas kotak tempat pelanggan menulis ulasan."),
        field("reviewSubmit", "Tombol menyimpan ulasan", "Kirim Ulasan", "Tombol yang mengirim ulasan ke admin."),
        field("reviewConfirmTitle", "Judul konfirmasi penilaian", "Konfirmasi penilaian", "Judul jendela ketika pelanggan memilih satu hingga tiga bintang."),
        field("reviewConfirm", "Pesan konfirmasi penilaian", "Apakah Anda yakin ingin memberikan {rating}?", "Tulis {rating} di tempat jumlah bintang akan muncul."),
        field("reviewThanks", "Notifikasi ulasan berhasil", "Terima kasih. Ulasan sudah diterima.", "Pesan yang muncul setelah ulasan tersimpan."),
      ] },
    ],
  },
  navigasi: {
    title: "Navigasi dan footer", path: "/", description: "Nama menu di bagian atas, menu HP, dan tautan di bagian bawah.",
    groups: [
      { id: "menu", title: "Menu utama dan menu HP", fields: [
        field("home", "Menu Beranda", "Beranda", "Nama menu Beranda pada header dan navigasi bawah HP.", "text", 16),
        field("catalog", "Menu Katalog", "Katalog", "Nama menu Katalog pada header dan navigasi bawah HP.", "text", 16),
        field("about", "Menu Tentang Kami (desktop)", "Tentang Kami", "Nama menu Tentang Kami di header desktop.", "text", 20),
        field("aboutMobile", "Menu Tentang Kami (HP)", "Tentang", "Nama yang lebih pendek untuk navigasi bawah HP.", "text", 16),
        field("contact", "Menu Kontak", "Kontak", "Nama menu Kontak pada header dan navigasi bawah HP.", "text", 16),
      ] },
      { id: "footer", title: "Tautan dan catatan di bagian bawah", fields: [
        field("footerCatalog", "Tautan menuju Katalog di footer", "Katalog", "Tautan pertama di bagian bawah website."),
        field("footerFaq", "Tautan menuju FAQ di footer", "FAQ", "Tautan yang langsung membuka daftar pertanyaan pada halaman Kontak."),
        field("footerContact", "Tautan menuju Kontak di footer", "Kontak & Lokasi", "Tautan yang membuka halaman Kontak."),
        field("copyright", "Nama di samping tahun hak cipta", "Aesluxindo", "Teks yang mengikuti simbol hak cipta dan tahun di bawah logo."),
      ] },
    ],
  },
} as const;

export type StorePage = keyof typeof storePages;
type StoreField = ReturnType<typeof field>;
type StoreGroup = { id: string; title: string; fields: readonly StoreField[] };
export type StoreContent<Page extends StorePage> = Record<(typeof storePages)[Page]["groups"][number]["fields"][number]["key"], string>;

async function parseSetting(key: string): Promise<Record<string, unknown>> {
  const raw = await getSetting(key);
  return raw ? JSON.parse(raw) ?? {} : {};
}

export async function storeContent<Page extends StorePage>(page: Page): Promise<StoreContent<Page>> {
  const legacy = page === "beranda" ? await parseSetting("landingContent") : {};
  const entries = (await Promise.all(storePages[page].groups.map(async (group) => {
    const saved = await parseSetting(`storeContent:${page}:${group.id}`);
    return group.fields.map(({ key, initial, type, options }) => {
      const stored = saved[key] ?? legacy[key];
      const rawValue = typeof stored === "string" ? stored : initial;
      const value = type === "select" && options && !options.some((opt) => opt.value === rawValue) ? initial : rawValue;
      return [key, type === "url" || type === "email" || type === "select" || key === "legalName" ? value : value.replace(/\baeslux(?:indoo?)?\b/gi, "Aesluxindo")];
    });
  }))).flat();
  return Object.fromEntries(entries);
}

export async function saveStoreContent(page: StorePage, group: StoreGroup, form: FormData, t: ReturnType<typeof adminTranslator>) {
  const content = Object.fromEntries(group.fields.map(({ key, limit }) => [
    key, String(form.get(key) ?? "").trim().slice(0, limit + 1),
  ]));

  for (const { key, label, required, limit, type, options } of group.fields) {
    const value = content[key];
    if ((required && !value) || value.length > limit) {
      return { content, error: t("Periksa kolom {field}. Panjang maksimal {count} karakter.", { field: t(label).toLowerCase(), count: limit }) };
    }
    if (type === "select" && options && !options.some((opt) => opt.value === value)) {
      return { content, error: t("Pilihan untuk {field} tidak valid.", { field: t(label).toLowerCase() }) };
    }
    if (type === "email" && value && !/^[a-z\d.!#$%&'*+/=^_`{|}~-]+@[a-z\d-]+(?:\.[a-z\d-]+)+$/i.test(value)) {
      return { content, error: t("Masukkan alamat email layanan pelanggan yang valid.") };
    }
    if (type === "url" && value) {
      const url = URL.parse(value);
      if (url?.protocol !== "https:" || url.username || url.password) {
        return { content, error: t("Gunakan tautan foto HTTPS yang valid.") };
      }
    }
  }
  const key = `storeContent:${page}:${group.id}`;
  const supportsPhoto = page === "beranda" && Object.hasOwn(content, "imageUrl");
  const file = supportsPhoto ? form.get("heroPhoto") : null;
  const removePhoto = supportsPhoto && form.get("removeHeroPhoto") === "yes";
  if (file instanceof File && file.size) {
    if (file.size > maxPhotoBytes) return { content, error: t("Ukuran foto maksimal 3 MB.") };
    const bytes = Buffer.from(await file.arrayBuffer());
    const mime = imageMime(bytes);
    if (!mime) return { content, error: t("Pilih foto JPG, PNG, atau WebP.") };
    await catalogTransaction(async (db) => {
      await replaceHeroPhoto(db, { bytes, mime });
      await db.exec(
        "INSERT INTO settings (`key`, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)",
        [key, JSON.stringify(content)],
      );
    });
  } else if (removePhoto) {
    await catalogTransaction(async (db) => {
      await replaceHeroPhoto(db);
      await db.exec(
        "INSERT INTO settings (`key`, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)",
        [key, JSON.stringify(content)],
      );
    });
  } else {
    await setSetting(key, JSON.stringify(content));
  }
  return { content };
}
