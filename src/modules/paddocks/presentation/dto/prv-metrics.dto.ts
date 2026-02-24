import { ApiProperty } from '@nestjs/swagger';

export class PRVMetricsDto {
  @ApiProperty({
    enum: ['READY', 'RESTING', 'OCCUPIED', 'NO_HISTORY'],
    description: 'Estado PRV del paddock',
  })
  state: 'READY' | 'RESTING' | 'OCCUPIED' | 'NO_HISTORY';

  @ApiProperty({
    nullable: true,
    description:
      'Última fecha de pastoreo (fecha de finalización del último evento)',
  })
  lastGrazedAt: Date | null;

  @ApiProperty({
    nullable: true,
    description: 'Días de descanso desde el último pastoreo',
  })
  restDays: number | null;

  @ApiProperty({
    nullable: true,
    description: 'UGM por hectárea actual (solo si está ocupado)',
  })
  currentUgmPerHa: number | null;

  @ApiProperty({
    nullable: true,
    description: 'ID del evento de pastoreo activo (solo si está ocupado)',
  })
  activeEventId: string | null;
}

export class ActiveEventDetailsDto {
  @ApiProperty({ description: 'ID del evento activo' })
  id: string;

  @ApiProperty({ description: 'Fecha de inicio del evento' })
  startAt: Date;

  @ApiProperty({ description: 'ID del grupo de ganado' })
  herdGroupId: string;

  @ApiProperty({ description: 'Snapshot de UGM del evento' })
  ugmSnapshot: number;
}
