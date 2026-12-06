import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import type { MeasurementMethod } from '../../domain/repositories/forage.repository';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = 'La fecha debe tener formato YYYY-MM-DD';
const METHODS: MeasurementMethod[] = ['height', 'kg_dm'];
const MAX_BATCH_SIZE = 200;
const HEIGHT_MESSAGE = 'La altura debe ser un número (cm)';
const KG_DM_MESSAGE = 'Los kg MS/ha deben ser un número';

export class CreatePastureMeasurementDto {
  @ApiProperty()
  @IsUUID()
  paddockId: string;

  @ApiProperty({ example: '2026-12-07', description: 'Día de la medición' })
  @Matches(DATE_PATTERN, { message: DATE_MESSAGE })
  measuredAt: string;

  @ApiProperty({
    enum: METHODS,
    description:
      'height: se carga la altura y se calcula kg MS/ha con la densidad del campo. kg_dm: se carga kg MS/ha directo.',
  })
  @IsIn(METHODS)
  method: MeasurementMethod;

  @ApiPropertyOptional({
    example: 9,
    description: 'Altura en cm (si method=height)',
  })
  // Se valida si corresponde al método o si vino igual (p. ej. en un PATCH).
  @ValidateIf(
    (o: CreatePastureMeasurementDto) =>
      o.method === 'height' || o.heightCm !== undefined,
  )
  @IsNumber({ maxDecimalPlaces: 1 }, { message: HEIGHT_MESSAGE })
  heightCm?: number;

  @ApiPropertyOptional({
    example: 2200,
    description: 'kg MS/ha (si method=kg_dm)',
  })
  @ValidateIf(
    (o: CreatePastureMeasurementDto) =>
      o.method === 'kg_dm' || o.kgDmPerHa !== undefined,
  )
  @IsNumber({ maxDecimalPlaces: 1 }, { message: KG_DM_MESSAGE })
  kgDmPerHa?: number;

  @ApiPropertyOptional({ example: 'Mucho trébol' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdatePastureMeasurementDto extends PartialType(
  CreatePastureMeasurementDto,
) {}

export class PastureMeasurementBatchDto {
  @ApiProperty({ type: [CreatePastureMeasurementDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_BATCH_SIZE)
  @ValidateNested({ each: true })
  @Type(() => CreatePastureMeasurementDto)
  measurements: CreatePastureMeasurementDto[];
}

export class ListPastureMeasurementsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  paddockId?: string;

  @ApiPropertyOptional({ example: '2026-07-01' })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: DATE_MESSAGE })
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: DATE_MESSAGE })
  to?: string;
}

export class PastureMeasurementResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() farmId: string;
  @ApiProperty() paddockId: string;
  @ApiProperty() paddockName: string;
  @ApiProperty({ example: '2026-12-07' }) measuredAt: string;
  @ApiProperty({ enum: METHODS }) method: MeasurementMethod;
  @ApiProperty({ nullable: true, type: Number }) heightCm: number | null;
  @ApiProperty({ example: 2250 }) kgDmPerHa: number;
  @ApiProperty({ nullable: true, type: String }) photoUrl: string | null;
  @ApiProperty({ nullable: true, type: String }) notes: string | null;
  @ApiProperty({ nullable: true, type: String }) createdById: string | null;
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;
}
