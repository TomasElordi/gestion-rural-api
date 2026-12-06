import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsLatitude,
  IsLongitude,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateRainGaugeDto {
  @ApiProperty({ example: 'Pluviómetro casco' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({ example: -36.12345, nullable: true })
  @IsOptional()
  @IsLatitude()
  latitude?: number | null;

  @ApiPropertyOptional({ example: -60.12345, nullable: true })
  @IsOptional()
  @IsLongitude()
  longitude?: number | null;
}

export class UpdateRainGaugeDto extends PartialType(CreateRainGaugeDto) {}

export class RainGaugeResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() farmId: string;
  @ApiProperty() name: string;
  @ApiProperty({ nullable: true, type: Number }) latitude: number | null;
  @ApiProperty({ nullable: true, type: Number }) longitude: number | null;
  @ApiProperty({ description: 'Pluviómetro principal del campo' })
  isDefault: boolean;
  @ApiProperty() createdAt: Date;
  @ApiProperty() updatedAt: Date;
}
