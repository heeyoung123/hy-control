import { Module } from '@nestjs/common';
import { SystemController } from './system/system.controller';
import { SystemService } from './system/system.service';
import { DockerController } from './docker/docker.controller';
import { DockerService } from './docker/docker.service';
import { NginxController } from './nginx/nginx.controller';
import { NginxService } from './nginx/nginx.service';
import { IpController } from './ip/ip.controller';
import { IpService } from './ip/ip.service';
import { SecurityController } from './security/security.controller';
import { SecurityService } from './security/security.service';
import { GeoService } from './security/geo.service';
import { MetricsController } from './metrics/metrics.controller';
import { MetricsService } from './metrics/metrics.service';
import { AlertService } from './alerts/alert.service';
import { BackupController } from './backup/backup.controller';
import { ActivityController } from './activity/activity.controller';
import { BackupService } from './backup/backup.service';
import { RunnersController } from './runners/runners.controller';
import { RunnersService } from './runners/runners.service';

// ponytail: 기능별 Module 파일 없이 한 곳에 등록. 기능이 커지면 폴더마다 *.module.ts 로 분리.
@Module({
  controllers: [SystemController, DockerController, NginxController, IpController, SecurityController, MetricsController, BackupController, ActivityController, RunnersController],
  providers: [SystemService, DockerService, NginxService, IpService, SecurityService, GeoService, MetricsService, AlertService, BackupService, RunnersService],
})
export class AppModule {}
