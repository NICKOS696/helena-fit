import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean, IsIn, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import * as bcrypt from 'bcrypt';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { AdminGuard } from '../../auth/guards/admin.guard';
import { PrismaService } from '../../prisma/prisma.service';

class CreateStaffDto {
  @IsString()
  @Matches(/^[A-Za-z0-9._-]{3,30}$/, {
    message: 'Логин: 3–30 символов, латинские буквы, цифры, точка, дефис',
  })
  username: string;

  @IsString()
  @MinLength(8, { message: 'Пароль должен быть не короче 8 символов' })
  @MaxLength(72)
  password: string;

  @IsIn(['ADMIN', 'MODERATOR'])
  role: 'ADMIN' | 'MODERATOR';
}

class PasswordDto {
  @IsString()
  @MinLength(8, { message: 'Пароль должен быть не короче 8 символов' })
  @MaxLength(72)
  password: string;
}

class ActiveDto {
  @IsBoolean()
  isActive: boolean;
}

const VIEW = { id: true, username: true, role: true, isActive: true, createdAt: true };

// Учётные записи панели: кто может входить в админку. Только для владельца (роль ADMIN).
@Controller('admin/staff')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminStaffController {
  constructor(private prisma: PrismaService) {}

  private ownerOnly(req: any) {
    if (req.user?.role !== 'ADMIN') {
      throw new ForbiddenException('Недостаточно прав для этого действия');
    }
  }

  @Get()
  async list(@Request() req) {
    this.ownerOnly(req);
    const rows = await this.prisma.admin.findMany({ select: VIEW, orderBy: { createdAt: 'asc' } });
    return rows.map((r) => ({ ...r, isMe: r.id === req.user.id }));
  }

  @Post()
  async create(@Request() req, @Body() dto: CreateStaffDto) {
    this.ownerOnly(req);
    const exists = await this.prisma.admin.findFirst({
      where: { username: { equals: dto.username, mode: 'insensitive' } },
    });
    if (exists) throw new ConflictException('Такой логин уже есть');
    return this.prisma.admin.create({
      data: {
        username: dto.username,
        password: await bcrypt.hash(dto.password, 10),
        // почта в панели не используется, но поле обязательное и уникальное
        email: `${dto.username.toLowerCase()}@panel.local`,
        role: dto.role,
      },
      select: VIEW,
    });
  }

  @Patch(':id/password')
  async setPassword(@Request() req, @Param('id') id: string, @Body() dto: PasswordDto) {
    this.ownerOnly(req);
    const admin = await this.prisma.admin.findUnique({ where: { id } });
    if (!admin) throw new NotFoundException('Учётная запись не найдена');
    await this.prisma.admin.update({
      where: { id },
      // новый пароль закрывает все прежние входы этой записи
      data: { password: await bcrypt.hash(dto.password, 10), tokenVersion: { increment: 1 } },
    });
    // свой пароль сменил сам владелец — он тоже входит заново
    return { ok: true, relogin: id === req.user.id };
  }

  @Patch(':id/active')
  async setActive(@Request() req, @Param('id') id: string, @Body() dto: ActiveDto) {
    this.ownerOnly(req);
    if (id === req.user.id) throw new BadRequestException('Нельзя отключить самого себя');
    const admin = await this.prisma.admin.findUnique({ where: { id } });
    if (!admin) throw new NotFoundException('Учётная запись не найдена');
    return this.prisma.admin.update({
      where: { id },
      // отключение сразу закрывает уже открытые входы
      data: { isActive: dto.isActive, ...(dto.isActive ? {} : { tokenVersion: { increment: 1 } }) },
      select: VIEW,
    });
  }
}
