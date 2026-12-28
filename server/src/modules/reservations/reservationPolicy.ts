import { prisma } from '../../lib/prisma.js';
import { inMemoryDB } from '../../lib/mockData.js';

export interface ReservationPolicy {
  depositRequiredGuest: number;
  defaultDepositAmount: number;
  cancellationHoursLimit: number;
  bufferTimeMinutes: number;
  tableHoldMinutes: number;
  noShowGraceMinutes: number;
  depositHoldMinutes: number;
  checkInEarlyWindowMinutes: number;
}

const DEFAULT_POLICY: ReservationPolicy = {
  depositRequiredGuest: 6,
  defaultDepositAmount: 200000,
  cancellationHoursLimit: 2,
  bufferTimeMinutes: 15,
  tableHoldMinutes: 90,
  noShowGraceMinutes: 15,
  depositHoldMinutes: 30,
  checkInEarlyWindowMinutes: 60,
};

function parsePositiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export async function getReservationPolicy(
  dbClient: { restaurant?: typeof prisma.restaurant } = prisma
): Promise<ReservationPolicy> {
  const noShowGraceMinutes = parsePositiveIntEnv('RESERVATION_NOSHOW_GRACE_MINUTES', DEFAULT_POLICY.noShowGraceMinutes);
  const depositHoldMinutes = parsePositiveIntEnv('RESERVATION_DEPOSIT_HOLD_MINUTES', DEFAULT_POLICY.depositHoldMinutes);
  const checkInEarlyWindowMinutes = parsePositiveIntEnv(
    'RESERVATION_CHECKIN_EARLY_MINUTES',
    DEFAULT_POLICY.checkInEarlyWindowMinutes
  );

  try {
    const rest = dbClient.restaurant
      ? await dbClient.restaurant.findFirst({
          select: {
            depositRequiredGuest: true,
            defaultDepositAmount: true,
            cancellationHoursLimit: true,
            bufferTimeMinutes: true,
            tableHoldMinutes: true,
          },
        })
      : null;

    if (rest) {
      return {
        depositRequiredGuest:
          Number(rest.depositRequiredGuest) > 0
            ? Number(rest.depositRequiredGuest)
            : DEFAULT_POLICY.depositRequiredGuest,
        defaultDepositAmount:
          Number(rest.defaultDepositAmount) >= 0
            ? Number(rest.defaultDepositAmount)
            : DEFAULT_POLICY.defaultDepositAmount,
        cancellationHoursLimit:
          Number(rest.cancellationHoursLimit) > 0
            ? Number(rest.cancellationHoursLimit)
            : DEFAULT_POLICY.cancellationHoursLimit,
        bufferTimeMinutes:
          Number(rest.bufferTimeMinutes) > 0
            ? Number(rest.bufferTimeMinutes)
            : DEFAULT_POLICY.bufferTimeMinutes,
        tableHoldMinutes:
          Number(rest.tableHoldMinutes) > 0
            ? Number(rest.tableHoldMinutes)
            : DEFAULT_POLICY.tableHoldMinutes,
        noShowGraceMinutes,
        depositHoldMinutes,
        checkInEarlyWindowMinutes,
      };
    }
  } catch {
    // Fallback to in-memory config when DB is unreachable in non-persistent mode
  }

  return {
    depositRequiredGuest:
      Number(inMemoryDB.restaurant?.depositRequiredGuest) || DEFAULT_POLICY.depositRequiredGuest,
    defaultDepositAmount:
      Number(inMemoryDB.restaurant?.defaultDepositAmount) || DEFAULT_POLICY.defaultDepositAmount,
    cancellationHoursLimit:
      Number((inMemoryDB.restaurant as any)?.cancellationHoursLimit) || DEFAULT_POLICY.cancellationHoursLimit,
    bufferTimeMinutes:
      Number(inMemoryDB.restaurant?.bufferTimeMinutes) || DEFAULT_POLICY.bufferTimeMinutes,
    tableHoldMinutes:
      Number(inMemoryDB.restaurant?.tableHoldMinutes) || DEFAULT_POLICY.tableHoldMinutes,
    noShowGraceMinutes,
    depositHoldMinutes,
    checkInEarlyWindowMinutes,
  };
}
