import { BadRequestException } from '@nestjs/common';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { mkdtemp, readdir, rm, stat, unlink } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';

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

// Защита от «бомб»: фото больше 60 Мп не разбираем (у iPhone максимум 48 Мп),
// декодеру ограничиваем память (~2 ГБ) и размер файлов (~300 МБ),
// а преобразования идут строго по одному.
const MAX_PIXELS = 60_000_000;
const LIMITS = 'ulimit -v 2000000; ulimit -f 600000; ulimit -t 120;';
const LIMITED = `${LIMITS} exec heif-convert "$1" "$2"`;
const LIMITED_INFO = `${LIMITS} exec heif-info "$1"`;
let queue: Promise<unknown> = Promise.resolve();

async function convert(
  src: string,
  out: string,
  maxSide?: number,
): Promise<void> {
  // Вся промежуточная работа — в отдельной временной папке вне хранилища:
  // что бы декодер там ни создал, оно удаляется целиком.
  const dir = await mkdtemp(join(tmpdir(), 'heic-'));
  try {
    const info = await run('sh', ['-c', LIMITED_INFO, 'sh', src], {
      timeout: 20_000,
    });
    const sizes = [...info.stdout.matchAll(/image:\s*(\d+)x(\d+)/g)];
    // Обычное фото — одна картинка; серии из многих кадров не принимаем
    if (sizes.length < 1 || sizes.length > 3) throw new Error('image count');
    for (const m of sizes) {
      const pixels = Number(m[1]) * Number(m[2]);
      if (!pixels || pixels > MAX_PIXELS) throw new Error('too large');
    }

    await run('sh', ['-c', LIMITED, 'sh', src, join(dir, 'out.png')], {
      timeout: 90_000,
    });
    // Если картинок несколько, декодер пишет out-1.png, out-2.png… —
    // берём самую большую, остальное удалится вместе с папкой.
    const made = await readdir(dir);
    let png = '';
    let best = -1;
    for (const name of made) {
      const size = (await stat(join(dir, name))).size;
      if (size > best) {
        best = size;
        png = join(dir, name);
      }
    }
    if (!png) throw new Error('no output');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const sharp = require('sharp');
    let img = sharp(png, { limitInputPixels: MAX_PIXELS });
    if (maxSide) {
      img = img.resize({
        width: maxSide,
        height: maxSide,
        fit: 'inside',
        withoutEnlargement: true,
      });
    }
    await img
      .jpeg({ quality: 93, chromaSubsampling: '4:4:4', mozjpeg: true })
      .toFile(out);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/**
 * Превращает загруженный HEIC в JPEG рядом с ним и подменяет поля файла
 * (filename, path, mimetype). Исходник удаляется. Браузеры HEIC не показывают,
 * поэтому в хранилище он попадать не должен.
 *
 * Цвет: декодируем в PNG без потерь (с цветовым профилем камеры), затем
 * пересчитываем в обычный sRGB. Профиль не вшиваем нарочно: фоновая
 * оптимизация картинок на сервере срезает профили, и фото в Display P3 после
 * неё выглядело бы блёклым. sRGB без профиля везде показывается одинаково.
 * Поворот применяет сам декодер.
 */
export async function heicToJpeg(
  file: Express.Multer.File,
  maxSide?: number,
): Promise<void> {
  const src = file.path;
  const out = `${src.replace(/\.[^./\\]+$/, '')}.jpg`;
  const job = queue.then(() => convert(src, out, maxSide));
  queue = job.catch(() => undefined);
  try {
    await job;
  } catch {
    await drop(out);
    throw new BadRequestException(
      'Не получилось прочитать фото в формате HEIC. Попробуйте другое фото или JPEG.',
    );
  } finally {
    await drop(src);
  }
  file.path = out;
  file.filename = file.filename.replace(/\.[^.]+$/, '') + '.jpg';
  file.mimetype = 'image/jpeg';
}
