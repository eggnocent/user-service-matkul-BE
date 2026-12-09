import { Module } from '@nestjs/common';
import { UsersClientModule } from '../users-client/users-client.module.js';
import { ProductsController } from './products.controller.js';
import { ProductsService } from './products.service.js';

@Module({
  imports: [UsersClientModule],
  controllers: [ProductsController],
  providers: [ProductsService],
})
export class ProductsModule {}
