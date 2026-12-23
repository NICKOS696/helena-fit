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

@Controller('upload')
@UseGuards(JwtAuthGuard, AdminGuard)
export class UploadController {
  @Post('image')
  @UseInterceptors(FileInterceptor('file'))
  async uploadImage(@UploadedFile() file: Express.Multer.File) {
    // Фото с iPhone (HEIC) браузеры не показывают — сразу делаем JPEG
    if (file && isHeic(file)) await heicToJpeg(file);
    // Относительный путь: работает с любого домена (хелена-фит.рф,
    // helena-fit.ru), браузер сам подставляет текущий origin
    return {
      url: `/uploads/${file.filename}`,
      filename: file.filename,
    };
  }
}
