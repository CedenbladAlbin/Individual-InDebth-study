/** Campaign covers, the background of a campaign's card; shared by the pages and the API. */
import { cropImage } from './cropImage';

/** Below the 512 KB a server accepts by default */
export const MAX_COVER_BYTES = 400 * 1024;

/** `cover` is the version saved on the campaign */
export const coverUrl = (gameId: string, cover: string) => `/api/games/${gameId}/cover?v=${cover}`;

/** The golden rectangle of the cards, sharp on a high-resolution screen */
export const prepareCover = (file: File) => cropImage(file, 987, 610, MAX_COVER_BYTES);
