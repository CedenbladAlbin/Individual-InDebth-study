/** Profile pictures; shared by the pages and the API. */
import { cropImage } from './cropImage.ts';

export const MAX_AVATAR_BYTES = 300 * 1024;
const SIDE = 256;

/** "Robin of Greyhaven" → "RG", shown when someone has no picture */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  // [...word] keeps an emoji in one piece
  return picked.map((w) => [...w][0].toUpperCase()).join('') || '?';
}

/** A colour of their own for everyone (0–359), the same every time */
export function hue(seed: string): number {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  // Ids of accounts made right after each other are almost equal; spread them over the circle
  return Math.round((h * 137.508) % 360);
}

export const prepareAvatar = (file: File) => cropImage(file, SIDE, SIDE, MAX_AVATAR_BYTES);
