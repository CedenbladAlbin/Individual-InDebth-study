import { MAX_IMAGE_BYTES } from './shared';

export type Attachment = { blob: Blob; width: number; height: number; url: string };

const MAX_SIDE = 1600;

/** GIFs and moving WebP images would stop moving if they were redrawn */
async function isAnimated(file: Blob): Promise<boolean> {
  if (file.type === 'image/gif') return true;
  if (file.type !== 'image/webp') return false;
  const start = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  return String.fromCharCode(...start).includes('ANIM');
}

/**
 * Get a picture ready to send. Photos are scaled down and saved again, which makes them quick to load
 * and removes hidden data such as the place where they were taken. Animations are sent as they are.
 */
export async function prepareImage(file: File): Promise<Attachment> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`"${file.name}" is not an image that can be sent.`);
  }
  let { width, height } = bitmap;
  let blob: Blob = file;
  if (!(await isAnimated(file))) {
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
    width = Math.max(1, Math.round(width * scale));
    height = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
    const save = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.85));
    let out = await save('image/webp');
    // Safari can't write WebP and answers with a large PNG instead
    if (out?.type !== 'image/webp') out = await save('image/jpeg');
    if (!out) throw new Error(`"${file.name}" could not be read.`);
    blob = out;
  }
  bitmap.close();
  if (blob.size > MAX_IMAGE_BYTES) throw new Error(`"${file.name}" is too large. GIFs can be at most 5 MB.`);
  return { blob, width, height, url: URL.createObjectURL(blob) };
}
