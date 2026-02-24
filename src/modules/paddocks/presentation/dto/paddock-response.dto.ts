import { ApiProperty } from '@nestjs/swagger';
import { PRVMetricsDto, ActiveEventDetailsDto } from './prv-metrics.dto';

export class PaddockBasicDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  description: string | null;

  @ApiProperty()
  farmId: string;

  @ApiProperty({ description: 'Área en hectáreas', example: 12.5 })
  areaHa: number;

  @ApiProperty({ type: Object, description: 'GeoJSON Polygon' })
  geometry: any;

  @ApiProperty()
  isActive: boolean;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class PaddockResponseDto extends PaddockBasicDto {
  @ApiProperty({ type: PRVMetricsDto, description: 'Métricas PRV del paddock' })
  prv: PRVMetricsDto;
}

export class PaddockDetailResponseDto extends PaddockResponseDto {
  @ApiProperty({
    type: ActiveEventDetailsDto,
    nullable: true,
    description: 'Detalles del evento activo (solo si está ocupado)',
  })
  activeEvent: ActiveEventDetailsDto | null;
}
