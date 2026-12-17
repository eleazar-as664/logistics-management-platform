import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../auth/authenticated-user.js';
import { CurrentUser } from '../../auth/current-user.decorator.js';
import { Roles } from '../../auth/roles.decorator.js';
import { Role } from '../../common/role.js';
import { DeliveriesService } from '../application/deliveries.service.js';
import type { DeliveryRecord } from '../domain/deliveries.repository.js';
import {
  AssignDeliveryDto,
  CreateDeliveryDto,
  ListDeliveriesQuery,
  TransitionDto,
} from './deliveries.dto.js';

@Controller('deliveries')
export class DeliveriesController {
  constructor(private readonly deliveries: DeliveriesService) {}

  @Get()
  list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: ListDeliveriesQuery,
  ): Promise<DeliveryRecord[]> {
    return this.deliveries.list(actor, query);
  }

  @Get(':id')
  get(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DeliveryRecord> {
    return this.deliveries.get(actor, id);
  }

  @Post()
  @Roles(Role.COORDINATOR)
  create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: CreateDeliveryDto,
  ): Promise<DeliveryRecord> {
    return this.deliveries.create(actor, body);
  }

  @Post(':id/assign')
  @Roles(Role.COORDINATOR)
  @HttpCode(HttpStatus.OK)
  assign(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AssignDeliveryDto,
  ): Promise<DeliveryRecord> {
    return this.deliveries.assign(actor, id, body.driverId, body.version);
  }

  @Post(':id/start')
  @Roles(Role.DRIVER)
  @HttpCode(HttpStatus.OK)
  start(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: TransitionDto,
  ): Promise<DeliveryRecord> {
    return this.deliveries.start(actor, id, body.version);
  }

  @Post(':id/deliver')
  @Roles(Role.DRIVER)
  @HttpCode(HttpStatus.OK)
  deliver(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: TransitionDto,
  ): Promise<DeliveryRecord> {
    return this.deliveries.deliver(actor, id, body.version);
  }
}
