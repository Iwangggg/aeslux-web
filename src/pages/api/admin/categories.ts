import type { APIRoute } from "astro";
import { CategoryError, createCategory, deleteCategory, updateCategory } from "../../../lib/categories";

async function readPayload(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = await request.json().catch(() => ({}));
    return {
      action: String(body?.action ?? "").trim(),
      id: body?.id,
      name: body?.name,
    };
  }
  const form = await request.formData();
  return {
    action: String(form.get("action") ?? "").trim(),
    id: form.get("id"),
    name: form.get("name"),
  };
}

export const POST: APIRoute = async ({ request, session }) => {
  if (!(await session?.get("admin"))) {
    return Response.json({ error: "Silakan masuk kembali sebagai admin." }, { status: 401 });
  }
  try {
    const { action, id, name } = await readPayload(request);
    if (action === "create") {
      const category = await createCategory(name);
      return Response.json({ category }, { status: 201 });
    }
    if (action === "edit") {
      const category = await updateCategory(id, name);
      return Response.json({ category });
    }
    if (action === "delete") {
      const result = await deleteCategory(id);
      return Response.json(result);
    }
    return Response.json({ error: "Tindakan kategori tidak dikenali." }, { status: 400 });
  } catch (error) {
    if (error instanceof CategoryError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error(error);
    return Response.json({ error: "Perubahan kategori belum tersimpan. Silakan coba lagi." }, { status: 500 });
  }
};
