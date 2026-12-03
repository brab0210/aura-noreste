jest.mock('@nestjs/config', () => ({
  ConfigService: class {},
}));
jest.mock('@nestjs/jwt', () => ({
  JwtService: class {},
}));
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => {},
}));

import { UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { AuthService } from './auth.service';
import { RolesGuard } from './guards/roles.guard';
import { UserRole } from '../users/entities/user.entity';

describe('AuthService & RolesGuard', () => {
  let authService: AuthService;
  let userRepo: Record<string, jest.Mock>;
  let oauthRepo: Record<string, jest.Mock>;
  let refreshRepo: Record<string, jest.Mock>;
  let verificationRepo: Record<string, jest.Mock>;
  let usersService: Record<string, jest.Mock>;
  let jwtService: Record<string, jest.Mock>;
  let configService: { get: jest.Mock };
  let phoneProvider: { sendOtp: jest.Mock };

  beforeEach(() => {
    userRepo = {
      findOne: jest.fn(),
      create: jest.fn((v: unknown) => v),
      save: jest.fn((v: Record<string, unknown>) =>
        Promise.resolve({ id: 'user-1', ...v }),
      ),
      update: jest.fn(() => Promise.resolve({ affected: 1 })),
    };
    oauthRepo = {
      findOne: jest.fn(),
      create: jest.fn((v: unknown) => v),
      save: jest.fn((v: unknown) => Promise.resolve(v)),
    };
    refreshRepo = {
      findOne: jest.fn(),
      create: jest.fn((v: unknown) => v),
      save: jest.fn((v: unknown) => Promise.resolve(v)),
      update: jest.fn(() => Promise.resolve({ affected: 1 })),
    };
    verificationRepo = {
      findOne: jest.fn(),
      create: jest.fn((v: unknown) => v),
      save: jest.fn((v: unknown) => Promise.resolve(v)),
    };
    usersService = {
      getSafeProfile: jest.fn((id: string) =>
        Promise.resolve({
          id,
          email: 'lucia@auranoreste.com.ar',
          role: UserRole.CUSTOMER,
        }),
      ),
    };
    jwtService = {
      sign: jest.fn(() => 'signed.jwt.token'),
    };
    configService = {
      get: jest.fn((key: string, defaultValue?: string) => {
        if (key === 'INACTIVITY_TTL_HOURS') return '48';
        if (key === 'NODE_ENV') return 'test';
        return defaultValue;
      }),
    };
    phoneProvider = {
      sendOtp: jest.fn(() =>
        Promise.resolve({ delivered: true, channel: 'mock-sms' }),
      ),
    };

    authService = new AuthService(
      userRepo as never,
      oauthRepo as never,
      refreshRepo as never,
      verificationRepo as never,
      usersService as never,
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
      phoneProvider,
    );
  });

  it('debe autenticar un usuario con credenciales válidas y emitir access + refresh token', async () => {
    const passwordHash = await bcrypt.hash('Clave1234', 4);
    userRepo.findOne.mockResolvedValue({
      id: 'user-1',
      email: 'lucia@auranoreste.com.ar',
      passwordHash,
      role: UserRole.CUSTOMER,
      isActive: true,
    });

    const result = await authService.login(
      {
        email: 'lucia@auranoreste.com.ar',
        password: 'Clave1234',
        keepSignedIn: true,
      },
      {},
    );

    expect(result.auth.accessToken).toBe('signed.jwt.token');
    expect(result.rawRefreshToken).toBeDefined();
    expect(refreshRepo.save).toHaveBeenCalled();
  });

  it('debe rechazar refresh token si superó 48 horas de inactividad', async () => {
    const raw = 'expired-by-inactivity-token';
    const tokenHash = crypto.createHash('sha256').update(raw).digest('hex');
    const fiftyHoursAgo = new Date(Date.now() - 50 * 60 * 60 * 1000);
    const future = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);

    refreshRepo.findOne.mockResolvedValue({
      id: 'rt-1',
      tokenHash,
      keepSignedIn: true,
      expiresAt: future,
      lastActivityAt: fiftyHoursAgo,
      revokedAt: null,
      user: {
        id: 'user-1',
        email: 'a@b.com',
        role: UserRole.CUSTOMER,
        isActive: true,
      },
    });

    await expect(authService.refresh(raw, {})).rejects.toThrow(
      UnauthorizedException,
    );
    expect(refreshRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ revokedAt: expect.any(Date) as Date }),
    );
  });

  it('debe rotar el refresh token cuando hay actividad reciente dentro de 48h', async () => {
    const raw = 'active-refresh-token';
    const tokenHash = crypto.createHash('sha256').update(raw).digest('hex');
    const tenHoursAgo = new Date(Date.now() - 10 * 60 * 60 * 1000);
    const future = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);

    refreshRepo.findOne.mockResolvedValue({
      id: 'rt-1',
      tokenHash,
      keepSignedIn: true,
      expiresAt: future,
      lastActivityAt: tenHoursAgo,
      revokedAt: null,
      user: {
        id: 'user-1',
        email: 'a@b.com',
        role: UserRole.CUSTOMER,
        isActive: true,
      },
    });

    const result = await authService.refresh(raw, {});
    expect(result.auth.accessToken).toBe('signed.jwt.token');
    expect(result.rawRefreshToken).not.toBe(raw);
    expect(refreshRepo.save).toHaveBeenCalledTimes(2);
  });

  it('RolesGuard debe bloquear acceso cuando el rol no coincide y permitir ADMIN', () => {
    const reflector = new Reflector();
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockReturnValue([UserRole.ADMIN]);
    const guard = new RolesGuard(reflector);

    const makeCtx = (role: UserRole) =>
      ({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ user: { id: 'u1', role } }),
        }),
      }) as never;

    expect(guard.canActivate(makeCtx(UserRole.ADMIN))).toBe(true);
    expect(() => guard.canActivate(makeCtx(UserRole.CUSTOMER))).toThrow(
      ForbiddenException,
    );
  });
});
