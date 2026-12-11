import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Request } from 'express';

/**
 * Минимальная защита админ-эндпоинтов для демо-приложения: заголовок X-Admin-Key
 * должен совпадать с ADMIN_KEY из окружения (dev-фолбэк «kiknog456», в production обязателен).
 * Ключ хранится на клиенте в localStorage и отправляется api-клиентом.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const provided = (request.header('x-admin-key') ?? '').trim();
    const configured = (process.env.ADMIN_KEY ?? '').trim();
    // в проде ключ обязан быть задан явно: без ADMIN_KEY админка закрыта (никакого дефолта)
    const expected = configured || (process.env.NODE_ENV === 'production' ? '' : 'kiknog456');
    if (!expected || !provided || provided !== expected) {
      throw new UnauthorizedException('Неверный ключ администратора (заголовок X-Admin-Key)');
    }
    return true;
  }
}
