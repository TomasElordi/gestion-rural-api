import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { JwtUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { PLANNERS } from '../../../common/auth/roles';
import { GetForageBalanceUseCase } from '../application/use-cases/get-forage-balance.use-case';
import {
  GetForageSettingsUseCase,
  UpdateForageSettingsUseCase,
} from '../application/use-cases/forage-settings.use-cases';
import {
  ForageBalanceResponseDto,
  ForageSettingsDto,
  UpdateForageSettingsDto,
} from './dto/forage-balance.dto';

@ApiTags('Forage')
@ApiBearerAuth('access-token')
@Controller('farms/:farmId')
export class ForageBalanceController {
  constructor(
    private readonly balanceUC: GetForageBalanceUseCase,
    private readonly getSettingsUC: GetForageSettingsUseCase,
    private readonly updateSettingsUC: UpdateForageSettingsUseCase,
  ) {}

  @Get('insights/forage-balance')
  @ApiOperation({
    summary:
      'Balance forrajero: pasto por potrero, días que quedan y cuándo mover',
  })
  balance(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentUser() user: JwtUser,
  ): Promise<ForageBalanceResponseDto> {
    return this.balanceUC.execute(farmId, user.orgId!);
  }

  @Get('forage-settings')
  @ApiOperation({ summary: 'Parámetros del balance forrajero del campo' })
  settings(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentUser() user: JwtUser,
  ): Promise<ForageSettingsDto> {
    return this.getSettingsUC.execute(farmId, user.orgId!);
  }

  @Roles(...PLANNERS)
  @Patch('forage-settings')
  @ApiOperation({
    summary:
      'Ajustar densidad, remanente y consumo (no recalcula mediciones ya guardadas)',
  })
  updateSettings(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Body() dto: UpdateForageSettingsDto,
    @CurrentUser() user: JwtUser,
  ): Promise<ForageSettingsDto> {
    return this.updateSettingsUC.execute(farmId, user.orgId!, dto);
  }
}
