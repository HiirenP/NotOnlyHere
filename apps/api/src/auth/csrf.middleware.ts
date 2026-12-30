import { ForbiddenException, Injectable, NestMiddleware } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { ACCESS_COOKIE, CSRF_COOKIE } from './session.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const EXEMPT_PATHS = [
  '/api/v1/auth/login',
  '/api/v1/auth/register',
  '/api/v1/auth/forgot-password',
  '/api/v1/auth/password/forgot',
  '/api/v1/auth/reset-password',
  '/api/v1/auth/password/reset',
  '/api/v1/auth/verify-email',
  '/api/v1/auth/email/verify',
  '/api/v1/auth/resend-verification',
  '/api/v1/auth/email/resend',
  '/api/v1/auth/dev-session',
  '/api/v1/payments/stripe/webhook',
];

function isExempt(path: string) {
  return EXEMPT_PATHS.includes(path) || path.startsWith('/api/v1/auth/oauth/');
}

function tokensMatch(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

@Injectable()
export class CsrfMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction) {
    if (SAFE_METHODS.has(req.method.toUpperCase())) {
      next();
      return;
    }

    const path = req.originalUrl.split('?')[0] ?? req.path;
    if (isExempt(path)) {
      next();
      return;
    }

    const access = req.cookies?.[ACCESS_COOKIE];
    if (!access) {
      next();
      return;
    }

    const cookieToken = req.cookies?.[CSRF_COOKIE];
    const headerToken = (req.headers['x-csrf-token'] as string | undefined)?.trim();
    if (!cookieToken || !headerToken || !tokensMatch(cookieToken, headerToken)) {
      throw new ForbiddenException({ code: 'CSRF_REJECTED', message: 'Invalid CSRF token.' });
    }

    next();
  }
}
