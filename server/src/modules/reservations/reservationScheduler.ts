import { logger } from '../../lib/logger.js';
import { reservationService } from './reservation.service.js';

let schedulerTimer: NodeJS.Timeout | null = null;
let isRunningSweep = false;

export function getReservationSchedulerState() {
  return {
    active: schedulerTimer !== null,
    sweeping: isRunningSweep,
  };
}

export async function runReservationExpirySweep() {
  if (isRunningSweep) return null;
  isRunningSweep = true;
  try {
    const result = await reservationService.expireOverdueReservations();
    if (result.expiredCount > 0) {
      logger.info(
        `⏰ [NO_SHOW SCHEDULER] Đã tự động xử lý ${result.expiredCount} đặt bàn quá hạn và giải phóng ${result.releasedTables.length} bàn.`
      );
    }
    return result;
  } catch (err: any) {
    logger.warn(`[NO_SHOW SCHEDULER] Lỗi khi quét đặt bàn quá hạn: ${err?.message || err}`);
    return null;
  } finally {
    isRunningSweep = false;
  }
}

export function startReservationExpiryScheduler(intervalMs?: number) {
  if (schedulerTimer) {
    return schedulerTimer;
  }
  const configured = Number(process.env.RESERVATION_EXPIRY_INTERVAL_MS || intervalMs || 60000);
  const safeIntervalMs = Number.isFinite(configured) && configured >= 10000 ? configured : 60000;

  // Run an initial recovery sweep shortly after startup in case overdue items accumulated while offline
  const initialDelay = setTimeout(() => {
    void runReservationExpirySweep();
  }, 3000);
  initialDelay.unref();

  schedulerTimer = setInterval(() => {
    void runReservationExpirySweep();
  }, safeIntervalMs);
  schedulerTimer.unref();

  logger.info(
    `🕒 [NO_SHOW SCHEDULER] Đã khởi động bộ quét đặt bàn quá hạn (chu kỳ ${Math.round(safeIntervalMs / 1000)}s).`
  );
  return schedulerTimer;
}

export function stopReservationExpiryScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
    logger.info('🛑 [NO_SHOW SCHEDULER] Đã dừng bộ quét đặt bàn quá hạn.');
  }
}
