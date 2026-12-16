import { error } from '@sveltejs/kit';
import { imageType } from './chat.js';

/**
 * Read a request whose body is one image. Refuses other files and images larger than `max` bytes.
 * @param {Request} request
 * @param {number} max
 */
export async function readImage(request, max) {
  const data = Buffer.from(await request.arrayBuffer());
  if (data.length > max) error(413, `The picture is too large (max ${Math.round(max / 1024)} KB)`);
  const type = imageType(data);
  if (!type) error(415, 'Use a PNG, JPEG, GIF or WebP image');
  return { data, type };
}
