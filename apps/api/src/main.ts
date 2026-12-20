import 'reflect-metadata';
import { timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import { auditMiddleware } from './activity/audit';

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 9000);
const PASSWORD = Buffer.from(process.env.ADMIN_PASSWORD || '');

// ponytail: 브라우저 기본 Basic 인증. 루프백 + SSH 터널 전제라 평문 OK.
// 외부 공개하려면 nginx TLS 뒤에 두고 로그인 페이지 + 세션으로 바꿀 것.
function basicAuth(req: Request, res: Response, next: NextFunction) {
  const decoded = Buffer.from((req.headers.authorization || '').replace(/^Basic /, ''), 'base64').toString();
  const given = Buffer.from(decoded.slice(decoded.indexOf(':') + 1));
  if (given.length === PASSWORD.length && timingSafeEqual(given, PASSWORD)) return next();
  res.set('www-authenticate', 'Basic realm="hy-control"').status(401).end();
}

// 다른 사이트가 브라우저에 저장된 인증으로 POST 하는 것 차단
// 다른 사이트가 이 화면을 iframe 에 넣거나(클릭 가로채기) 파일 형식을 추측하지 못하게
function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.set({ 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' });
  next();
}

function sameOriginWrites(req: Request, res: Response, next: NextFunction) {
  const site = req.headers['sec-fetch-site'];
  if (req.method !== 'GET' && site && site !== 'same-origin') return res.status(403).end();
  next();
}

async function bootstrap() {
  if (PASSWORD.length < 12) throw new Error('ADMIN_PASSWORD 를 12자 이상으로 설정하세요');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.use(securityHeaders, basicAuth, sameOriginWrites, auditMiddleware);
  app.setGlobalPrefix('api');
  app.useStaticAssets(process.env.WEB_DIST || join(__dirname, '../../web/dist'));
  await app.listen(PORT, HOST);
  console.log(`hy-control: http://${HOST}:${PORT}`);
}
bootstrap();
