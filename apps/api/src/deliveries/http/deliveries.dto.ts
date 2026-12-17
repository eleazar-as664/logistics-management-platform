import { Type } from 'class-transformer';
import {
  IsDate,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';
import { DELIVERY_STATUSES, type DeliveryStatus } from '../domain/delivery-state-machine.js';

export class CreateDeliveryDto {
  @IsUUID()
  originBranchId!: string;

  @IsString()
  @Length(1, 200)
  recipientName!: string;

  @IsString()
  @Length(1, 500)
  destinationAddress!: string;

  @Type(() => Date)
  @IsDate()
  promisedAt!: Date;
}

/** Every state change carries the version the client read (optimistic locking, ADR 0003). */
export class TransitionDto {
  @IsInt()
  @Min(0)
  version!: number;
}

export class AssignDeliveryDto extends TransitionDto {
  @IsUUID()
  driverId!: string;
}

export class ListDeliveriesQuery {
  @IsOptional()
  @IsIn(DELIVERY_STATUSES)
  status?: DeliveryStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 50;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset: number = 0;
}
