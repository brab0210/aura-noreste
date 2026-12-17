import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { IsNull, Repository } from 'typeorm';
import { User, UserRole } from '../users/entities/user.entity';
import { OAuthAccount } from '../users/entities/oauth-account.entity';
import { UsersService, SafeUserProfile } from '../users/users.service';
import { RefreshToken } from './entities/refresh-token.entity';
import {
  VerificationToken,
  VerificationType,
} from './entities/verification-token.entity';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { OAuthProfilePayload } from './strategies/google.strategy';
import { PHONE_VERIFICATION_PROVIDER } from './providers/phone-verification.provider';
import type { PhoneVerificationProvider } from './providers/phone-verification.provider';

export interface SessionMeta {
  userAgent?: string;
  ipAddress?: string;
}

export interface AuthResponse {
  accessToken: string;
  user: SafeUserProfile;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly saltRounds = 10;

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(OAuthAccount)
    private readonly oauthRepo: Repository<OAuthAccount>,
    @InjectRepository(RefreshToken)
    private readonly refreshRepo: Repository<RefreshToken>,
    @InjectRepository(VerificationToken)
    private readonly verificationRepo: Repository<VerificationToken>,
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @Inject(PHONE_VERIFICATION_PROVIDER)
    private readonly phoneProvider: PhoneVerificationProvider,
  ) {}

  private hashToken(raw: string): string {
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  private generateRandomToken(bytes = 32): string {
    return crypto.randomBytes(bytes).toString('hex');
  }

  private isProduction(): boolean {
    return this.configService.get<string>('NODE_ENV') === 'production';
  }

  private getInactivityLimitMs(): number {
    const hours = Number(
      this.configService.get<string>('INACTIVITY_TTL_HOURS', '48'),
    );
    return (Number.isFinite(hours) && hours > 0 ? hours : 48) * 60 * 60 * 1000;
  }

  private signAccessToken(user: User): string {
    return this.jwtService.sign({
      sub: user.id,
      email: user.email,
      role: user.role,
    });
  }

  private async issueRefreshToken(
    user: User,
    keepSignedIn: boolean,
    meta: SessionMeta,
  ): Promise<{ rawRefreshToken: string; expiresAt: Date }> {
    const rawRefreshToken = this.generateRandomToken(40);
    const now = new Date();
    const ttlDays = keepSignedIn ? 7 : 1;
    const expiresAt = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000);

    const record = this.refreshRepo.create({
      tokenHash: this.hashToken(rawRefreshToken),
      keepSignedIn,
      expiresAt,
      lastActivityAt: now,
      userAgent: meta.userAgent ?? null,
      ipAddress: meta.ipAddress ?? null,
      userId: user.id,
    });

    await this.refreshRepo.save(record);
    return { rawRefreshToken, expiresAt };
  }

  async register(dto: RegisterDto) {
    const normalizedEmail = dto.email.toLowerCase().trim();
    const existing = await this.userRepo.findOne({
      where: { email: normalizedEmail },
    });

    if (existing) {
      throw new ConflictException(
        'Ya existe una cuenta registrada con ese email.',
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, this.saltRounds);
    const user = this.userRepo.create({
      email: normalizedEmail,
      passwordHash,
      firstName: dto.firstName?.trim() || null,
      lastName: dto.lastName?.trim() || null,
      role: UserRole.CUSTOMER,
      isEmailVerified: false,
      needsOnboarding: false,
    });

    const savedUser = await this.userRepo.save(user);

    const rawToken = this.generateRandomToken(24);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await this.verificationRepo.save(
      this.verificationRepo.create({
        type: VerificationType.EMAIL_VERIFICATION,
        tokenHash: this.hashToken(rawToken),
        target: normalizedEmail,
        expiresAt,
        userId: savedUser.id,
      }),
    );

    this.logger.log(
      `[EMAIL VERIFICATION] Token generado para ${normalizedEmail}: ${rawToken}`,
    );

    return {
      message:
        'Cuenta creada. Revisá tu correo electrónico para verificar la dirección.',
      ...(!this.isProduction() ? { devVerificationToken: rawToken } : {}),
    };
  }

  async verifyEmail(rawToken: string) {
    const tokenHash = this.hashToken(rawToken);
    const record = await this.verificationRepo.findOne({
      where: {
        type: VerificationType.EMAIL_VERIFICATION,
        tokenHash,
        usedAt: IsNull(),
      },
      relations: { user: true },
    });

    if (!record || record.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException(
        'El token de verificación es inválido o expiró.',
      );
    }

    record.usedAt = new Date();
    await this.verificationRepo.save(record);

    await this.userRepo.update(record.userId, { isEmailVerified: true });

    return { message: 'Email verificado correctamente.' };
  }

  async login(
    dto: LoginDto,
    meta: SessionMeta,
  ): Promise<{ auth: AuthResponse; rawRefreshToken: string; expiresAt: Date }> {
    const normalizedEmail = dto.email.toLowerCase().trim();
    const user = await this.userRepo.findOne({
      where: { email: normalizedEmail },
    });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Credenciales inválidas.');
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      throw new UnauthorizedException('Credenciales inválidas.');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('La cuenta se encuentra deshabilitada.');
    }

    const now = new Date();
    await this.userRepo.update(user.id, { lastActivityAt: now });

    const accessToken = this.signAccessToken(user);
    const { rawRefreshToken, expiresAt } = await this.issueRefreshToken(
      user,
      Boolean(dto.keepSignedIn),
      meta,
    );
    const profile = await this.usersService.getSafeProfile(user.id);

    return {
      auth: { accessToken, user: profile },
      rawRefreshToken,
      expiresAt,
    };
  }

  async refresh(
    rawRefreshToken: string,
    meta: SessionMeta,
  ): Promise<{ auth: AuthResponse; rawRefreshToken: string; expiresAt: Date }> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token faltante.');
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const existing = await this.refreshRepo.findOne({
      where: { tokenHash },
      relations: { user: true },
    });

    if (
      !existing ||
      existing.revokedAt ||
      !existing.user ||
      !existing.user.isActive
    ) {
      throw new UnauthorizedException('Sesión inválida o revocada.');
    }

    const now = new Date();
    if (existing.expiresAt.getTime() <= now.getTime()) {
      existing.revokedAt = now;
      await this.refreshRepo.save(existing);
      throw new UnauthorizedException('La sesión expiró.');
    }

    // Política de inactividad de 48h
    const inactivityMs = now.getTime() - existing.lastActivityAt.getTime();
    if (inactivityMs > this.getInactivityLimitMs()) {
      existing.revokedAt = now;
      await this.refreshRepo.save(existing);
      throw new UnauthorizedException(
        'Sesión cerrada por superar 48 horas de inactividad.',
      );
    }

    // Rotar refresh token
    existing.revokedAt = now;
    await this.refreshRepo.save(existing);

    await this.userRepo.update(existing.user.id, { lastActivityAt: now });

    const accessToken = this.signAccessToken(existing.user);
    const rotated = await this.issueRefreshToken(
      existing.user,
      existing.keepSignedIn,
      meta,
    );
    const profile = await this.usersService.getSafeProfile(existing.user.id);

    return {
      auth: { accessToken, user: profile },
      rawRefreshToken: rotated.rawRefreshToken,
      expiresAt: rotated.expiresAt,
    };
  }

  async logout(rawRefreshToken?: string): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = this.hashToken(rawRefreshToken);
    await this.refreshRepo.update(
      { tokenHash, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  async forgotPassword(email: string) {
    const normalizedEmail = email.toLowerCase().trim();
    const user = await this.userRepo.findOne({
      where: { email: normalizedEmail },
    });

    // Respuesta neutra para no enumerar cuentas existentes
    if (!user) {
      return {
        message:
          'Si el correo existe en Aura Noreste, enviaremos instrucciones para restablecer la contraseña.',
      };
    }

    const rawToken = this.generateRandomToken(24);
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hora
    await this.verificationRepo.save(
      this.verificationRepo.create({
        type: VerificationType.PASSWORD_RESET,
        tokenHash: this.hashToken(rawToken),
        target: normalizedEmail,
        expiresAt,
        userId: user.id,
      }),
    );

    this.logger.log(
      `[PASSWORD RESET] Token generado para ${normalizedEmail}: ${rawToken}`,
    );

    return {
      message:
        'Si el correo existe en Aura Noreste, enviaremos instrucciones para restablecer la contraseña.',
      ...(!this.isProduction() ? { devResetToken: rawToken } : {}),
    };
  }

  async resetPassword(rawToken: string, newPassword: string) {
    const tokenHash = this.hashToken(rawToken);
    const record = await this.verificationRepo.findOne({
      where: {
        type: VerificationType.PASSWORD_RESET,
        tokenHash,
        usedAt: IsNull(),
      },
    });

    if (!record || record.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException(
        'El token de restablecimiento es inválido o expiró.',
      );
    }

    const passwordHash = await bcrypt.hash(newPassword, this.saltRounds);
    await this.userRepo.update(record.userId, { passwordHash });

    record.usedAt = new Date();
    await this.verificationRepo.save(record);

    // Revocar todas las sesiones activas tras cambio de contraseña
    await this.refreshRepo.update(
      { userId: record.userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );

    return { message: 'Contraseña actualizada correctamente.' };
  }

  private async assertCurrentPassword(userId: string, password: string) {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Usuario no encontrado');
    if (!user.passwordHash) {
      throw new BadRequestException(
        'Tu cuenta usa un proveedor externo y no tiene contraseña propia.',
      );
    }
    if (!(await bcrypt.compare(password, user.passwordHash))) {
      throw new BadRequestException('La contraseña actual es incorrecta.');
    }
    return user;
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    await this.assertCurrentPassword(userId, currentPassword);
    if (currentPassword === newPassword) {
      throw new BadRequestException(
        'La nueva contraseña debe ser distinta de la actual.',
      );
    }
    const passwordHash = await bcrypt.hash(newPassword, this.saltRounds);
    await this.userRepo.update(userId, { passwordHash });
    // Cierra las demás sesiones; la actual sigue con su access token hasta que expire.
    await this.refreshRepo.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    return {
      message:
        'Contraseña actualizada. Vas a tener que iniciar sesión de nuevo en otros dispositivos.',
    };
  }

  async changeEmail(userId: string, newEmail: string, currentPassword: string) {
    const user = await this.assertCurrentPassword(userId, currentPassword);
    const normalized = newEmail.toLowerCase().trim();
    if (normalized === user.email) {
      throw new BadRequestException('Ese ya es tu email actual.');
    }
    const taken = await this.userRepo.findOne({ where: { email: normalized } });
    if (taken) {
      throw new ConflictException('Ya existe una cuenta con ese email.');
    }

    await this.userRepo.update(userId, {
      email: normalized,
      isEmailVerified: false,
    });
    await this.verificationRepo.update(
      {
        userId,
        type: VerificationType.EMAIL_VERIFICATION,
        usedAt: IsNull(),
      },
      { usedAt: new Date() },
    );

    const rawToken = this.generateRandomToken(24);
    await this.verificationRepo.save(
      this.verificationRepo.create({
        type: VerificationType.EMAIL_VERIFICATION,
        tokenHash: this.hashToken(rawToken),
        target: normalized,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        userId,
      }),
    );
    this.logger.log(
      `[EMAIL VERIFICATION] Token generado para ${normalized}: ${rawToken}`,
    );

    return {
      message: 'Email actualizado. Verificá la nueva dirección.',
      ...(!this.isProduction() ? { devVerificationToken: rawToken } : {}),
    };
  }

  async handleOAuthLogin(
    payload: OAuthProfilePayload,
    meta: SessionMeta,
  ): Promise<{
    rawRefreshToken: string;
    expiresAt: Date;
    needsOnboarding: boolean;
  }> {
    let oauthAccount = await this.oauthRepo.findOne({
      where: {
        provider: payload.provider,
        providerId: payload.providerId,
      },
      relations: { user: true },
    });

    let user: User | null = oauthAccount?.user ?? null;

    if (!user) {
      if (!payload.email || !payload.emailVerified) {
        throw new BadRequestException(
          'El proveedor OAuth no entregó un correo electrónico verificable.',
        );
      }

      const normalizedEmail = payload.email.toLowerCase().trim();
      user = await this.userRepo.findOne({ where: { email: normalizedEmail } });

      if (!user) {
        user = await this.userRepo.save(
          this.userRepo.create({
            email: normalizedEmail,
            firstName: payload.firstName,
            lastName: payload.lastName,
            avatarUrl: payload.avatarUrl,
            isEmailVerified: true,
            needsOnboarding: true,
            role: UserRole.CUSTOMER,
          }),
        );
      } else if (!user.avatarUrl && payload.avatarUrl) {
        user.avatarUrl = payload.avatarUrl;
        await this.userRepo.save(user);
      }

      oauthAccount = await this.oauthRepo.save(
        this.oauthRepo.create({
          provider: payload.provider,
          providerId: payload.providerId,
          providerEmail: normalizedEmail,
          userId: user.id,
        }),
      );
    }

    await this.userRepo.update(user.id, { lastActivityAt: new Date() });
    const { rawRefreshToken, expiresAt } = await this.issueRefreshToken(
      user,
      true,
      meta,
    );

    return {
      rawRefreshToken,
      expiresAt,
      needsOnboarding: user.needsOnboarding,
    };
  }

  async sendPhoneOtp(userId: string, phone: string) {
    const cleanPhone = phone.trim();
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado.');
    }

    user.phone = cleanPhone;
    user.isPhoneVerified = false;
    await this.userRepo.save(user);

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutos

    await this.verificationRepo.save(
      this.verificationRepo.create({
        type: VerificationType.PHONE_OTP,
        tokenHash: this.hashToken(code),
        target: cleanPhone,
        expiresAt,
        userId,
      }),
    );

    const result = await this.phoneProvider.sendOtp(cleanPhone, code);

    return {
      message: 'Código de verificación enviado.',
      channel: result.channel,
      ...(!this.isProduction() ? { devOtpCode: code } : {}),
    };
  }

  async verifyPhoneOtp(userId: string, code: string) {
    const latest = await this.verificationRepo.findOne({
      where: {
        userId,
        type: VerificationType.PHONE_OTP,
        usedAt: IsNull(),
      },
      order: { createdAt: 'DESC' },
    });

    if (!latest || latest.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('No hay un código vigente para verificar.');
    }

    if (latest.attempts >= 5) {
      throw new BadRequestException(
        'Se superó el máximo de intentos. Solicitá un nuevo código.',
      );
    }

    if (latest.tokenHash !== this.hashToken(code)) {
      latest.attempts += 1;
      await this.verificationRepo.save(latest);
      throw new BadRequestException('Código incorrecto.');
    }

    latest.usedAt = new Date();
    await this.verificationRepo.save(latest);

    await this.userRepo.update(userId, { isPhoneVerified: true });

    return { message: 'Teléfono verificado correctamente.' };
  }
}
