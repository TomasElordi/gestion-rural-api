import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule } from './modules/auth/auth.module';
import { PrismaModule } from 'prisma/prisma.module';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { FarmsModule } from './modules/farms/farms.module';
import { PaddocksModule } from './modules/paddocks/paddocks.module';
import { WaterPointsModule } from './modules/water-points/water-points.module';
import { HerdGroupsModule } from './modules/herd-groups/herd-groups.module';
import { GrazingEventsModule } from './modules/grazing-events/grazing-events.module';
import { InsightsModule } from './modules/insights/insights.module';
import { RainfallModule } from './modules/rainfall/rainfall.module';
import { WeatherModule } from './modules/weather/weather.module';
import { ForageModule } from './modules/forage/forage.module';
import { RateLimitModule } from './common/rate-limit/rate-limit.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    RateLimitModule,
    AuthModule,
    OrganizationsModule,
    FarmsModule,
    PaddocksModule,
    WaterPointsModule,
    HerdGroupsModule,
    GrazingEventsModule,
    InsightsModule,
    RainfallModule,
    WeatherModule,
    ForageModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    // Debe ir después de JwtAuthGuard: necesita req.user ya poblado.
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
