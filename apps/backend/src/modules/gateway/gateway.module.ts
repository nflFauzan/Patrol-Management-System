import { Module, Global } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { EventsGateway } from './events.gateway';
import { LiveTrackingService } from './live-tracking.service';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret:
          configService.get<string>('JWT_ACCESS_SECRET') ||
          configService.get<string>('JWT_SECRET') ||
          'super_secret_patrol_access_jwt_key_2026_xyz!',
      }),
      inject: [ConfigService],
    }),
  ],
  providers: [EventsGateway, LiveTrackingService],
  exports: [EventsGateway, LiveTrackingService],
})
export class GatewayModule {}
