export interface CompressedImageResult {
  dataUrl: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('फोटो पढ़ी नहीं जा सकी।'));
    reader.readAsDataURL(file);
  });
}

/**
 * Resizes large phone camera photos down to max 1600px on the longest side
 * and compresses them to crisp JPEG (~200-350KB) so OCR uploads fast on mobile
 * networks and finishes in a few seconds.
 */
export async function compressImageForOcr(
  file: File,
  maxDimension = 1600,
  quality = 0.82,
): Promise<CompressedImageResult> {
  const originalMime =
    file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg';

  const rawDataUrl = await readAsDataUrl(file);
  if (typeof document === 'undefined') {
    return { dataUrl: rawDataUrl, mimeType: originalMime };
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = rawDataUrl;
    });

    const { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) {
      return { dataUrl: rawDataUrl, mimeType: originalMime };
    }

    const scale = Math.min(1, maxDimension / Math.max(w, h));
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));

    // Skip canvas re-encode if the photo is already small and compact
    if (scale === 1 && file.size <= 450 * 1024) {
      return { dataUrl: rawDataUrl, mimeType: originalMime };
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { dataUrl: rawDataUrl, mimeType: originalMime };
    }

    // White background keeps transparent PNGs readable
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const compressedUrl = canvas.toDataURL('image/jpeg', quality);
    if (!compressedUrl || compressedUrl.length >= rawDataUrl.length) {
      return { dataUrl: rawDataUrl, mimeType: originalMime };
    }
    return { dataUrl: compressedUrl, mimeType: 'image/jpeg' };
  } catch {
    return { dataUrl: rawDataUrl, mimeType: originalMime };
  }
}
