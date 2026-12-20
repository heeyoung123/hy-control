import { Controller, Get, Post, Query } from '@nestjs/common';
import { openDb } from '../db';
import { DockerService } from '../docker/docker.service';
import { auditSince } from './audit';
import { groupEvents } from '../docker/cleanup';

/** 작업 기록 + Docker 정리 */
@Controller()
export class ActivityController {
  constructor(private readonly docker: DockerService) {}

  /** 한 줄로 합친 기록: 컨트롤러에서 한 일 + Docker 컨테이너 생애(배포·멈춤) + 자동 백업 */
  @Get('activity')
  async activity(@Query('days') days = '7') {
    const since = Date.now() - Math.min(Number(days) || 7, 30) * 86_400_000;
    const backups = openDb().prepare('SELECT at, target, ok, ms, error FROM backup_runs WHERE at >= ? ORDER BY at DESC').all(since);
    return { audit: auditSince(since), docker: groupEvents(await this.docker.events(since)), backups };
  }

  @Get('docker/disk')
  disk() {
    return this.docker.disk();
  }

  @Post('docker/prune/images')
  pruneImages() {
    return this.docker.pruneOldImages();
  }

  @Post('docker/prune/build-cache')
  pruneBuildCache() {
    return this.docker.pruneBuildCache();
  }
}
