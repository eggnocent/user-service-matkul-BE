import { Module } from '@nestjs/common';
import { ProductsModule } from './products/products.module.js';
import { UsersClientModule } from './users-client/users-client.module.js';

@Module({
  imports: [UsersClientModule, ProductsModule],
})
export class AppModule {}
