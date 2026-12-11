import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { AppModule } from './app.module';

/**
 * Подхватываем apps/api/.env сами (без dotenv): уже заданные переменные окружения
 * (например из start-api.ps1) не перезаписываются. Нужен для ADAPTIONLABS_* — ключ живёт только на бэкенде.
 */
function loadEnvFile() {
  const candidates = [resolve(process.cwd(), '.env'), resolve(__dirname, '..', '.env'), resolve(__dirname, '..', '..', '.env')];
  const file = candidates.find((p) => existsSync(p));
  if (!file) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || process.env[m[1]] !== undefined) continue;
    let value = m[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    process.env[m[1]] = value;
  }
}

async function bootstrap() {
  loadEnvFile();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // CORS — ДО парсеров тела: иначе ответ 413 (слишком большое тело) уходит без CORS-заголовков,
  // браузер видит «сетевую ошибку», и фронт показывает «Сервер недоступен» вместо реальной причины
  // Разрешённые origin'ы берём из CORS_ORIGINS (через запятую). Локально по умолчанию — http://localhost:3000.
  const corsOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({ origin: corsOrigins, credentials: true });
  // фото чека приходит в base64 внутри JSON (POST /api/ai/chat) — поднимаем лимит тела запроса
  app.useBodyParser('json', { limit: '15mb' });
  app.useBodyParser('urlencoded', { limit: '15mb', extended: true });
  // healthcheck для Render — вне глобального префикса /api, отвечает 200 OK
  app.getHttpAdapter().getInstance().get('/health', (_req: unknown, res: { status(code: number): { send(body: string): void } }) => {
    res.status(200).send('OK');
  });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  const port = Number(process.env.PORT) || 4000;
  // 0.0.0.0 — чтобы сервис был доступен снаружи контейнера (Render)
  await app.listen(port, '0.0.0.0');
  // eslint-disable-next-line no-console
  console.log(`⚡ COST//FORGE API: http://localhost:${port}/api`);
}
bootstrap();
