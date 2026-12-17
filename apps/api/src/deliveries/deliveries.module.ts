import { Module } from '@nestjs/common';
import { BranchesModule } from '../branches/branches.module.js';
import { UsersModule } from '../users/users.module.js';
import { DeliveriesService } from './application/deliveries.service.js';
import { DELIVERIES_REPOSITORY } from './domain/deliveries.repository.js';
import { DeliveriesController } from './http/deliveries.controller.js';
import { PrismaDeliveriesRepository } from './infrastructure/prisma-deliveries.repository.js';

@Module({
  imports: [UsersModule, BranchesModule],
  controllers: [DeliveriesController],
  providers: [
    DeliveriesService,
    { provide: DELIVERIES_REPOSITORY, useClass: PrismaDeliveriesRepository },
  ],
})
export class DeliveriesModule {}
