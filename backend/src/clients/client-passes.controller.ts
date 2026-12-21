import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../auth/guards/admin.guard';
import { ClientPassesService } from './client-passes.service';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

class FreezeDto {
  @Matches(ISO)
  date: string;
}

class CreatePassDto {
  @IsInt()
  @Min(1)
  @Max(100)
  total: number;

  @IsInt()
  @Min(0)
  @Max(1000000000)
  amount: number;

  @Matches(ISO)
  paidAt: string;

  @Matches(ISO)
  startDate: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  days: number[];

  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  time?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(20)
  freezes?: number;
}

class DayOffDto {
  @Matches(ISO)
  date: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  note?: string;
}

class MarkDto {
  @Matches(ISO)
  date: string;

  @IsOptional()
  @IsString()
  @IsIn(['FROZEN', 'GIFT', 'MISSED', ''])
  kind?: string;
}

// Кабинет клиентки: абонемент и заморозки
@Controller('clients/me')
@UseGuards(JwtAuthGuard)
export class MyPassController {
  constructor(private passes: ClientPassesService) {}

  @Get('pass')
  async myPass(@Request() req) {
    return this.passes.getMyPass(req.user.id);
  }

  @Post('freeze')
  async freeze(@Request() req, @Body() dto: FreezeDto) {
    return this.passes.freezeMyDay(req.user.id, dto.date);
  }

  @Delete('freeze/:date')
  async unfreeze(@Request() req, @Param('date') date: string) {
    return this.passes.unfreezeMyDay(req.user.id, date);
  }
}

// Тренер: оплаты, календарь и отметки клиенток (только админ)
@Controller('admin/client-passes')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminPassesController {
  constructor(private passes: ClientPassesService) {}

  @Get('overview')
  async overview() {
    return this.passes.overview();
  }

  // Выходные зала — общие для всех клиенток. Стоят выше маршрутов с :clientId.
  @Get('days-off')
  async daysOff() {
    return this.passes.listDaysOff();
  }

  @Put('days-off')
  async addDayOff(@Body() dto: DayOffDto) {
    return this.passes.addDayOff(dto.date, dto.note);
  }

  @Delete('days-off/:date')
  async removeDayOff(@Param('date') date: string) {
    return this.passes.removeDayOff(date);
  }

  @Get(':clientId')
  async clientPass(@Param('clientId') clientId: string) {
    return this.passes.getClientPass(clientId);
  }

  @Post(':clientId')
  async addPass(@Param('clientId') clientId: string, @Body() dto: CreatePassDto) {
    return this.passes.addPass(clientId, dto);
  }

  @Delete('pass/:passId')
  async deletePass(@Param('passId') passId: string) {
    return this.passes.deletePass(passId);
  }

  @Put(':clientId/marks')
  async setMark(@Param('clientId') clientId: string, @Body() dto: MarkDto) {
    return this.passes.setMark(clientId, dto.date, dto.kind || null);
  }
}
