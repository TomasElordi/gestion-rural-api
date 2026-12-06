import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, Max, Min } from 'class-validator';

export class ForageSettingsDto {
  @ApiProperty({ example: 250, description: 'kg MS/ha por cada cm de altura' })
  densityKgDmPerCm: number;

  @ApiProperty({ example: 1200, description: 'Remanente al salir (kg MS/ha)' })
  residualKgDmPerHa: number;

  @ApiProperty({ example: 2.5, description: 'Consumo diario, % del peso vivo' })
  intakePctLiveWeight: number;
}

export class UpdateForageSettingsDto {
  @ApiPropertyOptional({ example: 250 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(50)
  @Max(1000)
  densityKgDmPerCm?: number;

  @ApiPropertyOptional({ example: 1200 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(5000)
  residualKgDmPerHa?: number;

  @ApiPropertyOptional({ example: 2.5 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(5)
  intakePctLiveWeight?: number;
}

class MeasurementSummaryDto {
  @ApiProperty({ example: '2026-12-04' }) measuredAt: string;
  @ApiProperty({ example: 2200 }) kgDmPerHa: number;
  @ApiProperty({ example: 3 }) ageDays: number;
}

class OccupiedDto {
  @ApiProperty() herdGroupId: string;
  @ApiProperty() herdGroupName: string;
  @ApiProperty({ example: '2026-12-04' }) startedAt: string;
  @ApiProperty({ example: 1125 }) dailyDemandKgDm: number;
  @ApiProperty({ nullable: true, type: Number, example: 5.9 })
  daysLeft: number | null;
}

class HerdForageDaysDto {
  @ApiProperty() herdGroupId: string;
  @ApiProperty() herdGroupName: string;
  @ApiProperty({ nullable: true, type: Number, example: 8.9 })
  days: number | null;
}

class PaddockForageBalanceDto {
  @ApiProperty() paddockId: string;
  @ApiProperty() paddockName: string;
  @ApiProperty({ nullable: true, type: Number }) areaHa: number | null;
  @ApiProperty({ nullable: true, type: MeasurementSummaryDto })
  measurement: MeasurementSummaryDto | null;
  @ApiProperty({ enum: ['OK', 'MISSING', 'STALE', 'OUTDATED_BY_GRAZING'] })
  measurementStatus: string;
  @ApiProperty({
    nullable: true,
    type: Number,
    description: 'Pasto aprovechable hoy sobre el remanente (kg MS)',
  })
  availableKgDm: number | null;
  @ApiProperty({ nullable: true, type: OccupiedDto })
  occupied: OccupiedDto | null;
  @ApiProperty({ type: [HerdForageDaysDto] })
  forageDaysByHerd: HerdForageDaysDto[];
  @ApiProperty({
    enum: ['MOVE_TODAY', 'MOVE_TOMORROW', 'OK', 'MEASURE', 'NO_AREA'],
  })
  recommendation: string;
}

class FarmForageTotalsDto {
  @ApiProperty() paddockCount: number;
  @ApiProperty() measuredPaddockCount: number;
  @ApiProperty() totalAvailableKgDm: number;
  @ApiProperty() totalDailyDemandKgDm: number;
  @ApiProperty({ nullable: true, type: Number }) forageDays: number | null;
}

export class ForageBalanceResponseDto {
  @ApiProperty({ example: '2026-12-07' }) date: string;
  @ApiProperty({ type: ForageSettingsDto }) settings: ForageSettingsDto;
  @ApiProperty({ type: FarmForageTotalsDto }) totals: FarmForageTotalsDto;
  @ApiProperty({ type: [PaddockForageBalanceDto] })
  paddocks: PaddockForageBalanceDto[];
}
