import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsDateString } from 'class-validator';

export class ActivateGrazingEventDto {
  @ApiProperty({
    required: false,
    description:
      'Fecha de inicio opcional. Si no se proporciona, se usa la fecha actual.',
  })
  @IsOptional()
  @IsDateString()
  startAt?: string;
}
