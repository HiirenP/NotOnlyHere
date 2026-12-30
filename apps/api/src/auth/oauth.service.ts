import { createHash, randomBytes, randomUUID } from 'crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { IdentityProvider } from '@prisma/client';
import { LEGAL_DOC_VERSION, normalizeEmail, sanitizeReturnTo } from './auth.constants';
import { PrismaService } from '../prisma/prisma.service';
import { SessionService } from './session.service';

type GoogleTokenResponse = {
  access_token?: string;
  id_token?: string;
};

type GoogleUserInfo = {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
};

@Injectable()
export class OAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
  ) {}

  private parseProvider(provider: string): IdentityProvider {
    const normalized = provider.toUpperCase();
    if (normalized !== 'GOOGLE' && normalized !== 'APPLE') {
      throw new BadRequestException({ code: 'INVALID_PROVIDER', message: 'Unsupported provider.' });
    }
    return normalized as IdentityProvider;
  }

  isConfigured(provider: IdentityProvider) {
    if (provider === 'GOOGLE') {
      return Boolean(process.env.OAUTH_GOOGLE_CLIENT_ID && process.env.OAUTH_GOOGLE_CLIENT_SECRET);
    }
    return Boolean(process.env.OAUTH_APPLE_CLIENT_ID);
  }

  async start(providerName: string, returnTo: string | undefined, res: Response) {
    const provider = this.parseProvider(providerName);
    if (!this.isConfigured(provider)) {
      const webUrl = process.env.WEB_URL ?? 'http://localhost:3000';
      return res.redirect(`${webUrl}/login?error=oauth_not_configured`);
    }

    const state = randomBytes(24).toString('hex');
    const codeVerifier = randomBytes(32).toString('base64url');
    const stateHash = createHash('sha256').update(state).digest();

    await this.prisma.oAuthTransaction.create({
      data: {
        provider,
        stateHash,
        codeVerifier,
        returnTo: sanitizeReturnTo(returnTo),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    const apiUrl = process.env.API_URL ?? 'http://localhost:3001';
    const redirectUri = `${apiUrl}/api/v1/auth/oauth/${providerName.toLowerCase()}/callback`;

    if (provider === 'GOOGLE') {
      const params = new URLSearchParams({
        client_id: process.env.OAUTH_GOOGLE_CLIENT_ID!,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        code_challenge: createHash('sha256').update(codeVerifier).digest('base64url'),
        code_challenge_method: 'S256',
      });
      return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
    }

    const appleParams = new URLSearchParams({
      client_id: process.env.OAUTH_APPLE_CLIENT_ID!,
      redirect_uri: redirectUri,
      response_type: 'code',
      response_mode: 'form_post',
      scope: 'name email',
      state,
    });
    return res.redirect(`https://appleid.apple.com/auth/authorize?${appleParams}`);
  }

  async callback(
    providerName: string,
    code: string,
    state: string,
    res: Response,
    req?: Request,
  ) {
    const webUrl = process.env.WEB_URL ?? 'http://localhost:3000';
    if (!code || !state) {
      return res.redirect(`${webUrl}/login?error=oauth_failed`);
    }

    const provider = this.parseProvider(providerName);
    const stateHash = createHash('sha256').update(state).digest();
    const transaction = await this.prisma.oAuthTransaction.findFirst({
      where: {
        provider,
        stateHash,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (!transaction) {
      return res.redirect(`${webUrl}/login?error=oauth_state_invalid`);
    }

    await this.prisma.oAuthTransaction.update({
      where: { id: transaction.id },
      data: { consumedAt: new Date() },
    });

    if (provider !== 'GOOGLE') {
      return res.redirect(`${webUrl}/login?error=oauth_apple_keys_required`);
    }

    try {
      const profile = await this.exchangeGoogleCode(code, transaction.codeVerifier);
      if (!profile.sub || !profile.email) {
        return res.redirect(`${webUrl}/login?error=oauth_failed`);
      }
      const userId = await this.linkGoogleUser(profile);
      await this.sessions.createSession(userId, res, req);
      return res.redirect(`${webUrl}${sanitizeReturnTo(transaction.returnTo)}`);
    } catch {
      return res.redirect(`${webUrl}/login?error=oauth_failed`);
    }
  }

  private async exchangeGoogleCode(code: string, codeVerifier: string): Promise<GoogleUserInfo> {
    const apiUrl = process.env.API_URL ?? 'http://localhost:3001';
    const body = new URLSearchParams({
      code,
      client_id: process.env.OAUTH_GOOGLE_CLIENT_ID ?? '',
      client_secret: process.env.OAUTH_GOOGLE_CLIENT_SECRET ?? '',
      redirect_uri: `${apiUrl}/api/v1/auth/oauth/google/callback`,
      grant_type: 'authorization_code',
      code_verifier: codeVerifier,
    });
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
    });
    const tokens = (await tokenRes.json()) as GoogleTokenResponse;
    if (!tokenRes.ok || !tokens.access_token) {
      throw new Error('GOOGLE_TOKEN_EXCHANGE_FAILED');
    }
    const userRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { authorization: `Bearer ${tokens.access_token}` },
    });
    if (!userRes.ok) throw new Error('GOOGLE_USERINFO_FAILED');
    return (await userRes.json()) as GoogleUserInfo;
  }

  private async linkGoogleUser(profile: GoogleUserInfo) {
    const email = normalizeEmail(profile.email!);
    const existingIdentity = await this.prisma.userIdentity.findUnique({
      where: { provider_providerSubject: { provider: 'GOOGLE', providerSubject: profile.sub! } },
    });
    if (existingIdentity) {
      await this.prisma.userIdentity.update({
        where: { id: existingIdentity.id },
        data: { lastUsedAt: new Date() },
      });
      return existingIdentity.userId;
    }

    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    const now = new Date();
    if (existingUser) {
      await this.prisma.userIdentity.create({
        data: {
          id: randomUUID(),
          userId: existingUser.id,
          provider: 'GOOGLE',
          providerSubject: profile.sub!,
          providerEmail: email,
          providerEmailVerified: Boolean(profile.email_verified),
          linkedAt: now,
          lastUsedAt: now,
        },
      });
      return existingUser.id;
    }

    const username = await this.allocateUsername(email);
    const created = await this.prisma.user.create({
      data: {
        email,
        status: 'ACTIVE',
        emailVerifiedAt: now,
        activatedAt: now,
        ageAttestedAt: now,
        termsVersion: LEGAL_DOC_VERSION,
        privacyVersion: LEGAL_DOC_VERSION,
        communityGuidelinesVersion: LEGAL_DOC_VERSION,
        termsAcceptedAt: now,
        privacyAcceptedAt: now,
        communityGuidelinesAcceptedAt: now,
        profile: {
          create: {
            username,
            displayName: profile.name?.trim() || username,
          },
        },
        identities: {
          create: {
            id: randomUUID(),
            provider: 'GOOGLE',
            providerSubject: profile.sub!,
            providerEmail: email,
            providerEmailVerified: Boolean(profile.email_verified),
            linkedAt: now,
            lastUsedAt: now,
          },
        },
      },
    });
    return created.id;
  }

  private async allocateUsername(email: string) {
    const base = email.split('@')[0]?.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) || 'member';
    for (let i = 0; i < 20; i += 1) {
      const candidate = `${base}${i === 0 ? '' : i}`.slice(0, 30);
      if (candidate.length < 3) continue;
      const taken = await this.prisma.profile.findUnique({ where: { username: candidate } });
      if (!taken) return candidate;
    }
    return `member${randomBytes(3).toString('hex')}`;
  }
}
