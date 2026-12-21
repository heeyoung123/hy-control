import type { NextFunction, Request, Response } from 'express';
import { openDb } from '../db';
import type { AuditRow } from '../types';

// 작업 기록 (kscold audit 를 줄인 것): 상태를 바꾸는 요청(GET 아닌 것)과 백업 파일 내려받기를 남긴다.
// 누가: Tailscale Serve 가 붙여 주는 로그인 머리글. SSH 터널로 들어오면 'local'
let ready = false;
const table = () => {
  if (!ready) openDb().exec('CREATE TABLE IF NOT EXISTS audit (at INTEGER, who TEXT, method TEXT, path TEXT, status INTEGER, ms INTEGER)');
  ready = true;
  return openDb();
};

// 화면이 저절로 부르는 것까지 남기면 기록이 묻힌다
const NOISE = new Set(['/api/ip/check']);

export function auditMiddleware(req: Request, res: Response, next: NextFunction) {
  const download = req.method === 'GET' && req.path.startsWith('/api/backups/files/');
  if ((req.method === 'GET' && !download) || NOISE.has(req.path)) return next();
  const at = Date.now();
  res.on('finish', () => {
    const who = String(req.headers['tailscale-user-login'] ?? 'local');
    table().prepare('INSERT INTO audit VALUES (?,?,?,?,?,?)').run(at, who, req.method, req.path, res.statusCode, Date.now() - at);
  });
  next();
}


export const auditSince = (since: number) => table().prepare('SELECT * FROM audit WHERE at >= ? ORDER BY at DESC LIMIT 200').all(since) as unknown as AuditRow[];
