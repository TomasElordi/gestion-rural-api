import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { JwtUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { OPERATORS } from '../../../common/auth/roles';
import { ListMeasurementsUseCase } from '../application/use-cases/list-measurements.use-case';
import { CreateMeasurementUseCase } from '../application/use-cases/create-measurement.use-case';
import { SaveMeasurementBatchUseCase } from '../application/use-cases/save-measurement-batch.use-case';
import { UpdateMeasurementUseCase } from '../application/use-cases/update-measurement.use-case';
import { DeleteMeasurementUseCase } from '../application/use-cases/delete-measurement.use-case';
import {
  CreatePastureMeasurementDto,
  ListPastureMeasurementsQueryDto,
  PastureMeasurementBatchDto,
  PastureMeasurementResponseDto,
  UpdatePastureMeasurementDto,
} from './dto/pasture-measurement.dto';

@ApiTags('Forage')
@ApiBearerAuth('access-token')
@Controller('farms/:farmId/pasture-measurements')
export class PastureMeasurementsController {
  constructor(
    private readonly listUC: ListMeasurementsUseCase,
    private readonly createUC: CreateMeasurementUseCase,
    private readonly batchUC: SaveMeasurementBatchUseCase,
    private readonly updateUC: UpdateMeasurementUseCase,
    private readonly deleteUC: DeleteMeasurementUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Listar mediciones de pasto (más nuevas primero)' })
  list(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Query() query: ListPastureMeasurementsQueryDto,
    @CurrentUser() user: JwtUser,
  ): Promise<PastureMeasurementResponseDto[]> {
    return this.listUC.execute(farmId, user.orgId!, query);
  }

  @Roles(...OPERATORS)
  @Post()
  @ApiOperation({ summary: 'Cargar la medición de pasto de un potrero' })
  create(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Body() dto: CreatePastureMeasurementDto,
    @CurrentUser() user: JwtUser,
  ): Promise<PastureMeasurementResponseDto> {
    return this.createUC.execute(farmId, user.orgId!, user.sub, dto);
  }

  @Roles(...OPERATORS)
  @Post('batch')
  @ApiOperation({
    summary:
      'Recorrida: cargar varios potreros juntos (reemplaza la medición del mismo día)',
  })
  batch(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Body() dto: PastureMeasurementBatchDto,
    @CurrentUser() user: JwtUser,
  ): Promise<PastureMeasurementResponseDto[]> {
    return this.batchUC.execute(
      farmId,
      user.orgId!,
      user.sub,
      dto.measurements,
    );
  }

  @Roles(...OPERATORS)
  @Patch(':id')
  @ApiOperation({ summary: 'Editar una medición de pasto' })
  update(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePastureMeasurementDto,
    @CurrentUser() user: JwtUser,
  ): Promise<PastureMeasurementResponseDto> {
    return this.updateUC.execute(id, farmId, user.orgId!, dto);
  }

  @Roles(...OPERATORS)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Eliminar una medición de pasto (soft delete)' })
  async delete(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtUser,
  ): Promise<void> {
    await this.deleteUC.execute(id, farmId, user.orgId!);
  }
}
