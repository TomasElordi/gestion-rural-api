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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { JwtUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { PLANNERS } from '../../../common/auth/roles';
import { ListRainGaugesUseCase } from '../application/use-cases/list-rain-gauges.use-case';
import { CreateRainGaugeUseCase } from '../application/use-cases/create-rain-gauge.use-case';
import { UpdateRainGaugeUseCase } from '../application/use-cases/update-rain-gauge.use-case';
import { DeleteRainGaugeUseCase } from '../application/use-cases/delete-rain-gauge.use-case';
import {
  CreateRainGaugeDto,
  RainGaugeResponseDto,
  UpdateRainGaugeDto,
} from './dto/rain-gauge.dto';

@ApiTags('Rainfall')
@ApiBearerAuth('access-token')
@Controller('farms/:farmId/rain-gauges')
export class RainGaugesController {
  constructor(
    private readonly listUC: ListRainGaugesUseCase,
    private readonly createUC: CreateRainGaugeUseCase,
    private readonly updateUC: UpdateRainGaugeUseCase,
    private readonly deleteUC: DeleteRainGaugeUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Listar los pluviómetros del campo' })
  list(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentUser() user: JwtUser,
  ): Promise<RainGaugeResponseDto[]> {
    return this.listUC.execute(farmId, user.orgId!);
  }

  @Roles(...PLANNERS)
  @Post()
  @ApiOperation({ summary: 'Crear un pluviómetro' })
  create(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Body() dto: CreateRainGaugeDto,
    @CurrentUser() user: JwtUser,
  ): Promise<RainGaugeResponseDto> {
    return this.createUC.execute(farmId, user.orgId!, dto);
  }

  @Roles(...PLANNERS)
  @Patch(':id')
  @ApiOperation({ summary: 'Editar un pluviómetro' })
  update(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRainGaugeDto,
    @CurrentUser() user: JwtUser,
  ): Promise<RainGaugeResponseDto> {
    return this.updateUC.execute(id, farmId, user.orgId!, dto);
  }

  @Roles(...PLANNERS)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Eliminar un pluviómetro y sus registros (soft delete)',
  })
  async delete(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtUser,
  ): Promise<void> {
    await this.deleteUC.execute(id, farmId, user.orgId!);
  }
}
