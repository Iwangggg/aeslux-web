const convertedFiles = new WeakSet<File>();

/**
 * Converts an image File to WebP in the browser using an offscreen Canvas.
 */
export function convertToWebP(file: File, quality = 0.8): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Could not get canvas context"));
          return;
        }
        ctx.drawImage(img, 0, 0);
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else reject(new Error("Canvas to Blob failed"));
          },
          "image/webp",
          quality,
        );
      };
      img.onerror = () => reject(new Error("Image load failed"));
      img.src = String(event.target?.result ?? "");
    };
    reader.onerror = () => reject(new Error("File read failed"));
    reader.readAsDataURL(file);
  });
}

/**
 * Binds automatic client-side WebP conversion to a file input before form submission.
 */
export function bindAutoWebPUpload(input: HTMLInputElement | null, quality = 0.8) {
  if (!input || input.dataset.webpBound === "1") return;
  input.dataset.webpBound = "1";

  const status = document.createElement("p");
  status.className = "webp-upload-status";
  status.hidden = true;
  status.setAttribute("aria-live", "polite");
  input.insertAdjacentElement("afterend", status);

  const submitButton = input.form?.querySelector<HTMLButtonElement>('button[type="submit"], input[type="submit"]');

  input.addEventListener("change", async () => {
    const file = input.files?.[0];
    if (!file) {
      status.hidden = true;
      status.textContent = "";
      return;
    }
    if (convertedFiles.has(file) || file.type === "image/webp") {
      status.hidden = false;
      status.textContent = `✓ WebP siap (${file.name})`;
      return;
    }
    if (!file.type.startsWith("image/")) return;

    status.hidden = false;
    status.textContent = "Memproses WebP...";
    if (submitButton) submitButton.disabled = true;

    try {
      const webpBlob = await convertToWebP(file, quality);
      const webpName = (file.name.replace(/\.[^.]+$/, "") || "gambar") + ".webp";
      const webpFile = new File([webpBlob], webpName, { type: "image/webp", lastModified: Date.now() });
      convertedFiles.add(webpFile);

      const transfer = new DataTransfer();
      transfer.items.add(webpFile);
      input.files = transfer.files;

      status.textContent = `✓ Dikonversi otomatis ke WebP (${webpFile.name})`;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    } catch {
      status.hidden = true;
      status.textContent = "";
      input.value = "";
      window.alert("Gagal mengonversi gambar ke WebP. Pilih gambar JPG, PNG, atau WebP yang valid.");
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  });
}
