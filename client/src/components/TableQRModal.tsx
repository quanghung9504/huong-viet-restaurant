import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { QrCode, Copy, Check, ExternalLink, Printer, X, AlertCircle } from 'lucide-react';

interface TableQRCardProps {
  tableCode: string;
  areaName?: string;
  branchId?: string | null;
  sessionToken?: string | null;
  compact?: boolean;
}

export function buildTableQRUrl(
  tableCode: string,
  sessionToken?: string | null,
  branchId?: string | null
): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  const params = new URLSearchParams();
  params.set('table', tableCode);
  if (sessionToken) params.set('token', sessionToken);
  if (branchId) params.set('branchId', branchId);
  return `${origin}/order?${params.toString()}`;
}

export const TableQRCard: React.FC<TableQRCardProps> = ({
  tableCode,
  areaName,
  branchId,
  sessionToken,
  compact = false,
}) => {
  const [copied, setCopied] = useState(false);
  const qrUrl = buildTableQRUrl(tableCode, sessionToken, branchId);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(qrUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors in restricted browsers
    }
  };

  const handlePrintQR = () => {
    const win = window.open('', '_blank', 'width=480,height=640');
    if (!win) return;
    const svgEl = document.getElementById(`qr-svg-${tableCode}`);
    const svgHtml = svgEl ? svgEl.outerHTML : '';
    win.document.write(`
      <!doctype html>
      <html lang="vi">
        <head>
          <meta charset="utf-8" />
          <title>Mã QR Bàn ${tableCode} - Hương Việt</title>
          <style>
            body { font-family: Arial, sans-serif; text-align: center; padding: 32px; color: #292929; }
            .card { border: 2px solid #8F2635; border-radius: 8px; padding: 24px; max-width: 340px; margin: 0 auto; }
            h1 { margin: 0 0 6px; font-size: 20px; color: #8F2635; }
            h2 { margin: 0 0 14px; font-size: 26px; }
            p { font-size: 13px; color: #555; margin: 10px 0 0; }
            .qr { display: inline-block; padding: 10px; background: #fff; border: 1px solid #E5E5E5; border-radius: 8px; }
          </style>
        </head>
        <body>
          <div class="card">
            <h1>NHÀ HÀNG HƯƠNG VIỆT</h1>
            <h2>BÀN ${tableCode}</h2>
            <div class="qr">${svgHtml}</div>
            <p>${areaName ? `${areaName} • ` : ''}Quét mã QR bằng điện thoại để xem thực đơn và gọi món trực tiếp tại bàn</p>
          </div>
          <script>window.onload = function() { window.print(); }</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  if (!sessionToken) {
    return (
      <div className="p-3.5 rounded border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <div className="font-semibold">Bàn {tableCode} chưa mở phiên phục vụ</div>
          <p className="text-amber-800 mt-0.5">
            Hãy bấm <strong>Nhận bàn</strong> hoặc <strong>Tạo đơn</strong> để hệ thống cấp mã QR riêng cho lượt khách này (quét vào gọi món không cần đăng nhập).
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`border border-[#E5E5E5] rounded-lg bg-white ${compact ? 'p-3' : 'p-4'}`}>
      <div className="flex flex-col sm:flex-row items-center gap-4">
        <div className="p-2.5 bg-white border border-[#E5E5E5] rounded-md shrink-0">
          <QRCodeSVG
            id={`qr-svg-${tableCode}`}
            value={qrUrl}
            size={compact ? 128 : 168}
            level="M"
            includeMargin={false}
          />
        </div>

        <div className="flex-1 min-w-0 space-y-2.5 text-xs w-full">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#292929] flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-[#8F2635]" />
              <span>Mã QR gọi món — Bàn {tableCode}</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-medium">
              Quét gọi ngay
            </span>
          </div>

          <p className="text-[#777777] leading-relaxed">
            Khách tại bàn quét mã QR bằng camera điện thoại (hoặc mở link bên dưới) để gọi món và yêu cầu thanh toán mà <strong>không cần đăng nhập</strong>.
          </p>

          <div className="p-2 rounded bg-[#F5F5F5] border border-[#E5E5E5] font-mono text-[11px] text-[#292929] break-all select-all">
            {qrUrl}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleCopy}
              className="px-3 py-1.5 rounded border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F5F5F5] text-[#292929] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Đã sao chép' : 'Sao chép link'}</span>
            </button>

            <a
              href={qrUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded bg-[#8F2635] hover:bg-[#70202D] text-white font-semibold flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Mở trang gọi món</span>
            </a>

            <button
              type="button"
              onClick={handlePrintQR}
              className="px-3 py-1.5 rounded border border-[#E5E5E5] bg-[#FFFFFF] hover:bg-[#F5F5F5] text-[#292929] font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In mã QR</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface TableQRModalProps {
  isOpen: boolean;
  onClose: () => void;
  tableCode: string;
  areaName?: string;
  branchId?: string | null;
  sessionToken?: string | null;
}

export const TableQRModal: React.FC<TableQRModalProps> = ({
  isOpen,
  onClose,
  tableCode,
  areaName,
  branchId,
  sessionToken,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#292929]/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#FFFFFF] border border-[#E5E5E5] rounded-lg shadow-xl w-full max-w-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[#E5E5E5] bg-[#F5F5F5] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-[#8F2635]" />
            <h3 className="text-sm font-bold text-[#292929]">
              Mã QR Gọi Món Tại Bàn {tableCode}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#777777] hover:text-[#292929] rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          <TableQRCard
            tableCode={tableCode}
            areaName={areaName}
            branchId={branchId}
            sessionToken={sessionToken}
          />
        </div>
      </div>
    </div>
  );
};
