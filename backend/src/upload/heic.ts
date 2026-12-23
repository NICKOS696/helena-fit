import { BadRequestException } from '@nestjs/common';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { unlink } from 'fs/promises';

const run = promisify(execFile);

const HEIC_MIME = [
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
];

type UploadLike = { mimetype?: string; originalname?: string };

/**
 * Фото с iPhone в формате HEIC/HEIF. Windows часто не знает этот тип и шлёт
 * файл как «неизвестный» — тогда смотрим на расширение имени.
 */
export function isHeic(file: UploadLike): boolean {
  const mime = (file.mimetype || '').toLowerCase();
  if (HEIC_MIME.includes(mime)) return true;
  const unknown = !mime || mime === 'application/octet-stream';
  return unknown && /\.(heic|heif)$/i.test(file.originalname || '');
}

const drop = (path: string) => unlink(path).catch(() => undefined);

/**
 * Превращает загруженный HEIC в JPEG рядом с ним и подменяет поля файла
 * (filename, path, mimetype). Исходник удаляется. Браузеры HEIC не показывают,
 * поэтому в хранилище он попадать не должен.
 *
 * Цвет: декодируем в PNG без потерь (с цветовым профилем камеры), затем
 * переводим в Display P3 и вшиваем профиль — широкий охват iPhone сохраняется.
 * Поворот применяет сам декодер.
 */
export async function heicToJpeg(file: Express.Multer.File): Promise<void> {
  const src = file.path;
  const base = src.replace(/\.[^./\\]+$/, '');
  const png = `${base}.tmp.png`;
  const out = `${base}.jpg`;
  try {
    await run('heif-convert', [src, png], { timeout: 90_000 });
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const sharp = require('sharp');
    await sharp(png)
      .withIccProfile('p3')
      .jpeg({ quality: 93, chromaSubsampling: '4:4:4', mozjpeg: true })
      .toFile(out);
  } catch {
    await drop(out);
    throw new BadRequestException(
      'Не получилось прочитать фото в формате HEIC. Попробуйте другое фото или JPEG.',
    );
  } finally {
    await drop(png);
    await drop(src);
  }
  file.path = out;
  file.filename = file.filename.replace(/\.[^.]+$/, '') + '.jpg';
  file.mimetype = 'image/jpeg';
}
