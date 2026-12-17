import type { APIRoute } from "astro";
import { saveDestination, saveNoticeFor } from "../../../lib/save-navigation";
import { ProductError, writeProduct } from "../../../lib/products";
import { inDemoDatabase } from "#aeslux-database";

export const POST: APIRoute = async ({ request, session, url }) => {
  if (!inDemoDatabase() && !(await session?.get("admin"))) return Response.json({ error: "Silakan masuk kembali sebagai admin." }, { status: 401 });
  try {
    const form = await request.formData();
    const result = await writeProduct(form);
    const returnTo = form.get("returnTo");
    const action = form.get("action");
    const message = action === "create" ? "Barang baru berhasil disimpan."
      : action === "edit" ? "Perubahan barang berhasil disimpan."
      : action === "delete" ? "Barang berhasil dihapus dari katalog." : undefined;
    if (session && message && typeof returnTo === "string") {
      const destination = saveDestination(returnTo, url, "/admin/barang");
      session.set("saveNotice", saveNoticeFor(destination, message));
      return Response.json({ ...result, returnTo: destination });
    }
    return Response.json(result);
  } catch (error) {
    if (error instanceof ProductError) return Response.json({ error: error.message }, { status: error.status });
    if (error instanceof TypeError || error instanceof RangeError) {
      return Response.json({ error: "Unggahan gagal. Coba foto JPG, PNG, atau WebP dengan ukuran maksimal 3 MB." }, { status: 400 });
    }
    console.error(error);
    return Response.json({ error: "Perubahan belum tersimpan. Silakan coba lagi." }, { status: 500 });
  }
};
