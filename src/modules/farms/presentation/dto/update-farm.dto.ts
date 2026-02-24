import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  ValidateNested,
  IsNumber,
} from 'class-validator';
import { Type } from 'class-transformer';

class CenterPointDto {
  @ApiPropertyOptional({ example: 'Point', enum: ['Point'] })
  @IsString()
  type: 'Point';

  @ApiPropertyOptional({
    example: [-59.1333, -37.3167],
    description: '[lng, lat]',
    type: [Number],
  })
  @IsNumber({}, { each: true })
  coordinates: [number, number];
}

export class UpdateFarmDto {
  @ApiPropertyOptional({ example: 'Establecimiento La Demo' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({
    description:
      'GeoJSON Point (optional). Set to null to remove location. Example: { type: "Point", coordinates: [lng, lat] }',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => CenterPointDto)
  center?: CenterPointDto | null;
}
