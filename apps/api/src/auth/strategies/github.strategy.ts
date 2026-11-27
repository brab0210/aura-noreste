import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Profile, Strategy } from 'passport-github2';
import { OAuthProvider } from '../../users/entities/oauth-account.entity';
import { OAuthProfilePayload } from './google.strategy';

@Injectable()
export class GithubStrategy extends PassportStrategy(Strategy, 'github') {
  constructor(configService: ConfigService) {
    super({
      clientID:
        configService.get<string>('GITHUB_CLIENT_ID') || 'DISABLED_IN_DEV',
      clientSecret:
        configService.get<string>('GITHUB_CLIENT_SECRET') || 'DISABLED_IN_DEV',
      callbackURL: configService.get<string>(
        'GITHUB_CALLBACK_URL',
        'http://localhost:3000/api/v1/auth/github/callback',
      ),
      scope: ['user:email'],
    });
  }

  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
    done: (err: Error | null, user?: OAuthProfilePayload) => void,
  ): void {
    const primaryEmail = profile.emails?.[0];
    const displayNameParts = (profile.displayName || '').trim().split(/\s+/);

    const payload: OAuthProfilePayload = {
      provider: OAuthProvider.GITHUB,
      providerId: profile.id,
      email: primaryEmail?.value ?? null,
      emailVerified: Boolean(primaryEmail?.value),
      firstName: displayNameParts[0] || profile.username || null,
      lastName:
        displayNameParts.length > 1
          ? displayNameParts.slice(1).join(' ')
          : null,
      avatarUrl: profile.photos?.[0]?.value ?? null,
    };

    done(null, payload);
  }
}
