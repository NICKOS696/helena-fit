import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';

// Владелец (роль ADMIN) может всё. Остальным ролям (тренер) открыт только
// кабинет «Клиенты»: клиенты, абонементы и список пользователей бота — он
// нужен, чтобы добавить человека в клиенты. Всё прочее (контент, статистика,
// рассылки, загрузки, доступы в панель) — только владельцу.
const TRAINER_ANY = /^\/api\/admin\/(clients|client-passes)(\/|$|\?)/;
const TRAINER_GET = /^\/api\/admin\/users\/?($|\?)/;

export const trainerMayAccess = (method: string, url: string) =>
  TRAINER_ANY.test(url) || (method === 'GET' && TRAINER_GET.test(url));

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user || user.type !== 'admin') {
      throw new ForbiddenException('Admin access required');
    }

    if (
      user.role !== 'ADMIN' &&
      !trainerMayAccess(request.method, String(request.originalUrl || request.url || ''))
    ) {
      throw new ForbiddenException('Недостаточно прав для этого действия');
    }

    return true;
  }
}
