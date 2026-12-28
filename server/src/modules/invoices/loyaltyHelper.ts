import { Prisma } from '@prisma/client';

export const DEFAULT_LOYALTY_VND_PER_POINT = 10000;

export function getLoyaltyVndPerPoint(): number {
  const raw = Number(process.env.LOYALTY_VND_PER_POINT);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_LOYALTY_VND_PER_POINT;
}

export function computeMembershipTier(points: number): string {
  if (points >= 1000) return 'PLATINUM';
  if (points >= 500) return 'GOLD';
  if (points >= 200) return 'SILVER';
  return 'BRONZE';
}

export interface LoyaltyTxResult {
  pointsDelta: number;
  balanceAfter: number;
  membershipTier: string;
  userId: string;
  skippedReason?: string;
}

/**
 * Resolve the customer user eligible for loyalty points from a ServiceSession.
 * Only accounts with role === 'CUSTOMER' earn/hold loyalty points (never staff accounts).
 */
async function resolveCustomerBeneficiaryId(
  tx: Prisma.TransactionClient,
  sessionId: string
): Promise<string | null> {
  const session = await tx.serviceSession.findUnique({
    where: { id: sessionId },
    select: {
      openedById: true,
      reservation: { select: { userId: true } },
    },
  });
  if (!session) return null;

  const candidateIds = [session.reservation?.userId, session.openedById].filter(
    (id): id is string => Boolean(id)
  );
  if (candidateIds.length === 0) return null;

  const users = await tx.user.findMany({
    where: { id: { in: candidateIds } },
    select: { id: true, role: true },
  });

  // Prefer reservation customer owner first, then session opener if CUSTOMER
  for (const cid of candidateIds) {
    const matched = users.find((u) => u.id === cid && u.role === 'CUSTOMER');
    if (matched) return matched.id;
  }
  return null;
}

/**
 * Wave 5: Cộng điểm thành viên nguyên tử & idempotent trong cùng transaction thanh toán PAID.
 * - Mỗi 10.000đ (cấu hình qua LOYALTY_VND_PER_POINT) trên giá trị thanh toán thực thu = 1 điểm.
 * - Chống cộng trùng khi webhook/reconcile/idempotency gửi lặp thông qua khóa dòng User FOR UPDATE + marker [INV:<invoiceId>].
 */
export async function awardLoyaltyPointsInTx(
  tx: Prisma.TransactionClient,
  params: {
    invoiceId: string;
    invoiceNumber: string;
    sessionId: string;
    eligibleAmountVnd: number;
  }
): Promise<LoyaltyTxResult | null> {
  const vndPerPoint = getLoyaltyVndPerPoint();
  const pointsToAward = Math.floor(Math.max(0, Number(params.eligibleAmountVnd || 0)) / vndPerPoint);
  if (pointsToAward <= 0) {
    return null;
  }

  const customerId = await resolveCustomerBeneficiaryId(tx, params.sessionId);
  if (!customerId) {
    return null;
  }

  const lockedUsers: Array<{ id: string; loyaltyPoints: number; membershipTier: string }> =
    await tx.$queryRaw`
      SELECT id, "loyaltyPoints", "membershipTier"
      FROM "User"
      WHERE id = ${customerId}
      FOR UPDATE
    `;
  if (!lockedUsers || lockedUsers.length === 0) {
    return null;
  }
  const customer = lockedUsers[0];

  const invMarker = `[INV:${params.invoiceId}]`;
  const existingEarn = await tx.loyaltyPointHistory.findFirst({
    where: {
      userId: customerId,
      type: 'EARN',
      description: { contains: invMarker },
    },
    select: { id: true, balanceAfter: true },
  });

  if (existingEarn) {
    return {
      pointsDelta: 0,
      balanceAfter: customer.loyaltyPoints,
      membershipTier: customer.membershipTier,
      userId: customerId,
      skippedReason: 'ALREADY_AWARDED',
    };
  }

  const nextPoints = Math.max(0, Number(customer.loyaltyPoints || 0) + pointsToAward);
  const nextTier = computeMembershipTier(nextPoints);

  await tx.user.update({
    where: { id: customerId },
    data: {
      loyaltyPoints: nextPoints,
      membershipTier: nextTier,
    },
  });

  await tx.loyaltyPointHistory.create({
    data: {
      userId: customerId,
      points: pointsToAward,
      balanceAfter: nextPoints,
      type: 'EARN',
      description: `Tích ${pointsToAward} điểm từ hóa đơn ${params.invoiceNumber} (${Number(params.eligibleAmountVnd).toLocaleString('vi-VN')}đ) ${invMarker}`,
    },
  });

  return {
    pointsDelta: pointsToAward,
    balanceAfter: nextPoints,
    membershipTier: nextTier,
    userId: customerId,
  };
}

/**
 * Wave 5: Thu hồi điểm thành viên nguyên tử khi hoàn tiền hóa đơn (hỗ trợ hoàn toàn phần hoặc một phần).
 * - Không bao giờ xóa lịch sử điểm cũ; luôn tạo bút toán type='REVOKE'.
 * - Chống thu hồi trùng qua marker [REFUND:<invoiceId>] và khóa User FOR UPDATE.
 * - Nếu khách đã dùng bớt điểm trước khi hoàn tiền, giữ số dư >= 0 và ghi rõ phần chênh lệch vào mô tả đối soát.
 */
export async function clawbackLoyaltyPointsOnRefundInTx(
  tx: Prisma.TransactionClient,
  params: {
    invoiceId: string;
    invoiceNumber: string;
    refundedAmountVnd?: number;
    originalFinalAmountVnd: number;
    reason?: string;
    refundReference?: string;
  }
): Promise<LoyaltyTxResult | null> {
  const invMarker = `[INV:${params.invoiceId}]`;
  const earnedRecord = await tx.loyaltyPointHistory.findFirst({
    where: {
      type: 'EARN',
      description: { contains: invMarker },
    },
    orderBy: { createdAt: 'asc' },
  });

  if (!earnedRecord || earnedRecord.points <= 0) {
    return null;
  }

  const customerId = earnedRecord.userId;
  const lockedUsers: Array<{ id: string; loyaltyPoints: number; membershipTier: string }> =
    await tx.$queryRaw`
      SELECT id, "loyaltyPoints", "membershipTier"
      FROM "User"
      WHERE id = ${customerId}
      FOR UPDATE
    `;
  if (!lockedUsers || lockedUsers.length === 0) {
    return null;
  }
  const customer = lockedUsers[0];

  const refundMarker = `[REFUND:${params.invoiceId}]`;
  const priorRevokes = await tx.loyaltyPointHistory.findMany({
    where: {
      userId: customerId,
      type: 'REVOKE',
      description: { contains: refundMarker },
    },
    select: { points: true, description: true },
  });

  if (params.refundReference) {
    const refTag = `[REF:${params.refundReference}]`;
    if (priorRevokes.some((r) => r.description.includes(refTag))) {
      return {
        pointsDelta: 0,
        balanceAfter: customer.loyaltyPoints,
        membershipTier: customer.membershipTier,
        userId: customerId,
        skippedReason: 'ALREADY_REVOKED_REF',
      };
    }
  }

  // Tổng điểm tối đa được phép thu hồi cho hóa đơn này
  const alreadyAccounted = priorRevokes.reduce((sum, r) => {
    const absDeducted = Math.abs(Number(r.points || 0));
    const shortfallMatch = r.description.match(/thiếu\s+(\d+)\s+điểm/i);
    const shortfall = shortfallMatch ? Number(shortfallMatch[1]) : 0;
    return sum + absDeducted + shortfall;
  }, 0);

  const remainingEarnedQuota = Math.max(0, earnedRecord.points - alreadyAccounted);
  if (remainingEarnedQuota <= 0) {
    return {
      pointsDelta: 0,
      balanceAfter: customer.loyaltyPoints,
      membershipTier: customer.membershipTier,
      userId: customerId,
      skippedReason: 'ALREADY_REVOKED_FULL',
    };
  }

  const origAmt = Number(params.originalFinalAmountVnd || 0);
  const refundedAmt =
    params.refundedAmountVnd !== undefined ? Number(params.refundedAmountVnd) : origAmt;
  const ratio = origAmt > 0 ? Math.min(1, Math.max(0, refundedAmt / origAmt)) : 1;
  const desiredRevoke = Math.min(
    remainingEarnedQuota,
    ratio >= 1 ? remainingEarnedQuota : Math.round(earnedRecord.points * ratio)
  );

  if (desiredRevoke <= 0) {
    return null;
  }

  const currentBalance = Math.max(0, Number(customer.loyaltyPoints || 0));
  const actualDeduct = Math.min(desiredRevoke, currentBalance);
  const unrecoveredShortfall = desiredRevoke - actualDeduct;

  const nextPoints = Math.max(0, currentBalance - actualDeduct);
  const nextTier = computeMembershipTier(nextPoints);

  await tx.user.update({
    where: { id: customerId },
    data: {
      loyaltyPoints: nextPoints,
      membershipTier: nextTier,
    },
  });

  const refSuffix = params.refundReference ? ` [REF:${params.refundReference}]` : '';
  const shortfallNote =
    unrecoveredShortfall > 0
      ? ` (Khách đã sử dụng trước hoàn tiền: thiếu ${unrecoveredShortfall} điểm, giữ số dư tối thiểu 0)`
      : '';

  await tx.loyaltyPointHistory.create({
    data: {
      userId: customerId,
      points: -actualDeduct,
      balanceAfter: nextPoints,
      type: 'REVOKE',
      description: `Thu hồi ${actualDeduct}/${desiredRevoke} điểm do hoàn tiền hóa đơn ${params.invoiceNumber} ${refundMarker}${refSuffix}${shortfallNote}`,
    },
  });

  return {
    pointsDelta: -actualDeduct,
    balanceAfter: nextPoints,
    membershipTier: nextTier,
    userId: customerId,
  };
}
