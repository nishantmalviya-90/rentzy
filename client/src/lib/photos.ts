import { api } from './api.ts';

const LONGEST_SIDE = 1400;

/** Shrinks a phone photo in the browser before the upload: about 5 MB becomes about 200 KB. */
export async function uploadPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(`${file.name} is not a photo this browser can open.`);
  });
  const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const small = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
  if (!small) throw new Error(`${file.name} could not be prepared. Try another photo.`);
  return (await api.post<{ url: string }>('/images', small)).url;
}
