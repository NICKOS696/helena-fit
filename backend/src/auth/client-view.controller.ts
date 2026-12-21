import { Controller, NotFoundException, Param, Post, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { AdminGuard } from './guards/admin.guard';
import { PrismaService } from '../prisma/prisma.service';

// «Посмотреть кабинет как клиентка»: владелец получает короткий пропуск только
// для чтения и открывает приложение глазами клиентки. Менять по нему ничего
// нельзя — JwtStrategy отклоняет любые запросы, кроме чтения.
// Тренеру маршрут закрыт (его нет в списке разрешённых в AdminGuard).
@Controller('admin/client-view')
@UseGuards(JwtAuthGuard, AdminGuard)
export class ClientViewController {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
  ) {}

  @Post(':clientId')
  async issue(@Param('clientId') clientId: string) {
    const profile = await this.prisma.clientProfile.findUnique({
      where: { id: clientId },
      include: { user: { select: { id: true, telegramId: true } } },
    });
    if (!profile?.user) throw new NotFoundException('Клиентка не найдена');
    const token = this.jwt.sign(
      { sub: profile.user.id, telegramId: profile.user.telegramId, type: 'user', ro: true },
      { expiresIn: '30m' },
    );
    return { token };
  }
}
