import { randomBytes } from 'crypto';

/** Код подарка для ссылки t.me/<bot>?startapp=gift_<код>: только буквы и цифры. */
export const newGiftCode = (): string =>
  randomBytes(12)
    .toString('base64')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, 14)
    .padEnd(14, '0');

// Покупка в подарок открыта всем с 25.12.2026 (до этого — только владелец и Елена).
// Открыть подарок по ссылке может любой.
export const canBuyGift = (telegramId?: string): boolean => !!telegramId;

export const BOT_USERNAME =
  process.env.TELEGRAM_BOT_USERNAME || 'Helena_Bodyfit_bot';

export const giftLink = (code: string): string =>
  `https://t.me/${BOT_USERNAME}?startapp=gift_${code}`;

// Ссылка «для отправки»: страница нашего сайта с картинкой-превью (обложка
// сборника), которая сразу перекидывает в бот. Именно её показывает Telegram
// большой карточкой под сообщением.
export const SHARE_BASE = process.env.GIFT_SHARE_BASE || 'https://хелена-фит.рф';
export const giftShareLink = (code: string): string => `${SHARE_BASE}/api/g/${code}`;

// Адрес сайта для абсолютных ссылок на картинки (первый из TELEGRAM_APP_URL)
export const siteOrigin = (): string =>
  (process.env.TELEGRAM_APP_URL || '').split(',')[0].trim().replace(/\/+$/, '');
