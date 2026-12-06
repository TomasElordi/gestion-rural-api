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
import { ListRainRecordsUseCase } from '../application/use-cases/list-rain-records.use-case';
import { CreateRainRecordUseCase } from '../application/use-cases/create-rain-record.use-case';
import { UpdateRainRecordUseCase } from '../application/use-cases/update-rain-record.use-case';
import { DeleteRainRecordUseCase } from '../application/use-cases/delete-rain-record.use-case';
import { GetRainSummaryUseCase } from '../application/use-cases/get-rain-summary.use-case';
import type { RainSummary } from '../application/services/rain-summary.service';
import {
  CreateRainRecordDto,
  ListRainRecordsQueryDto,
  RainRecordResponseDto,
  RainSummaryQueryDto,
  UpdateRainRecordDto,
} from './dto/rain-record.dto';

@ApiTags('Rainfall')
@ApiBearerAuth('access-token')
@Controller('farms/:farmId/rain-records')
export class RainRecordsController {
  constructor(
    private readonly listUC: ListRainRecordsUseCase,
    private readonly createUC: CreateRainRecordUseCase,
    private readonly updateUC: UpdateRainRecordUseCase,
    private readonly deleteUC: DeleteRainRecordUseCase,
    private readonly summaryUC: GetRainSummaryUseCase,
  ) {}

  @Get('summary')
  @ApiOperation({
    summary:
      'Totales de lluvia: 7 y 30 días, mes, año, campaña (jul-jun), última lluvia y últimos 12 meses',
  })
  summary(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Query() query: RainSummaryQueryDto,
    @CurrentUser() user: JwtUser,
  ): Promise<RainSummary> {
    return this.summaryUC.execute(farmId, user.orgId!, query.rainGaugeId);
  }

  @Get()
  @ApiOperation({ summary: 'Listar lluvias del campo (más nuevas primero)' })
  list(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Query() query: ListRainRecordsQueryDto,
    @CurrentUser() user: JwtUser,
  ): Promise<RainRecordResponseDto[]> {
    return this.listUC.execute(farmId, user.orgId!, query);
  }

  @Roles(...OPERATORS)
  @Post()
  @ApiOperation({ summary: 'Cargar una lluvia' })
  create(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Body() dto: CreateRainRecordDto,
    @CurrentUser() user: JwtUser,
  ): Promise<RainRecordResponseDto> {
    return this.createUC.execute(farmId, user.orgId!, dto);
  }

  @Roles(...OPERATORS)
  @Patch(':id')
  @ApiOperation({ summary: 'Editar una lluvia' })
  update(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRainRecordDto,
    @CurrentUser() user: JwtUser,
  ): Promise<RainRecordResponseDto> {
    return this.updateUC.execute(id, farmId, user.orgId!, dto);
  }

  @Roles(...OPERATORS)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Eliminar una lluvia (soft delete)' })
  async delete(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtUser,
  ): Promise<void> {
    await this.deleteUC.execute(id, farmId, user.orgId!);
  }
}
