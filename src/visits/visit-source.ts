/** Bizning sahifalar, Telegram kirishi va to'lov: ulardan qaytish yangi manba emas. */
const OWN =
  /(^|\.)(mondicafe\.uz|localhost|paycom\.uz|payme\.uz|click\.uz)$|^oauth\.telegram\.org$/;
const ALIASES: Record<string, string> = {
  ig: 'instagram',
  insta: 'instagram',
  fb: 'facebook',
  tg: 'telegram',
  bot: 'telegram_bot',
  yt: 'youtube',
};
const HOSTS: [RegExp, string][] = [
  [/(^|\.)instagram\./, 'instagram'],
  [/(^|\.)(facebook\.|fb\.)/, 'facebook'],
  [/(^|\.)telegram\.|^t\.me$/, 'telegram'],
  [/(^|\.)tiktok\./, 'tiktok'],
  [/(^|\.)youtube\.|^youtu\.be$/, 'youtube'],
  [/(^|\.)google\./, 'google'],
  [/(^|\.)yandex\.|^ya\.ru$/, 'yandex'],
  [/(^|\.)bing\./, 'bing'],
];
/** Ilova ichidagi brauzerlar: havolada belgi bo'lmasa ham taniladi. */
const APPS: [RegExp, string][] = [
  [/Instagram/, 'instagram'],
  [/FBAN|FBAV/, 'facebook'],
  [/TikTok|musical_ly|BytedanceWebview/, 'tiktok'],
];

const find = (list: [RegExp, string][], text: string) =>
  list.find(([re]) => re.test(text))?.[1];

/** Havoladagi belgi: kichik harf, faqat harf, raqam, «_», «-» va «.». */
export const cleanTag = (value: string | undefined, max: number) =>
  (value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_.-]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max) || null;

/**
 * Tashrif manbasi: havoladagi belgi → oldingi sayt → ilova brauzeri → to'g'ridan-to'g'ri.
 * null — sayt manbani yubormagan (eski versiya).
 */
export function visitSource(
  visit: { source?: string; referrer?: string },
  userAgent: string,
): string | null {
  const tag = cleanTag(visit.source, 40);
  if (tag) return ALIASES[tag] ?? find(HOSTS, tag) ?? tag;
  const host = (visit.referrer ?? '').trim().toLowerCase();
  const known = host && !OWN.test(host) ? host : '';
  return (
    (known && find(HOSTS, known)) ||
    find(APPS, userAgent) ||
    (known && cleanTag(known.replace(/^www\./, ''), 40)) ||
    (visit.referrer === undefined ? null : 'direct')
  );
}
