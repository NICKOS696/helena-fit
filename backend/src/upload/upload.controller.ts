import {
  Controller,
  Post,
  UseInterceptors,
  UploadedFile,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../auth/guards/admin.guard';
import { heicToJpeg, isHeic } from './heic';
import { rename, unlink } from 'fs/promises';

// Картинки для бота: длинная сторона не больше 1600 px. Уменьшаем сразу при
// загрузке, чтобы тяжёлое фото с телефона (5–10 МБ) не отдавалось клиенткам
// до фоновой оптимизации.
const MAX_SIDE = 1600;

async function shrinkJpeg(path: string): Promise<void> {
  const tmp = `${path}.tmp`;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const sharp = require('sharp');
    const meta = await sharp(path).metadata();
    const side = Math.max(meta.width || 0, meta.height || 0);
    if (side <= MAX_SIDE) return; // уже небольшое — не пережимаем
    await sharp(path, { limitInputPixels: 60_000_000 })
      .rotate() // учесть поворот из данных камеры
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside' })
      .jpeg({ quality: 92, chromaSubsampling: '4:4:4', mozjpeg: true })
      .toFile(tmp);
    await rename(tmp, path);
  } catch {
    // не вышло — остаётся оригинал, загрузка не срывается
    await unlink(tmp).catch(() => undefined);
  }
}

@Controller('upload')
@UseGuards(JwtAuthGuard, AdminGuard)
export class UploadController {
  @Post('image')
  @UseInterceptors(FileInterceptor('file'))
  async uploadImage(@UploadedFile() file: Express.Multer.File) {
    // Фото с iPhone (HEIC) браузеры не показывают — сразу делаем JPEG
    if (file && isHeic(file)) await heicToJpeg(file, MAX_SIDE);
    else if (file?.mimetype === 'image/jpeg') await shrinkJpeg(file.path);
    // Относительный путь: работает с любого домена (хелена-фит.рф,
    // helena-fit.ru), браузер сам подставляет текущий origin
    return {
      url: `/uploads/${file.filename}`,
      filename: file.filename,
    };
  }
}
