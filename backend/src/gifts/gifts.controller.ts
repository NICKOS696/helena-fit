import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Header,
  NotFoundException,
  Get,
  Param,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { AdminGuard } from '../auth/guards/admin.guard';
import { GiftsService } from './gifts.service';
import { canBuyGift } from './gift-code';

class CreateGiftDto {
  @IsIn(['WORKOUT', 'RECIPE'])
  collectionType: string;

  @IsString()
  @MaxLength(64)
  collectionId: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

// Подарки — только для пользователей бота (не для входа в админку)
const uid = (req: any): string => {
  if (req.user?.type !== 'user') {
    throw new ForbiddenException('Доступно только в боте');
  }
  return req.user.sub || req.user.id;
};

@Controller('gifts')
export class GiftsController {
  constructor(private gifts: GiftsService) {}

  /** Мои подарки + можно ли мне покупать в подарок (пока только проверяющим). */
  @Get('my')
  @UseGuards(JwtAuthGuard)
  async my(@Request() req) {
    return {
      canBuy: canBuyGift(req.user?.telegramId),
      gifts: await this.gifts.listMine(uid(req)),
    };
  }

  /** Готовит открытку (фото + кнопка) для отправки из бота. */
  @Post('my/:id/share')
  @UseGuards(JwtAuthGuard)
  async share(@Param('id') id: string, @Request() req) {
    return this.gifts.prepareShare(id, uid(req));
  }

  @Get(':code')
  @UseGuards(OptionalJwtAuthGuard)
  async preview(@Param('code') code: string, @Request() req) {
    return this.gifts.preview(code, req.user?.type === 'user' ? uid(req) : undefined);
  }

  @Post(':code/redeem')
  @UseGuards(JwtAuthGuard)
  async redeem(@Param('code') code: string, @Request() req) {
    return this.gifts.redeem(code, uid(req));
  }
}

/** Короткая ссылка-открытка: /api/g/<код> → картинка-превью и переход в бот. */
@Controller('g')
export class GiftCardController {
  constructor(private gifts: GiftsService) {}

  @Get(':code')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=300')
  async card(@Param('code') code: string) {
    const html = await this.gifts.cardHtml(code);
    if (!html) throw new NotFoundException('Подарок не найден');
    return html;
  }
}

@Controller('admin/gifts')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminGiftsController {
  constructor(private gifts: GiftsService) {}

  @Get()
  async list() {
    return this.gifts.adminList();
  }

  @Post()
  async create(@Body() dto: CreateGiftDto) {
    return this.gifts.adminCreate(dto);
  }

  @Delete(':id')
  async revoke(@Param('id') id: string) {
    return this.gifts.adminRevoke(id);
  }
}
