import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = 'La fecha debe tener formato YYYY-MM-DD';

export class CreateRainRecordDto {
  @ApiPropertyOptional({
    description:
      'Pluviómetro. Si no se indica, se usa el principal del campo (y se crea si no existe).',
  })
  @IsOptional()
  @IsUUID()
  rainGaugeId?: string;

  @ApiProperty({ example: '2026-12-05', description: 'Día de la lluvia' })
  @Matches(DATE_PATTERN, { message: DATE_MESSAGE })
  date: string;

  @ApiProperty({ example: 25.5, description: 'Milímetros (0 a 500)' })
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(500)
  mm: number;

  @ApiPropertyOptional({ example: 'Tormenta con granizo' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateRainRecordDto extends PartialType(CreateRainRecordDto) {}

export class ListRainRecordsQueryDto {
  @ApiPropertyOptional({ example: '2026-07-01' })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: DATE_MESSAGE })
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: DATE_MESSAGE })
  to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  rainGaugeId?: string;
}

export class RainSummaryQueryDto {
  @ApiPropertyOptional({
    description: 'Solo este pluviómetro. Sin él, promedia los del campo.',
  })
  @IsOptional()
  @IsUUID()
  rainGaugeId?: string;
}

export class RainRecordResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() farmId: string;
  @ApiProperty() rainGaugeId: string;
  @ApiProperty() rainGaugeName: string;
  @ApiProperty({ example: '2026-12-05' }) date: string;
  @ApiProperty({ example: 25.5 }) mm: number;
  @ApiProperty({ nullable: true, type: String }) notes: string | null;
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;
}
