import { Controller, Get, Post } from '@nestjs/common';
import { BackupService } from './backup.service';

@Controller('backups')
export class BackupController {
  constructor(private readonly backup: BackupService) {}

  @Get()
  summary() {
    return this.backup.summary();
  }

  /** 지금 백업 */
  @Post('run')
  run() {
    return this.backup.runAll();
  }
}
