import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { StringValue } from 'ms';
import { UsersModule } from '../users/users.module';
import { RefreshToken } from './entities/refresh-token.entity';
import { VerificationToken } from './entities/verification-token.entity';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { GoogleStrategy } from './strategies/google.strategy';
import { GithubStrategy } from './strategies/github.strategy';
import {
  MockPhoneVerificationProvider,
  PHONE_VERIFICATION_PROVIDER,
} from './providers/phone-verification.provider';

@Module({
  imports: [
    UsersModule,
    PassportModule.register({ session: false }),
    TypeOrmModule.forFeature([RefreshToken, VerificationToken]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>(
          'JWT_ACCESS_SECRET',
          'aura-noreste-dev-access-secret',
        ),
        signOptions: {
          expiresIn: configService.get<string>(
            'JWT_ACCESS_TTL',
            '15m',
          ) as StringValue,
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtStrategy,
    GoogleStrategy,
    GithubStrategy,
    {
      provide: PHONE_VERIFICATION_PROVIDER,
      useClass: MockPhoneVerificationProvider,
    },
  ],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
