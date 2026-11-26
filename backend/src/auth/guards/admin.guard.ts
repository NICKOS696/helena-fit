import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';

// Разделы, которые менять может только владелец (роль ADMIN): контент,
// рассылки и загрузка файлов. Остальным ролям (тренер) — только просмотр.
const OWNER_ONLY_WRITE =
  /^\/api\/(admin\/(workouts|workout-collections|recipes|news|ingredients|broadcast)|upload)(\/|$|\?)/;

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
      request.method !== 'GET' &&
      OWNER_ONLY_WRITE.test(String(request.originalUrl || request.url || ''))
    ) {
      throw new ForbiddenException('Недостаточно прав для этого действия');
    }

    return true;
  }
}
