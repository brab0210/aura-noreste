import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { OAuthAccount } from './entities/oauth-account.entity';
import { Address } from './entities/address.entity';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { StorageService } from '../admin/storage.service';

@Module({
  imports: [TypeOrmModule.forFeature([User, OAuthAccount, Address])],
  controllers: [UsersController],
  providers: [UsersService, StorageService],
  exports: [UsersService, TypeOrmModule],
})
export class UsersModule {}
