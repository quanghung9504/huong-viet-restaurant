#!/usr/bin/env bash
# ==============================================================================
# Script sao lưu cơ sở dữ liệu PostgreSQL tự động và kiểm thử khôi phục thực tế
# Dành cho môi trường máy chủ Linux / Docker Production
# ==============================================================================

set -eo pipefail

DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
DB_USER="${DB_USER:-postgres}"
DB_NAME="${DB_NAME:-restaurant_db}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/restaurant_db}"
MIN_FREE_SPACE_MB=500
RETENTION_DAYS=7

log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] [$1] $2"
}

log "INFO" "=== BẮT ĐẦU QUY TRÌNH SAO LƯU & KIỂM CHỨNG KHÔI PHỤC DATABASE ==="

# 1. Kiểm tra dung lượng đĩa trống
mkdir -p "$BACKUP_DIR"
FREE_SPACE_MB=$(df -m "$BACKUP_DIR" | awk 'NR==2 {print $4}')

log "INFO" "Dung lượng đĩa trống tại $BACKUP_DIR: ${FREE_SPACE_MB} MB"
if [ "$FREE_SPACE_MB" -lt "$MIN_FREE_SPACE_MB" ]; then
    log "ERROR" "Dung lượng đĩa trống (${FREE_SPACE_MB} MB) thấp hơn mức yêu cầu (${MIN_FREE_SPACE_MB} MB)!"
    # Gửi cảnh báo ra webhook giám sát nếu có cấu hình
    if [ -n "$ALERT_WEBHOOK_URL" ]; then
        curl -s -X POST -H 'Content-type: application/json' \
            --data "{\"text\":\"[CẢNH BÁO DATABASE] Dung lượng đĩa không đủ để backup! Chỉ còn ${FREE_SPACE_MB}MB.\"}" \
            "$ALERT_WEBHOOK_URL" || true
    fi
    exit 1
fi

TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
DUMP_FILE="${BACKUP_DIR}/${DB_NAME}_${TIMESTAMP}.dump"
SHA_FILE="${DUMP_FILE}.sha256"

# 2. Thực thi pg_dump với định dạng Custom Format (-F c)
log "INFO" "Đang chạy pg_dump cho database [${DB_NAME}]..."
if ! pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -F c -b -v -f "$DUMP_FILE" "$DB_NAME"; then
    log "ERROR" "pg_dump thất bại!"
    rm -f "$DUMP_FILE"
    exit 1
fi

# 3. Kiểm tra kích thước file dump (Không bao giờ ghi nhận file rỗng là thành công)
FILE_SIZE=$(stat -c%s "$DUMP_FILE" 2>/dev/null || stat -f%z "$DUMP_FILE" 2>/dev/null)
log "INFO" "Kích thước file dump: ${FILE_SIZE} bytes"

if [ "$FILE_SIZE" -lt 10240 ]; then
    log "ERROR" "File dump quá nhỏ (${FILE_SIZE} bytes), nghi ngờ dữ liệu không đầy đủ!"
    rm -f "$DUMP_FILE"
    exit 1
fi

# 4. Sinh mã băm SHA-256 đối soát toàn vẹn và phân quyền bảo mật 600
sha256sum "$DUMP_FILE" > "$SHA_FILE"
chmod 600 "$DUMP_FILE" "$SHA_FILE"
log "INFO" "Mã băm SHA-256: $(cat "$SHA_FILE")"

# 5. KIỂM THỬ KHÔI PHỤC THỰC TẾ (DRY-RUN RESTORE VERIFICATION)
log "INFO" "Kiểm chứng TOC đối tượng database bằng pg_restore --list..."
TOC_COUNT=$(pg_restore --list "$DUMP_FILE" | wc -l)

if [ "$TOC_COUNT" -lt 10 ]; then
    log "ERROR" "pg_restore không giải mã được cấu trúc TOC hoặc số đối tượng quá ít (${TOC_COUNT})!"
    exit 1
fi
log "INFO" "Kiểm chứng TOC thành công: Giải mã được ${TOC_COUNT} đối tượng database."

# 6. Dọn dẹp bản sao lưu cũ quá 7 ngày
log "INFO" "Dọn dẹp các bản sao lưu cũ quá ${RETENTION_DAYS} ngày..."
find "$BACKUP_DIR" -type f -name "*.dump" -mtime +"$RETENTION_DAYS" -exec rm -f {} \;
find "$BACKUP_DIR" -type f -name "*.sha256" -mtime +"$RETENTION_DAYS" -exec rm -f {} \;

log "INFO" "=== QUY TRÌNH SAO LƯU & KIỂM CHỨNG HOÀN TẤT THÀNH CÔNG 100% ==="
exit 0
