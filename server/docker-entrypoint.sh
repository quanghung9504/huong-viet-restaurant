#!/bin/sh
set -e

echo "🚀 [Docker Entrypoint] Đang chạy Prisma migrate deploy..."
/app/node_modules/.bin/prisma migrate deploy --schema=/app/server/prisma/schema.prisma

echo "🔄 [Docker Entrypoint] Đồng bộ schema và kiểm tra khởi tạo dữ liệu ban đầu..."
node /app/server/scripts/docker_sync_and_seed.cjs

echo "✅ [Docker Entrypoint] Sẵn sàng khởi động máy chủ Node.js..."
exec "$@"
