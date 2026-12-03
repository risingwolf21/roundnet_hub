export const MAX_IMAGE_SIDE = 1600;

/** Size that fits into `max` × `max` keeping the aspect ratio; never upscales. */
export const fitWithin = (width: number, height: number, max = MAX_IMAGE_SIDE) => {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
};

/** Shrinks a picked photo to at most 1600 px and re-encodes it as JPEG (also strips its metadata). */
export const compressImage = async (file: Blob): Promise<Blob> => {
  const bitmap = await createImageBitmap(file);
  const { width, height } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  // JPEG has no transparency: put PNGs on white instead of black.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('image encoding failed'))), 'image/jpeg', 0.85)
  );
};
