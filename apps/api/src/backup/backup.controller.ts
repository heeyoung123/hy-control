import { Controller, Get, NotFoundException, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { BackupService } from './backup.service';

@Controller('backups')
export class BackupController {
  constructor(private readonly backup: BackupService) {}

  @Get()
  summary() {
    return this.backup.summary();
  }

  /** 백업 파일 내려받기 (비밀값이 든 파일이라 작업 기록에 남김: activity/audit.ts) */
  @Get('files/:name')
  async file(@Param('name') name: string, @Res() res: Response) {
    const path = await this.backup.filePath(name);
    if (!path) throw new NotFoundException();
    res.download(path, name);
  }

  /** 지금 백업 */
  @Post('run')
  run() {
    return this.backup.runAll();
  }
}
