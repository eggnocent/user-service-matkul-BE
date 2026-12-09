import { Module } from '@nestjs/common';
import { UsersClientService } from './users-client.service.js';

@Module({
  providers: [UsersClientService],
  exports: [UsersClientService],
})
export class UsersClientModule {}
