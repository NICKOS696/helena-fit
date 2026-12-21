import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET'),
    });
  }

  async validate(payload: any) {
    // Вход в панель проверяем по базе при каждом запросе: отключённая запись или
    // сменённый пароль сразу закрывают старые входы. Роль берём из базы, не из токена.
    if (payload.type === 'admin') {
      const admin = await this.prisma.admin.findUnique({
        where: { id: payload.sub },
        select: { id: true, username: true, role: true, isActive: true, tokenVersion: true },
      });
      if (!admin || !admin.isActive || admin.tokenVersion !== (payload.tv ?? 0)) {
        throw new UnauthorizedException('Вход больше не действует. Войдите заново.');
      }
      return { id: admin.id, username: admin.username, role: admin.role, type: 'admin' };
    }
    return {
      id: payload.sub,
      telegramId: payload.telegramId,
      username: payload.username,
      role: payload.role,
      type: payload.type,
    };
  }
}
