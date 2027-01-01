import crypto from 'crypto';
import dns from 'dns/promises';
import nodemailer from 'nodemailer';
import { BadRequestError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { signScopedToken, verifyScopedToken } from '../../lib/jwt.js';

export type VerificationChannel = 'EMAIL' | 'PHONE';

interface OtpChallengeRecord {
  jti: string;
  channel: VerificationChannel;
  target: string;
  otpHash: string;
  expiresAt: number;
  attemptsRemaining: number;
  consumed: boolean;
}

interface VerifiedRegistrationRecord {
  channel: VerificationChannel;
  target: string;
  expiresAt: number;
  spent: boolean;
}

interface ChallengeTokenPayload {
  type: 'REG_OTP_CHALLENGE';
  jti: string;
  channel: VerificationChannel;
  target: string;
  otpHash: string;
}

interface VerificationTokenPayload {
  type: 'REGISTRATION_VERIFIED';
  jti: string;
  channel: VerificationChannel;
  target: string;
}

const OTP_TTL_MS = 5 * 60 * 1000;
const VERIFICATION_TTL_MS = 15 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const ISSUE_WINDOW_MS = 15 * 60 * 1000;
const MAX_OTP_ISSUES_PER_WINDOW = 5;
const MAX_OTP_ATTEMPTS = 5;

const activeChallenges = new Map<string, OtpChallengeRecord>();
const resendCooldowns = new Map<string, number>();
const targetIssueHistory = new Map<string, number[]>();
const verifiedTokens = new Map<string, VerifiedRegistrationRecord>();

// Periodic cleanup to keep memory bounded
setInterval(() => {
  const now = Date.now();
  for (const [key, item] of activeChallenges.entries()) {
    if (item.expiresAt < now || item.consumed) activeChallenges.delete(key);
  }
  for (const [key, until] of resendCooldowns.entries()) {
    if (until < now) resendCooldowns.delete(key);
  }
  for (const [key, timestamps] of targetIssueHistory.entries()) {
    const recent = timestamps.filter((t) => now - t < ISSUE_WINDOW_MS);
    if (recent.length === 0) targetIssueHistory.delete(key);
    else targetIssueHistory.set(key, recent);
  }
  for (const [key, item] of verifiedTokens.entries()) {
    if (item.expiresAt < now || item.spent) verifiedTokens.delete(key);
  }
}, 60 * 1000).unref();

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  const trimmed = phone.replace(/\s+/g, '').trim();
  if (trimmed.startsWith('+84')) {
    return `0${trimmed.slice(3)}`;
  }
  return trimmed;
}

export function normalizeTarget(channel: VerificationChannel, rawTarget: string): string {
  return channel === 'EMAIL' ? normalizeEmail(rawTarget) : normalizePhone(rawTarget);
}

function maskTarget(channel: VerificationChannel, target: string): string {
  if (channel === 'EMAIL') {
    const [local, domain] = target.split('@');
    if (!local || !domain) return target;
    const head = local.slice(0, Math.min(2, local.length));
    return `${head}***@${domain}`;
  }
  if (target.length < 7) return target;
  return `${target.slice(0, 3)}****${target.slice(-3)}`;
}

function hashOtp(jti: string, otp: string): string {
  const secret = process.env.JWT_SECRET || 'fallback_jwt_secret_huongviet_2026_dev_only';
  return crypto.createHmac('sha256', secret).update(`${jti}:${otp}`).digest('hex');
}

function safeCompareHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function verifyEmailDomainMx(email: string): Promise<void> {
  if (process.env.ENABLE_REAL_EMAIL !== 'true') return;
  const domain = email.split('@')[1];
  if (!domain) {
    throw new BadRequestError('Tên miền email không hợp lệ');
  }
  try {
    const records = await Promise.race([
      dns.resolveMx(domain),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('DNS_TIMEOUT')), 2500)),
    ]);
    if (!Array.isArray(records) || records.length === 0) {
      throw new BadRequestError(`Tên miền "${domain}" không có máy chủ nhận thư (MX record)`);
    }
  } catch (err: any) {
    if (err instanceof BadRequestError) throw err;
    if (err?.code === 'ENOTFOUND' || err?.code === 'ENODATA') {
      throw new BadRequestError(`Tên miền email "${domain}" không tồn tại hoặc không nhận email`);
    }
    // Fail-open only on transient network DNS timeout while keeping OTP verification mandatory
    logger.warn(`[REG_VERIFY] DNS MX lookup warning for ${domain}: ${err?.message}`);
  }
}

async function deliverEmailOtp(email: string, otp: string): Promise<'REAL_EMAIL' | 'SANDBOX'> {
  if (process.env.ENABLE_REAL_EMAIL !== 'true') {
    logger.info(`[REG_OTP][SANDBOX_EMAIL] Đã tạo mã OTP xác thực tới ${maskTarget('EMAIL', email)}`);
    return 'SANDBOX';
  }

  const subject = '[Hương Việt] Mã xác thực đăng ký tài khoản';
  const html = `<div style="font-family:Inter,Arial,sans-serif;padding:16px">
    <h2 style="color:#263B35;margin:0 0 8px">Xác thực đăng ký tài khoản Hương Việt</h2>
    <p>Mã OTP của bạn là: <strong style="font-size:22px;color:#8F2635;letter-spacing:3px">${otp}</strong></p>
    <p style="color:#666;font-size:13px">Mã có hiệu lực trong 5 phút. Vui lòng không chia sẻ mã này cho người khác.</p>
  </div>`;

  // Ưu tiên 1A: Google Apps Script / HTTPS Mailer (Port 443 — không bị chặn trên Render Free)
  const gmailWebAppUrl = process.env.GMAIL_WEBAPP_URL?.replace(/\s+/g, '').trim();
  let webAppFailureReason: string | null = null;
  if (gmailWebAppUrl) {
    try {
      const parsedWebAppUrl = new URL(gmailWebAppUrl);
      if (parsedWebAppUrl.protocol !== 'https:') {
        throw new Error('GMAIL_WEBAPP_URL bắt buộc dùng HTTPS');
      }
      const resp = await fetch(parsedWebAppUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: email,
          subject,
          html,
          secret: process.env.GMAIL_WEBAPP_SECRET?.trim() || undefined,
        }),
        signal: AbortSignal.timeout(12_000),
      });
      const rawText = await resp.text().catch(() => '');
      let resultData: { ok?: boolean; error?: string } | null = null;
      try {
        resultData = rawText ? JSON.parse(rawText) : null;
      } catch {
        resultData = null;
      }

      if (resp.ok && resultData?.ok === true) {
        return 'REAL_EMAIL';
      }

      if (rawText.includes('accounts.google.com') || rawText.includes('ServiceLogin')) {
        webAppFailureReason = 'Google Apps Script chưa đặt quyền truy cập là "Anyone" (Bất kỳ ai)';
      } else if (resultData?.error) {
        webAppFailureReason = `Google Apps Script lỗi: ${resultData.error}`;
      } else if (!resp.ok) {
        webAppFailureReason = `Google Apps Script HTTP ${resp.status}`;
      } else {
        webAppFailureReason = 'Google Apps Script phản hồi không đúng định dạng JSON { ok: true }';
      }
      logger.error(`[REG_OTP] ${webAppFailureReason}`);
    } catch (err: any) {
      webAppFailureReason = `Lỗi gọi Google Apps Script: ${err?.message || err}`;
      logger.error(`[REG_OTP] ${webAppFailureReason}`);
    }
  }

  // Ưu tiên 1B: Brevo HTTP API (Port 443 — miễn phí 300 email/ngày tới mọi email)
  const brevoApiKey = process.env.BREVO_API_KEY?.trim();
  if (brevoApiKey) {
    const senderEmail = process.env.GMAIL_USER?.trim() || process.env.SMTP_USER?.trim();
    if (senderEmail) {
      try {
        const brevoResp = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          headers: {
            'api-key': brevoApiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            sender: { name: 'Hương Việt – Ẩm thực Tinh hoa', email: senderEmail },
            to: [{ email }],
            subject,
            htmlContent: html,
          }),
          signal: AbortSignal.timeout(10_000),
        });
        if (brevoResp.ok) {
          return 'REAL_EMAIL';
        }
        const errBody = await brevoResp.text().catch(() => '');
        logger.error(`[REG_OTP] Brevo API HTTP ${brevoResp.status}: ${errBody}`);
      } catch (err: any) {
        logger.error(`[REG_OTP] Lỗi gọi Brevo API: ${err?.message || err}`);
      }
    }
  }

  // Ưu tiên 2: Gmail SMTP / Custom SMTP (có timeout ngắn 5-8s tránh treo kết nối trên Render Free chặn cổng SMTP)
  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '').trim();
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.replace(/\s+/g, '').trim();

  const hasGmailCreds = Boolean(gmailUser && gmailPass);
  const hasCustomSmtpCreds = Boolean(smtpHost && smtpUser && smtpPass);
  const resendApiKey = process.env.RESEND_API_KEY?.trim();

  if (hasGmailCreds || hasCustomSmtpCreds) {
    const transporter = hasGmailCreds
      ? nodemailer.createTransport({
          service: 'gmail',
          connectionTimeout: 5000,
          greetingTimeout: 5000,
          socketTimeout: 8000,
          auth: { user: gmailUser, pass: gmailPass },
        })
      : nodemailer.createTransport({
          host: smtpHost,
          port: Number(process.env.SMTP_PORT || 587),
          secure: Number(process.env.SMTP_PORT) === 465,
          connectionTimeout: 5000,
          greetingTimeout: 5000,
          socketTimeout: 8000,
          auth: { user: smtpUser, pass: smtpPass },
        });

    const senderAddress = hasGmailCreds ? gmailUser : smtpUser;
    const envFrom = process.env.EMAIL_FROM?.trim();
    const useEnvFrom = envFrom && !(hasGmailCreds && envFrom.includes('resend.dev'));
    const fromHeader = useEnvFrom ? envFrom : `Hương Việt – Ẩm thực Tinh hoa <${senderAddress}>`;
    try {
      await transporter.sendMail({
        from: fromHeader,
        to: email,
        subject,
        html,
      });
      return 'REAL_EMAIL';
    } catch (err: any) {
      logger.error(`[REG_OTP] Lỗi gửi email SMTP: ${err?.message || err}`);
      if (!resendApiKey) {
        if (webAppFailureReason) {
          throw new BadRequestError(`Không gửi được email OTP (${webAppFailureReason}).`);
        }
        throw new BadRequestError(
          'Máy chủ hiện không kết nối được cổng SMTP Gmail (Render Free chặn cổng 465/587) và chưa có GMAIL_WEBAPP_URL khả dụng.'
        );
      }
      logger.warn('[REG_OTP] SMTP thất bại/timeout — chuyển sang fallback Resend HTTPS API.');
    }
  }

  // Ưu tiên 3: Resend HTTPS API (Port 443)
  const rawFrom = process.env.EMAIL_FROM?.trim();
  const fromEmail =
    rawFrom && !rawFrom.toLowerCase().includes('@gmail.com')
      ? rawFrom
      : 'Hương Việt <onboarding@resend.dev>';
  if (!resendApiKey) {
    throw new BadRequestError(
      'ENABLE_REAL_EMAIL=true nhưng chưa cấu hình kênh gửi email khả dụng (GMAIL_WEBAPP_URL / BREVO_API_KEY / SMTP / RESEND_API_KEY).'
    );
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [email],
      subject,
      html,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    logger.error(`[REG_OTP] Lỗi gửi email Resend: ${response.status} ${errText}`);
    throw new BadRequestError('Không thể gửi email xác thực lúc này. Vui lòng thử lại sau.');
  }

  return 'REAL_EMAIL';
}

async function deliverPhoneOtp(phone: string, otp: string): Promise<'REAL_SMS' | 'SANDBOX'> {
  if (process.env.ENABLE_REAL_SMS === 'true' && process.env.SMS_WEBHOOK_URL) {
    const resp = await fetch(process.env.SMS_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone,
        message: `[Huong Viet] Ma xac thuc dang ky cua ban la: ${otp}. Hieu luc 5 phut.`,
      }),
    });
    if (!resp.ok) {
      throw new BadRequestError('Không thể gửi SMS OTP lúc này. Vui lòng thử lại sau.');
    }
    return 'REAL_SMS';
  }

  logger.info(`[REG_OTP][SANDBOX_SMS] Đã tạo mã OTP xác thực tới ${maskTarget('PHONE', phone)}`);
  return 'SANDBOX';
}

export async function issueRegistrationOtp(channel: VerificationChannel, rawTarget: string) {
  const target = normalizeTarget(channel, rawTarget);
  const cooldownKey = `${channel}:${target}`;
  const now = Date.now();
  const enforceRateLimits = process.env.NODE_ENV !== 'test' || process.env.ENFORCE_OTP_RATE_LIMIT === 'true';

  if (enforceRateLimits) {
    const cooldownUntil = resendCooldowns.get(cooldownKey) || 0;
    if (cooldownUntil > now) {
      const waitSeconds = Math.ceil((cooldownUntil - now) / 1000);
      throw new BadRequestError(`Vui lòng chờ ${waitSeconds} giây trước khi gửi lại mã OTP.`);
    }

    const recentIssues = (targetIssueHistory.get(cooldownKey) || []).filter(
      (ts) => now - ts < ISSUE_WINDOW_MS
    );
    if (recentIssues.length >= MAX_OTP_ISSUES_PER_WINDOW) {
      throw new BadRequestError(
        'Bạn đã yêu cầu gửi OTP quá nhiều lần trong 15 phút. Vui lòng thử lại sau.'
      );
    }
  }

  if (channel === 'EMAIL') {
    await verifyEmailDomainMx(target);
  }

  const jti = crypto.randomUUID();
  const otp = String(crypto.randomInt(100000, 1000000));
  const otpHash = hashOtp(jti, otp);

  const deliveryMode =
    channel === 'EMAIL' ? await deliverEmailOtp(target, otp) : await deliverPhoneOtp(target, otp);

  activeChallenges.set(jti, {
    jti,
    channel,
    target,
    otpHash,
    expiresAt: now + OTP_TTL_MS,
    attemptsRemaining: MAX_OTP_ATTEMPTS,
    consumed: false,
  });
  resendCooldowns.set(cooldownKey, now + RESEND_COOLDOWN_MS);
  const recentIssues = (targetIssueHistory.get(cooldownKey) || []).filter(
    (ts) => now - ts < ISSUE_WINDOW_MS
  );
  recentIssues.push(now);
  targetIssueHistory.set(cooldownKey, recentIssues);

  const challengeToken = signScopedToken<ChallengeTokenPayload>(
    {
      type: 'REG_OTP_CHALLENGE',
      jti,
      channel,
      target,
      otpHash,
    },
    '5m'
  );

  return {
    challengeToken,
    channel,
    maskedTarget: maskTarget(channel, target),
    expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
    resendCooldownSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
    deliveryMode,
    ...(deliveryMode === 'SANDBOX' && process.env.NODE_ENV !== 'production' ? { sandboxOtp: otp } : {}),
  };
}

export function verifyRegistrationOtp(challengeToken: string, otpInput: string) {
  let payload: ChallengeTokenPayload;
  try {
    payload = verifyScopedToken<ChallengeTokenPayload>(challengeToken);
  } catch {
    throw new BadRequestError('Phiên mã OTP đã hết hạn hoặc không hợp lệ. Vui lòng gửi lại mã.');
  }

  if (payload.type !== 'REG_OTP_CHALLENGE' || !payload.jti) {
    throw new BadRequestError('Mã phiên xác thực không hợp lệ.');
  }

  const record = activeChallenges.get(payload.jti);
  if (!record || record.consumed) {
    throw new BadRequestError('Mã OTP đã được sử dụng hoặc hết hạn. Vui lòng yêu cầu mã mới.');
  }

  if (record.expiresAt < Date.now()) {
    activeChallenges.delete(payload.jti);
    throw new BadRequestError('Mã OTP đã hết hạn (quá 5 phút). Vui lòng gửi lại mã mới.');
  }

  if (record.attemptsRemaining <= 0) {
    activeChallenges.delete(payload.jti);
    throw new BadRequestError('Bạn đã nhập sai OTP quá 5 lần. Vui lòng gửi lại mã mới.');
  }

  const candidateHash = hashOtp(payload.jti, otpInput.trim());
  if (!safeCompareHex(candidateHash, record.otpHash)) {
    record.attemptsRemaining -= 1;
    if (record.attemptsRemaining <= 0) {
      activeChallenges.delete(payload.jti);
      throw new BadRequestError('Bạn đã nhập sai OTP quá 5 lần. Vui lòng yêu cầu mã OTP mới.');
    }
    throw new BadRequestError(
      `Mã OTP không chính xác (còn ${record.attemptsRemaining} lần thử).`
    );
  }

  record.consumed = true;
  activeChallenges.delete(payload.jti);

  const verifiedJti = crypto.randomUUID();
  verifiedTokens.set(verifiedJti, {
    channel: record.channel,
    target: record.target,
    expiresAt: Date.now() + VERIFICATION_TTL_MS,
    spent: false,
  });

  const verificationToken = signScopedToken<VerificationTokenPayload>(
    {
      type: 'REGISTRATION_VERIFIED',
      jti: verifiedJti,
      channel: record.channel,
      target: record.target,
    },
    '15m'
  );

  return {
    verificationToken,
    verifiedChannel: record.channel,
    verifiedTarget: record.target,
    expiresInSeconds: Math.floor(VERIFICATION_TTL_MS / 1000),
  };
}

export function assertVerifiedRegistrationToken(
  verificationToken: string,
  email: string,
  phone: string
): { jti: string; channel: VerificationChannel; target: string } {
  let payload: VerificationTokenPayload;
  try {
    payload = verifyScopedToken<VerificationTokenPayload>(verificationToken);
  } catch {
    throw new BadRequestError('Xác thực Email/SĐT đã hết hạn hoặc không hợp lệ. Vui lòng xác thực lại.');
  }

  if (payload.type !== 'REGISTRATION_VERIFIED' || !payload.jti) {
    throw new BadRequestError('Token xác thực đăng ký không hợp lệ.');
  }

  const record = verifiedTokens.get(payload.jti);
  if (!record || record.spent || record.expiresAt < Date.now()) {
    throw new BadRequestError('Phiên xác thực Email/SĐT đã được sử dụng hoặc hết hạn.');
  }

  const expectedTarget =
    payload.channel === 'EMAIL' ? normalizeEmail(email) : normalizePhone(phone);

  if (payload.target !== expectedTarget) {
    throw new BadRequestError(
      payload.channel === 'EMAIL'
        ? 'Email đăng ký không khớp với email đã xác thực.'
        : 'Số điện thoại đăng ký không khớp với số điện thoại đã xác thực.'
    );
  }

  return {
    jti: payload.jti,
    channel: payload.channel,
    target: payload.target,
  };
}

export function consumeVerifiedRegistrationToken(jti: string): void {
  const record = verifiedTokens.get(jti);
  if (record) {
    record.spent = true;
  }
  verifiedTokens.delete(jti);
}
