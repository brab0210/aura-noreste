import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Profile, Strategy, VerifyCallback } from 'passport-google-oauth20';
import { OAuthProvider } from '../../users/entities/oauth-account.entity';

export interface OAuthProfilePayload {
  provider: OAuthProvider;
  providerId: string;
  email: string | null;
  emailVerified: boolean;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
}

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(configService: ConfigService) {
    super({
      clientID:
        configService.get<string>('GOOGLE_CLIENT_ID') || 'DISABLED_IN_DEV',
      clientSecret:
        configService.get<string>('GOOGLE_CLIENT_SECRET') || 'DISABLED_IN_DEV',
      callbackURL: configService.get<string>(
        'GOOGLE_CALLBACK_URL',
        'http://localhost:3000/api/v1/auth/google/callback',
      ),
      scope: ['email', 'profile'],
    });
  }

  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
    done: VerifyCallback,
  ): void {
    const primaryEmail = profile.emails?.[0];
    const payload: OAuthProfilePayload = {
      provider: OAuthProvider.GOOGLE,
      providerId: profile.id,
      email: primaryEmail?.value ?? null,
      emailVerified: Boolean(primaryEmail?.verified ?? true),
      firstName: profile.name?.givenName ?? null,
      lastName: profile.name?.familyName ?? null,
      avatarUrl: profile.photos?.[0]?.value ?? null,
    };

    done(null, payload);
  }
}
