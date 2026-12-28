import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

describe('Account Registration Email / Phone OTP Verification', () => {
  it('1. Từ chối đăng ký nếu không gửi verificationToken (400)', async () => {
    const ts = Date.now();
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Khách Chưa Xác Thực',
        email: `unverified_${ts}@gmail.com`,
        phone: `091${String(ts).slice(-7)}`,
        password: 'Password@123',
      });

    expect(res.status).toBe(400);
  });

  it('2. Từ chối nếu verificationToken giả mạo (400)', async () => {
    const ts = Date.now();
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Khách Token Giả',
        email: `forged_${ts}@gmail.com`,
        phone: `092${String(ts).slice(-7)}`,
        password: 'Password@123',
        verificationToken: 'forged.jwt.token.value.123456',
      });

    expect(res.status).toBe(400);
  });

  it('3. Luồng đầy đủ xác thực EMAIL: gửi OTP -> nhập sai 1 lần -> xác thực đúng -> chặn đổi email -> đăng ký thành công -> chặn replay token', async () => {
    const ts = Date.now();
    const email = `verify_email_${ts}@gmail.com`;
    const phone = `093${String(ts).slice(-7)}`;

    const sendRes = await request(app)
      .post('/api/v1/auth/register/send-code')
      .send({ channel: 'EMAIL', target: email });
    expect(sendRes.status).toBe(200);
    expect(sendRes.body.data.channel).toBe('EMAIL');
    expect(sendRes.body.data.sandboxOtp).toMatch(/^\d{6}$/);

    // Wrong OTP attempt
    const wrongOtp = sendRes.body.data.sandboxOtp === '000000' ? '111111' : '000000';
    const wrongRes = await request(app)
      .post('/api/v1/auth/register/verify-code')
      .send({ challengeToken: sendRes.body.data.challengeToken, otp: wrongOtp });
    expect(wrongRes.status).toBe(400);
    expect(wrongRes.body.message).toContain('còn 4 lần thử');

    // Correct OTP
    const verifyRes = await request(app)
      .post('/api/v1/auth/register/verify-code')
      .send({
        challengeToken: sendRes.body.data.challengeToken,
        otp: sendRes.body.data.sandboxOtp,
      });
    expect(verifyRes.status).toBe(200);
    const verificationToken = verifyRes.body.data.verificationToken;
    expect(verifyRes.body.data.verifiedChannel).toBe('EMAIL');

    // Mismatched email should be rejected
    const mismatchRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Người Dùng Đổi Email',
        email: `other_${ts}@gmail.com`,
        phone,
        password: 'Password@123',
        verificationToken,
      });
    expect(mismatchRes.status).toBe(400);

    // Valid verified registration
    const okRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Nguyễn Thanh Tùng',
        email,
        phone,
        password: 'Password@123',
        verificationToken,
      });
    expect(okRes.status).toBe(201);
    expect(okRes.body.data.user.role).toBe('CUSTOMER');
    expect(okRes.body.data.user.verifiedChannel).toBe('EMAIL');
    expect(okRes.body.data.token).toBeTruthy();

    // Replay same verificationToken must fail
    const replayRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Replay User',
        email: `replay_${ts}@gmail.com`,
        phone: `094${String(ts).slice(-7)}`,
        password: 'Password@123',
        verificationToken,
      });
    expect(replayRes.status).toBe(400);
  });

  it('4. Luồng đầy đủ xác thực PHONE với chuẩn hóa +84 -> 0x: gửi OTP -> xác thực -> đăng ký thành công', async () => {
    const ts = Date.now();
    const localDigits = `95${String(ts).slice(-7)}`;
    const plus84Phone = `+84${localDigits}`;
    const localPhone = `0${localDigits}`;
    const email = `verify_phone_${ts}@gmail.com`;

    const sendRes = await request(app)
      .post('/api/v1/auth/register/send-code')
      .send({ channel: 'PHONE', target: plus84Phone });
    expect(sendRes.status).toBe(200);
    expect(sendRes.body.data.channel).toBe('PHONE');

    const verifyRes = await request(app)
      .post('/api/v1/auth/register/verify-code')
      .send({
        challengeToken: sendRes.body.data.challengeToken,
        otp: sendRes.body.data.sandboxOtp,
      });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.verifiedTarget).toBe(localPhone);

    const registerRes = await request(app)
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Trần Minh Châu',
        email,
        phone: localPhone,
        password: 'Password@123',
        verificationToken: verifyRes.body.data.verificationToken,
      });
    expect(registerRes.status).toBe(201);
    expect(registerRes.body.data.user.verifiedChannel).toBe('PHONE');
    expect(registerRes.body.data.user.phone).toBe(localPhone);
  });

  it('5. Khóa OTP sau 5 lần nhập sai liên tiếp', async () => {
    const ts = Date.now();
    const email = `bruteforce_${ts}@gmail.com`;
    const sendRes = await request(app)
      .post('/api/v1/auth/register/send-code')
      .send({ channel: 'EMAIL', target: email });
    const challengeToken = sendRes.body.data.challengeToken;
    const wrongOtp = sendRes.body.data.sandboxOtp === '999999' ? '888888' : '999999';

    for (let i = 0; i < 5; i += 1) {
      const attempt = await request(app)
        .post('/api/v1/auth/register/verify-code')
        .send({ challengeToken, otp: wrongOtp });
      expect(attempt.status).toBe(400);
    }

    // Even the real OTP must now fail after exhaustion
    const afterLockRes = await request(app)
      .post('/api/v1/auth/register/verify-code')
      .send({ challengeToken, otp: sendRes.body.data.sandboxOtp });
    expect(afterLockRes.status).toBe(400);
  });

  it('6. Từ chối gửi OTP khi Email đã tồn tại trong hệ thống (409 Conflict)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register/send-code')
      .send({ channel: 'EMAIL', target: 'admin@huongviet.com' });

    expect(res.status).toBe(409);
  });
});
