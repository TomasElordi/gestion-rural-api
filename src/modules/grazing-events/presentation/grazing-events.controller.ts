import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
  ApiQuery,
} from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { JwtUser } from '../../../common/decorators/current-user.decorator';
import { CreateGrazingEventDto } from './dto/create-grazing-event.dto';
import { UpdateGrazingEventDto } from './dto/update-grazing-event.dto';
import { QueryGrazingEventsDto } from './dto/query-grazing-events.dto';
import { ActivateGrazingEventDto } from './dto/activate-grazing-event.dto';
import { GrazingEventResponseDto } from './dto/grazing-event-response.dto';
import { CreateGrazingEventUseCase } from '../application/use-cases/create-grazing-event.use-case';
import { ListGrazingEventsUseCase } from '../application/use-cases/list-grazing-events.use-case';
import { GetGrazingEventUseCase } from '../application/use-cases/get-grazing-event.use-case';
import { UpdateGrazingEventUseCase } from '../application/use-cases/update-grazing-event.use-case';
import { DeleteGrazingEventUseCase } from '../application/use-cases/delete-grazing-event.use-case';
import { ActivateGrazingEventUseCase } from '../application/use-cases/activate-grazing-event.use-case';
import { FinishGrazingEventUseCase } from '../application/use-cases/finish-grazing-event.use-case';
import { FinishGrazingEventDto } from './dto/finish-grazing-event.dto';
import { Roles } from '../../../common/decorators/roles.decorator';
import { OPERATORS } from '../../../common/auth/roles';

@ApiTags('Grazing Events')
@ApiBearerAuth()
@Controller('farms/:farmId/grazing-events')
export class GrazingEventsController {
  constructor(
    private createGrazingEventUseCase: CreateGrazingEventUseCase,
    private listGrazingEventsUseCase: ListGrazingEventsUseCase,
    private getGrazingEventUseCase: GetGrazingEventUseCase,
    private updateGrazingEventUseCase: UpdateGrazingEventUseCase,
    private deleteGrazingEventUseCase: DeleteGrazingEventUseCase,
    private activateGrazingEventUseCase: ActivateGrazingEventUseCase,
    private finishGrazingEventUseCase: FinishGrazingEventUseCase,
  ) {}

  @Roles(...OPERATORS)
  @Post()
  @ApiOperation({
    summary: 'Create a grazing event',
    description:
      'Creates a new grazing event. Status is automatically determined based on start/end dates. ' +
      'UGM snapshot is captured from the herd group at creation time.',
  })
  async create(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Body() dto: CreateGrazingEventDto,
    @CurrentUser() user: JwtUser,
  ): Promise<GrazingEventResponseDto> {
    return this.createGrazingEventUseCase.execute(farmId, user.orgId!, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List grazing events for a farm' })
  @ApiQuery({
    name: 'from',
    required: false,
    type: String,
    description: 'Filter by start date (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'to',
    required: false,
    type: String,
    description: 'Filter by end date (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['planned', 'active', 'done', 'canceled'],
    description: 'Filter by status',
  })
  async findAll(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Query() query: QueryGrazingEventsDto,
    @CurrentUser() user: JwtUser,
  ): Promise<GrazingEventResponseDto[]> {
    return this.listGrazingEventsUseCase.execute(farmId, user.orgId!, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a grazing event by ID' })
  async findOne(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtUser,
  ): Promise<GrazingEventResponseDto> {
    return this.getGrazingEventUseCase.execute(id, farmId, user.orgId!);
  }

  @Roles(...OPERATORS)
  @Patch(':id')
  @ApiOperation({
    summary: 'Update a grazing event',
    description:
      'Updates a grazing event. Validates resource availability when changing status to active.',
  })
  async update(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGrazingEventDto,
    @CurrentUser() user: JwtUser,
  ): Promise<GrazingEventResponseDto> {
    return this.updateGrazingEventUseCase.execute(id, farmId, user.orgId!, dto);
  }

  @Roles(...OPERATORS)
  @Post(':id/activate')
  @ApiOperation({
    summary: 'Activate a planned grazing event',
    description:
      'Activates a planned grazing event, validates paddock availability, ' +
      'calculates UGM per hectare, and updates paddock status. ' +
      'Ensures only one active event per paddock.',
  })
  async activate(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActivateGrazingEventDto,
    @CurrentUser() user: JwtUser,
  ): Promise<GrazingEventResponseDto> {
    return this.activateGrazingEventUseCase.execute(
      id,
      farmId,
      user.orgId!,
      dto,
    );
  }

  @Roles(...OPERATORS)
  @Post(':id/finish')
  @ApiOperation({
    summary: 'Finish an active grazing event',
    description:
      'Finishes an active grazing event at the given endAt (defaults to now), ' +
      'calculates duration (hours and days), updates paddock status with last ' +
      'grazed date, and sets rest period.',
  })
  async finish(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtUser,
    @Body() dto: FinishGrazingEventDto,
  ): Promise<GrazingEventResponseDto> {
    return this.finishGrazingEventUseCase.execute(id, farmId, user.orgId!, dto);
  }

  @Roles(...OPERATORS)
  @Delete(':id')
  @ApiOperation({ summary: 'Delete a grazing event (soft delete)' })
  async remove(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtUser,
  ): Promise<{ message: string }> {
    await this.deleteGrazingEventUseCase.execute(id, farmId, user.orgId!);
    return { message: 'Grazing event deleted successfully' };
  }
}
