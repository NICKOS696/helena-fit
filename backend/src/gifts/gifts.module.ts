import { Module } from '@nestjs/common';
import { GiftsService } from './gifts.service';
import { AdminGiftsController, GiftsController } from './gifts.controller';

// Подарки: оплаченный сборник открывается у того, кто активировал ссылку.
@Module({
  controllers: [GiftsController, AdminGiftsController],
  providers: [GiftsService],
})
export class GiftsModule {}
