import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import {
  ForgotPasswordDto,
  ResetPasswordDto,
  SendPhoneOtpDto,
  VerifyEmailDto,
  VerifyPhoneOtpDto,
} from './dto/auth-tokens.dto';
import { ChangeEmailDto, ChangePasswordDto } from './dto/account.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CurrentUser } from './decorators/current-user.decorator';
import type { AuthUserPayload } from './decorators/current-user.decorator';
import { UsersService } from '../users/users.service';
import { OAuthProfilePayload } from './strategies/google.strategy';

const REFRESH_COOKIE_NAME = 'refresh_token';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
    private readonly configService: ConfigService,
  ) {}

  private setRefreshCookie(res: Response, token: string, expiresAt: Date) {
    const isProd = this.configService.get<string>('NODE_ENV') === 'production';
    res.cookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/api/v1/auth',
      expires: expiresAt,
    });
  }

  private clearRefreshCookie(res: Response) {
    const isProd = this.configService.get<string>('NODE_ENV') === 'production';
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/api/v1/auth',
    });
  }

  private getSessionMeta(req: Request) {
    return {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    };
  }

  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Registrar nueva cuenta con email y contraseña' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('verify-email')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verificar dirección de email con token' })
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto.token);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: 'Iniciar sesión local y emitir JWT + cookie refresh',
  })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { auth, rawRefreshToken, expiresAt } = await this.authService.login(
      dto,
      this.getSessionMeta(req),
    );
    this.setRefreshCookie(res, rawRefreshToken, expiresAt);
    return auth;
  }

  @Post('refresh')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Rotar refresh token (cookie httpOnly) y emitir nuevo access token',
  })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawToken =
      (req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined) ?? '';
    try {
      const { auth, rawRefreshToken, expiresAt } =
        await this.authService.refresh(rawToken, this.getSessionMeta(req));
      this.setRefreshCookie(res, rawRefreshToken, expiresAt);
      return auth;
    } catch (error) {
      this.clearRefreshCookie(res);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cerrar sesión y revocar refresh token' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    await this.authService.logout(rawToken);
    this.clearRefreshCookie(res);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener perfil del usuario autenticado' })
  me(@CurrentUser() user: AuthUserPayload) {
    return this.usersService.getSafeProfile(user.id);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Solicitar token de recuperación de contraseña' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto.email);
  }

  @Post('reset-password')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Restablecer contraseña mediante token' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto.token, dto.newPassword);
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Cambiar contraseña (exige la actual)' })
  changePassword(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(
      user.id,
      dto.currentPassword,
      dto.newPassword,
    );
  }

  @Post('change-email')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Cambiar email (exige contraseña; reverifica con token mock en dev)',
  })
  changeEmail(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: ChangeEmailDto,
  ) {
    return this.authService.changeEmail(
      user.id,
      dto.newEmail,
      dto.currentPassword,
    );
  }

  @Post('phone/send-otp')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @ApiOperation({
    summary: 'Enviar código OTP de verificación de teléfono (mock en dev)',
  })
  sendPhoneOtp(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: SendPhoneOtpDto,
  ) {
    return this.authService.sendPhoneOtp(user.id, dto.phone);
  }

  @Post('phone/verify-otp')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Validar código OTP de teléfono' })
  verifyPhoneOtp(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: VerifyPhoneOtpDto,
  ) {
    return this.authService.verifyPhoneOtp(user.id, dto.code);
  }

  @Get('google')
  @UseGuards(AuthGuard('google'))
  @ApiOperation({ summary: 'Iniciar autenticación OAuth 2.0 con Google' })
  googleAuth() {
    if (!this.configService.get<string>('GOOGLE_CLIENT_ID')) {
      throw new ServiceUnavailableException(
        'Google OAuth no está configurado en este entorno.',
      );
    }
  }

  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  @ApiOperation({ summary: 'Callback OAuth 2.0 de Google' })
  async googleCallback(@Req() req: Request, @Res() res: Response) {
    return this.finishOAuthRedirect(req, res);
  }

  @Get('github')
  @UseGuards(AuthGuard('github'))
  @ApiOperation({ summary: 'Iniciar autenticación OAuth 2.0 con GitHub' })
  githubAuth() {
    if (!this.configService.get<string>('GITHUB_CLIENT_ID')) {
      throw new ServiceUnavailableException(
        'GitHub OAuth no está configurado en este entorno.',
      );
    }
  }

  @Get('github/callback')
  @UseGuards(AuthGuard('github'))
  @ApiOperation({ summary: 'Callback OAuth 2.0 de GitHub' })
  async githubCallback(@Req() req: Request, @Res() res: Response) {
    return this.finishOAuthRedirect(req, res);
  }

  private async finishOAuthRedirect(req: Request, res: Response) {
    const frontendUrl = this.configService
      .get<string>('FRONTEND_URL', 'http://localhost:4200')
      .split(',')[0]
      .trim();

    try {
      const payload = req.user as OAuthProfilePayload;
      const { rawRefreshToken, expiresAt, needsOnboarding } =
        await this.authService.handleOAuthLogin(
          payload,
          this.getSessionMeta(req),
        );
      this.setRefreshCookie(res, rawRefreshToken, expiresAt);
      const target = needsOnboarding ? 'onboarding' : 'success';
      return res.redirect(`${frontendUrl}/oauth/callback?status=${target}`);
    } catch {
      return res.redirect(`${frontendUrl}/login?error=oauth_failed`);
    }
  }
}
