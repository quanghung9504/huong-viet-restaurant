import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Email không đúng định dạng'),
  password: z.string().min(6, 'Mật khẩu phải từ 6 ký tự trở lên'),
});

const VN_PHONE_REGEX = /^(0|\+84)[3|5|7|8|9][0-9]{8}$/;

export const sendRegisterCodeSchema = z
  .object({
    channel: z.enum(['EMAIL', 'PHONE'], {
      errorMap: () => ({ message: 'Kênh xác thực phải là EMAIL hoặc PHONE' }),
    }),
    target: z.string().min(1, 'Vui lòng nhập email hoặc số điện thoại cần xác thực'),
  })
  .superRefine((val, ctx) => {
    const trimmed = val.target.trim();
    if (val.channel === 'EMAIL') {
      if (!z.string().email().safeParse(trimmed).success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['target'],
          message: 'Email không đúng định dạng',
        });
      }
    } else if (!VN_PHONE_REGEX.test(trimmed.replace(/\s+/g, ''))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['target'],
        message: 'Số điện thoại Việt Nam không hợp lệ',
      });
    }
  });

export const verifyRegisterCodeSchema = z.object({
  challengeToken: z.string().min(10, 'Thiếu phiên xác thực OTP'),
  otp: z.string().trim().regex(/^\d{6}$/, 'Mã OTP phải gồm đúng 6 chữ số'),
});

export const registerSchema = z.object({
  email: z.string().trim().email('Email không đúng định dạng'),
  password: z.string().min(6, 'Mật khẩu phải từ 6 ký tự trở lên'),
  fullName: z.string().trim().min(2, 'Họ và tên phải từ 2 ký tự trở lên').max(100, 'Họ và tên tối đa 100 ký tự'),
  phone: z.string().regex(VN_PHONE_REGEX, 'Số điện thoại không hợp lệ'),
  verificationToken: z.string().min(10, 'Bắt buộc xác thực Email hoặc Số điện thoại trước khi đăng ký'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(6, 'Mật khẩu hiện tại không hợp lệ'),
  newPassword: z.string().min(6, 'Mật khẩu mới phải từ 6 ký tự trở lên'),
});
