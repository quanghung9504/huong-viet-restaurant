import crypto from 'crypto';
import jwt from 'jsonwebtoken';

const rawSecret = process.env.JWT_SECRET;
if (process.env.NODE_ENV === 'production' && (!rawSecret || rawSecret.includes('fallback') || rawSecret.length < 32)) {
  throw new Error(
    'LỖI BẢO MẬT CRITICAL: Bắt buộc phải cung cấp JWT_SECRET bí mật an toàn (ít nhất 32 ký tự) khi chạy trong môi trường Production.'
  );
}

const JWT_SECRET = rawSecret || 'fallback_jwt_secret_huongviet_2026_dev_only';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1d';

const revokedTokenJtis = new Map<string, number>();

export function revokeTokenJti(jti?: string, expEpochSeconds?: number) {
  if (!jti) return;
  const now = Date.now();
  const expiresAt = expEpochSeconds ? expEpochSeconds * 1000 : now + 24 * 3600 * 1000;
  revokedTokenJtis.set(jti, expiresAt);
  if (revokedTokenJtis.size > 5000) {
    for (const [k, exp] of revokedTokenJtis.entries()) {
      if (exp < now) revokedTokenJtis.delete(k);
    }
  }
}

export function isTokenRevoked(jti?: string): boolean {
  if (!jti) return false;
  const exp = revokedTokenJtis.get(jti);
  if (!exp) return false;
  if (exp < Date.now()) {
    revokedTokenJtis.delete(jti);
    return false;
  }
  return true;
}

export interface TokenPayload {
  userId: string;
  email: string;
  role: string;
  fullName: string;
  branchId?: string | null;
  jti?: string;
  exp?: number;
}

export function generateToken(payload: TokenPayload, expiresIn?: string | number): string {
  const tokenPayload: TokenPayload = {
    ...payload,
    jti: payload.jti || crypto.randomUUID(),
  };
  return jwt.sign(tokenPayload, JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: (expiresIn || JWT_EXPIRES_IN || '1d') as any,
  });
}

export function verifyToken(token: string): TokenPayload {
  return jwt.verify(token, JWT_SECRET, {
    algorithms: ['HS256'],
  }) as TokenPayload;
}

/** Ký JWT ngắn hạn phục vụ quy trình xác thực OTP đăng ký */
export function signScopedToken<T extends object>(payload: T, expiresIn: string | number): string {
  return jwt.sign(payload, JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: expiresIn as any,
  });
}

/** Giải mã và kiểm tra chữ ký JWT ngắn hạn */
export function verifyScopedToken<T extends object>(token: string): T {
  return jwt.verify(token, JWT_SECRET, {
    algorithms: ['HS256'],
  }) as T;
}
