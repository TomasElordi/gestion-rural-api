import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsDateString } from 'class-validator';

export class FinishGrazingEventDto {
  @ApiProperty({
    required: false,
    example: '2024-02-21T18:00:00.000Z',
    description:
      'Fecha de fin opcional. Si no se proporciona, se usa la fecha actual.',
  })
  @IsOptional()
  @IsDateString()
  endAt?: string;
}
