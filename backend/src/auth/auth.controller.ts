import { Controller, Post, Body, Req, HttpException, HttpStatus } from '@nestjs/common';
import { LoginThrottle } from './login-throttle';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('telegram')
  async loginTelegram(@Body() body: { initData: string }) {
    // Проверка подписи initData выполняется внутри verifyAndParseInitData и
    // бросает UnauthorizedException при невалидной подписи/просроченных данных.
    const telegramData = this.authService.verifyAndParseInitData(body?.initData);
    const user = await this.authService.validateTelegramUser(telegramData);
    return this.authService.loginTelegram(user);
  }

  @Post('dev-login')
  async devLogin(@Body() body: { telegramId: string }) {
    // Только для разработки!
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Dev login not available in production');
    }
    return this.authService.devLogin(body.telegramId);
  }

  @Post('admin/login')
  async loginAdmin(@Req() req, @Body() body: { username: string; password: string }) {
    // Защита от перебора пароля: после нескольких неверных попыток вход
    // с этого адреса временно закрывается.
    const ip = String(req.headers['x-real-ip'] || req.ip || 'unknown');
    const wait = LoginThrottle.blockedFor(ip, body?.username);
    if (wait > 0) {
      throw new HttpException(
        `Слишком много попыток входа. Попробуйте через ${Math.ceil(wait / 60)} мин.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    try {
      const admin = await this.authService.validateAdmin(body?.username, body?.password);
      LoginThrottle.reset(ip);
      return this.authService.loginAdmin(admin);
    } catch (e) {
      LoginThrottle.fail(ip, body?.username);
      throw e;
    }
  }
}
