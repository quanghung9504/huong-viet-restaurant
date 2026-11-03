import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import {
  Users,
  Clock,
  Search,
  Filter,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  LayoutGrid,
  Map as MapIcon,
  X,
  Phone,
  Calendar,
  UtensilsCrossed,
  Receipt,
  UserCheck,
  ChevronRight,
  Info,
  Layers,
  ArrowRightLeft,
  FilePlus,
  Plus,
  Minus,
  Crosshair,
  Crown,
  ChevronDown,
  Compass,
  Move,
  Save,
  Undo2,
  Play,
  Pause,
  Eye,
  EyeOff,
  FastForward,
  Link as LinkIcon,
  Coffee,
  Sparkle,
  ChefHat,
  Power,
} from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import { Table, Reservation } from '../types';
import { useAuth } from '../context/AuthContext';
import { getTableImage, getTableEffectiveStatus } from './QROrderPage';
import {
  WaiterSprite,
  ChefSprite,
  HostSprite,
  CleanerSprite,
  SeatedGuestSprite,
} from '../components/characters/CharacterSprites';

// Tọa độ bản vẽ kiến trúc chuẩn hóa 100% theo mặt bằng thực tế floorplan.jpg (tỷ lệ 0-1000)
// Tương ứng chính xác với 10 bàn thực tế trong cơ sở dữ liệu PostgreSQL
const DEFAULT_BLUEPRINT_COORDS: Record<string, { x: number; y: number }> = {
  // Sân Vườn Sinh Thái (Top Zone: y 140-260)
  'SV-01': { x: 448, y: 160 }, // Dưới dù ngoài trời 1 - 4 chỗ
  'SV-02': { x: 585, y: 160 }, // Dưới dù ngoài trời 2 - 4 chỗ
  'SV-03': { x: 655, y: 250 }, // Bàn tròn sân vườn - 6 chỗ

  // Phòng VIP Hoàng Gia (Middle Left Rooms: y 440-490)
  'VIP-01': { x: 128, y: 460 }, // Phòng VIP Hoàng Gia 1 (Bàn tròn 8 chỗ)
  'VIP-02': { x: 295, y: 475 }, // Phòng VIP Hoàng Gia 2 (Bàn tiệc dài 12 chỗ)

  // Sảnh Trệt (Trong nhà) (Main Dining Hall: x 400-600, y 380-600)
  'B01': { x: 410, y: 400 }, // Dãy lối đi trái - bàn 2 chỗ
  'B02': { x: 498, y: 395 }, // Dãy trên gần cửa kính - bàn 4 chỗ
  'B03': { x: 580, y: 395 }, // Dãy trên giữa - bàn 4 chỗ
  'B04': { x: 410, y: 530 }, // Dãy lối đi trái - bàn 6 chỗ
  'B05': { x: 498, y: 580 }, // Cụm bàn tiệc trung tâm - bàn 8 chỗ
};

export const ReceptionPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();

  const [dbTables, setDbTables] = useState<Table[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Position coordinates map: code -> { x, y } (0-1000 normalized)
  const [tableCoords, setTableCoords] = useState<Record<string, { x: number; y: number }>>(DEFAULT_BLUEPRINT_COORDS);
  const [initialCoords, setInitialCoords] = useState<Record<string, { x: number; y: number }>>(DEFAULT_BLUEPRINT_COORDS);

  // Layout editing states
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [draggedCode, setDraggedCode] = useState<string | null>(null);
  const [savingLayout, setSavingLayout] = useState<boolean>(false);
  const floorPlanRef = useRef<HTMLDivElement>(null);

  // Filters & layout controls
  const [selectedArea, setSelectedArea] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'2d' | 'grid'>('2d');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [showAreasOverlay, setShowAreasOverlay] = useState<boolean>(true);

  // Active selected table (defaults to B05 to match input_file_0.png)
  const [selectedCode, setSelectedCode] = useState<string>('B05');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Character Simulation Controls & Visibility States
  const [simActive, setSimActive] = useState<boolean>(true);
  const [simPaused, setSimPaused] = useState<boolean>(false);
  const [simSpeed, setSimSpeed] = useState<number>(1);
  const [showGuests, setShowGuests] = useState<boolean>(true);
  const [showStaff, setShowStaff] = useState<boolean>(true);
  const [isTabHidden, setIsTabHidden] = useState<boolean>(false);

  // Simulation Animated Characters Multi-Zone Waypoint States (0-1000 scale)
  // 1. Waiter 1 (Bồi bàn Nam - Phục vụ Sảnh chính & Phòng VIP)
  const [waiter1, setWaiter1] = useState<{
    x: number;
    y: number;
    state: 'idle' | 'walking' | 'serving';
    dir: 'left' | 'right';
    target?: string;
  }>({ x: 330, y: 730, state: 'serving', dir: 'right', target: 'Quầy Pass' });

  // 2. Waiter 2 (Bồi bàn Nữ - Phục vụ Sảnh chính & Sân vườn)
  const [waiter2, setWaiter2] = useState<{
    x: number;
    y: number;
    state: 'idle' | 'walking' | 'serving';
    dir: 'left' | 'right';
    target?: string;
  }>({ x: 580, y: 490, state: 'walking', dir: 'right', target: 'Sân vườn' });

  // 3. Head Chef (Bếp trưởng - Thao tác chế biến tại bếp nấu)
  const [headChef, setHeadChef] = useState<{
    x: number;
    y: number;
    state: 'cooking' | 'prep';
    dir: 'left' | 'right';
  }>({ x: 180, y: 880, state: 'cooking', dir: 'right' });

  // 4. Expediter Chef (Đầu bếp tiếp thực - Di chuyển giữa bàn chuẩn bị và quầy Pass)
  const [expediter, setExpediter] = useState<{
    x: number;
    y: number;
    state: 'prep' | 'pass';
    dir: 'left' | 'right';
  }>({ x: 230, y: 820, state: 'prep', dir: 'right' });

  // 5. Hostess (Lễ tân đón khách tại tiền sảnh / lối vào chính)
  const [host, setHost] = useState<{
    x: number;
    y: number;
    state: 'greeting' | 'idle';
  }>({ x: 680, y: 810, state: 'greeting' });

  // 6. Cleaner (Nhân viên dọn dẹp bàn CLEANING hoặc nghỉ tại trạm tiện ích)
  const [cleaner, setCleaner] = useState<{
    x: number;
    y: number;
    state: 'cleaning' | 'walking';
    dir: 'left' | 'right';
    targetTable?: string;
  }>({ x: 430, y: 790, state: 'walking', dir: 'left', targetTable: undefined });

  // Tab visibility detection to optimize performance & pause animations when backgrounded
  useEffect(() => {
    const handleVisibility = () => setIsTabHidden(document.hidden);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const [tablesData, resData] = await Promise.all([
        api.getTables(user?.branchId || undefined),
        api.getReservations(user?.branchId || undefined),
      ]);
      setDbTables(tablesData || []);
      setReservations(resData || []);

      // Initialize coordinates from DB or architectural blueprint
      const mergedCoords: Record<string, { x: number; y: number }> = { ...DEFAULT_BLUEPRINT_COORDS };
      if (Array.isArray(tablesData)) {
        tablesData.forEach((t) => {
          if (t.code && typeof t.positionX === 'number' && typeof t.positionY === 'number') {
            // Chỉ nhận tọa độ DB nếu đã được hiệu chỉnh chính xác (không dùng tọa độ seed cũ lệch mặt bằng)
            if (t.positionX >= 100 && t.positionY >= 140) {
              mergedCoords[t.code] = { x: t.positionX, y: t.positionY };
            }
          }
        });
      }
      setTableCoords(mergedCoords);
      setInitialCoords(mergedCoords);
    } catch (err: any) {
      console.error('Lỗi tải dữ liệu bàn:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();

    const socket = getSocket();
    const handleStatusChanged = (updatedTable: any) => {
      setDbTables((prev) =>
        prev.map((t) => (t.id === updatedTable.id ? { ...t, ...updatedTable } : t))
      );
    };

    const handleLayoutUpdated = (updatedTables: any[]) => {
      setTableCoords((prev) => {
        const next = { ...prev };
        updatedTables.forEach((t) => {
          if (t.code && typeof t.positionX === 'number' && typeof t.positionY === 'number') {
            next[t.code] = { x: t.positionX, y: t.positionY };
          }
        });
        return next;
      });
    };

    socket.on('table:status_changed', handleStatusChanged);
    socket.on('table:layout_updated', handleLayoutUpdated);

    return () => {
      socket.off('table:status_changed', handleStatusChanged);
      socket.off('table:layout_updated', handleLayoutUpdated);
    };
  }, [user?.branchId]);



  // Drag-and-drop Layout Handler
  const handleMouseDown = (code: string, e: React.MouseEvent) => {
    if (!isEditMode) return;
    e.preventDefault();
    setDraggedCode(code);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isEditMode || !draggedCode || !floorPlanRef.current) return;
    const rect = floorPlanRef.current.getBoundingClientRect();
    const rawX = ((e.clientX - rect.left) / rect.width) * 1000;
    const rawY = ((e.clientY - rect.top) / rect.height) * 1000;

    // Clamp coordinates within 50 to 950
    const clampedX = Math.round(Math.max(50, Math.min(950, rawX)));
    const clampedY = Math.round(Math.max(50, Math.min(950, rawY)));

    setTableCoords((prev) => ({
      ...prev,
      [draggedCode]: { x: clampedX, y: clampedY },
    }));
  };

  const handleMouseUp = () => {
    if (draggedCode) setDraggedCode(null);
  };

  // Save Layout to Backend DB
  const handleSaveLayout = async () => {
    try {
      setSavingLayout(true);
      const updates: Array<{ id: string; positionX: number; positionY: number }> = [];

      dbTables.forEach((t) => {
        const coord = tableCoords[t.code];
        if (coord) {
          updates.push({
            id: t.id,
            positionX: coord.x,
            positionY: coord.y,
          });
        }
      });

      if (updates.length > 0) {
        await api.updateTablePositions(updates);
      }
      setInitialCoords(tableCoords);
      setIsEditMode(false);
      showToast('Đã lưu bố cục vị trí sơ đồ bàn thành công!');
    } catch (err: any) {
      showToast('Lỗi lưu bố cục: ' + (err.message || 'Thử lại'));
    } finally {
      setSavingLayout(false);
    }
  };

  const handleCancelLayout = () => {
    setTableCoords(initialCoords);
    setIsEditMode(false);
    showToast('Đã hủy thay đổi vị trí bàn.');
  };

  const handleResetToBlueprint = () => {
    setTableCoords(DEFAULT_BLUEPRINT_COORDS);
    showToast('Đã đưa vị trí bàn về bản vẽ kiến trúc chuẩn.');
  };

  // Combine real database tables with live coords and status
  const allVisualTables = useMemo(() => {
    if (!dbTables || dbTables.length === 0) return [];
    return dbTables.map((tbl) => {
      const effectiveStatus = getTableEffectiveStatus(tbl);
      const image = getTableImage(tbl.code, tbl.area?.name, tbl.capacity);
      const coord = tableCoords[tbl.code] || DEFAULT_BLUEPRINT_COORDS[tbl.code] || {
        x: tbl.positionX || 500,
        y: tbl.positionY || 500,
      };

      return {
        ...tbl,
        code: tbl.code,
        area: tbl.area?.name || 'Sảnh Trệt (Trong nhà)',
        floor: tbl.area?.description || 'Tầng trệt',
        capacity: tbl.capacity,
        effectiveStatus,
        image,
        coordX: coord.x,
        coordY: coord.y,
        leftPercent: coord.x / 10,
        topPercent: coord.y / 10,
        dbId: tbl.id,
        isRealDbTable: true,
        isVip: tbl.code.startsWith('VIP'),
        reservations: tbl.reservations || [],
        serviceSessions: tbl.serviceSessions || [],
      };
    });
  }, [dbTables, tableCoords]);

  const allVisualTablesRef = useRef(allVisualTables);
  allVisualTablesRef.current = allVisualTables;

  // Simulation Animation Loop (Multi-Zone Waypoint Patrol along Real Walkways)
  useEffect(() => {
    if (!simActive || simPaused || isTabHidden) return;

    let step = 0;
    const intervalTime = Math.round(3200 / simSpeed);

    const interval = setInterval(() => {
      step = (step + 1) % 6;

      // 1. Waiter 1 Patrol (Nam - Sảnh Trệt & Phòng VIP qua hành lang, KHÔNG đi xuyên tường)
      // Pass (330, 730) -> Ngã ba hành lang (370, 560) -> Cửa Sảnh Trệt (450, 490) -> Phục vụ B05 (498, 540) -> Về ngã ba hành lang (370, 560) -> Phục vụ VIP-02 (295, 485)
      if (step === 0) {
        setWaiter1({ x: 330, y: 730, state: 'serving', dir: 'right', target: 'Quầy Pass' });
      } else if (step === 1) {
        setWaiter1({ x: 370, y: 560, state: 'walking', dir: 'right', target: 'Hành lang' });
      } else if (step === 2) {
        setWaiter1({ x: 450, y: 490, state: 'walking', dir: 'right', target: 'Lối Sảnh Trệt' });
      } else if (step === 3) {
        setWaiter1({ x: 498, y: 540, state: 'serving', dir: 'right', target: 'B05' });
      } else if (step === 4) {
        setWaiter1({ x: 370, y: 560, state: 'walking', dir: 'left', target: 'Hành lang VIP' });
      } else {
        setWaiter1({ x: 295, y: 485, state: 'serving', dir: 'left', target: 'VIP-02' });
      }

      // 2. Waiter 2 Patrol (Nữ - Sảnh Trệt & Sân Vườn dọc theo lối đi mở)
      // Pass (330, 730) -> Sảnh Trệt (520, 490) -> Lối Sân Vườn (580, 260) -> Phục vụ SV-03 (655, 235) -> Về lối vườn (520, 260) -> Phục vụ B03 (580, 395)
      if (step === 0) {
        setWaiter2({ x: 330, y: 730, state: 'walking', dir: 'right', target: 'Quầy Pass' });
      } else if (step === 1) {
        setWaiter2({ x: 520, y: 490, state: 'walking', dir: 'right', target: 'Sảnh Trệt' });
      } else if (step === 2) {
        setWaiter2({ x: 580, y: 260, state: 'walking', dir: 'right', target: 'Lối Sân Vườn' });
      } else if (step === 3) {
        setWaiter2({ x: 655, y: 235, state: 'serving', dir: 'right', target: 'SV-03' });
      } else if (step === 4) {
        setWaiter2({ x: 520, y: 260, state: 'walking', dir: 'left', target: 'Sân Vườn' });
      } else {
        setWaiter2({ x: 580, y: 395, state: 'serving', dir: 'left', target: 'B03' });
      }

      // 3. Head Chef (Bếp trưởng - Thao tác liên tục trong khu bếp: Nấu chảo lửa, nêm nếm)
      if (step % 2 === 0) {
        setHeadChef({ x: 180, y: 880, state: 'cooking', dir: 'right' });
      } else {
        setHeadChef({ x: 195, y: 860, state: 'prep', dir: 'left' });
      }

      // 4. Expediter Chef (Tiếp thực - Di chuyển giữa bàn sơ chế và quầy Pass ra món)
      if (step === 0 || step === 4) {
        setExpediter({ x: 230, y: 820, state: 'prep', dir: 'right' });
      } else if (step === 1 || step === 3) {
        setExpediter({ x: 280, y: 770, state: 'pass', dir: 'right' });
      } else if (step === 2) {
        setExpediter({ x: 320, y: 730, state: 'pass', dir: 'right' });
      } else {
        setExpediter({ x: 230, y: 820, state: 'prep', dir: 'left' });
      }

      // 5. Cleaner (Nhân viên dọn bàn - Tự động định vị tại bàn CLEANING, hoặc ở trạm tiện ích 430, 790)
      const cleaningTable = allVisualTablesRef.current.find((t) => t.effectiveStatus === 'CLEANING');
      if (cleaningTable) {
        const cx = Math.max(50, cleaningTable.coordX - 25);
        const cy = cleaningTable.coordY;
        setCleaner({
          x: cx,
          y: cy,
          state: 'cleaning',
          dir: 'right',
          targetTable: cleaningTable.code,
        });
      } else {
        setCleaner({
          x: 430,
          y: 790,
          state: 'walking',
          dir: 'left',
          targetTable: undefined,
        });
      }
    }, intervalTime);

    return () => clearInterval(interval);
  }, [simActive, simPaused, simSpeed, isTabHidden]);

  // Filtered tables by standardized area and search query
  const displayedTables = useMemo(() => {
    return allVisualTables.filter((tbl) => {
      if (selectedArea !== 'all' && tbl.area !== selectedArea) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return tbl.code.toLowerCase().includes(q) || tbl.area.toLowerCase().includes(q);
      }
      return true;
    });
  }, [allVisualTables, selectedArea, searchQuery]);

  // Statistics
  const stats = useMemo(() => {
    const total = allVisualTables.length;
    const available = allVisualTables.filter((t) => t.effectiveStatus === 'AVAILABLE').length;
    const occupied = allVisualTables.filter((t) => t.effectiveStatus === 'OCCUPIED').length;
    const reserved = allVisualTables.filter((t) => t.effectiveStatus === 'RESERVED').length;
    return { total, available, occupied, reserved };
  }, [allVisualTables]);

  const currentTable = useMemo(() => {
    const found = allVisualTables.find((t) => t.code === selectedCode);
    return found || allVisualTables[0] || (dbTables[0] as any) || null;
  }, [allVisualTables, selectedCode, dbTables]);

  // Check if current table is part of a merged cluster
  const mergedClusterInfo = useMemo(() => {
    if (!currentTable) return null;
    // Check if table's active reservation has mergedTableIds
    const res = currentTable.reservations?.[0];
    if (res?.mergedTableIds) {
      try {
        const ids: string[] = JSON.parse(res.mergedTableIds);
        const related = allVisualTables.filter((t) => ids.includes(t.dbId || ''));
        if (related.length > 1) {
          return {
            tableCodes: related.map((t) => t.code),
            totalCapacity: related.reduce((sum, t) => sum + t.capacity, 0),
            guestCount: res.guestCount,
            reservationCode: res.reservationCode,
            guestName: res.guestName,
          };
        }
      } catch {}
    }
    return null;
  }, [currentTable, allVisualTables]);

  // Calculate seated guests geometry around table (Round vs Rectangular)
  const getSeatedGuestsLayout = (tbl: any, tableIndex: number) => {
    const activeSession = tbl.serviceSessions?.find(
      (s: any) => s.status === 'OPEN' || s.status === 'PAYMENT_PENDING'
    );
    const activeReservation = tbl.reservations?.find(
      (r: any) => r.status === 'CONFIRMED' || r.status === 'PENDING'
    );

    const count =
      activeSession?.guestCount ||
      activeReservation?.guestCount ||
      Math.min(tbl.capacity, 4);

    const isRound = tbl.code === 'SV-03' || tbl.code === 'VIP-01';
    const positions: Array<{ x: number; y: number; variant: 1 | 2 | 3 | 4 }> = [];

    if (isRound) {
      const radius = 28;
      for (let i = 0; i < count; i++) {
        const angle = (2 * Math.PI * i) / count - Math.PI / 2;
        const x = Math.round(Math.cos(angle) * radius);
        const y = Math.round(Math.sin(angle) * radius);
        const variant = ((((tableIndex * 3) + i) % 4) + 1) as 1 | 2 | 3 | 4;
        positions.push({ x, y, variant });
      }
    } else {
      if (count <= 2) {
        positions.push({ x: 0, y: -26, variant: 1 });
        if (count === 2) positions.push({ x: 0, y: 26, variant: 2 });
      } else if (count <= 4) {
        positions.push({ x: -18, y: -26, variant: 1 });
        positions.push({ x: 18, y: -26, variant: 2 });
        if (count >= 3) positions.push({ x: -18, y: 26, variant: 3 });
        if (count >= 4) positions.push({ x: 18, y: 26, variant: 4 });
      } else if (count <= 6) {
        positions.push({ x: -24, y: -26, variant: 1 });
        positions.push({ x: 0, y: -26, variant: 2 });
        positions.push({ x: 24, y: -26, variant: 3 });
        positions.push({ x: -24, y: 26, variant: 4 });
        if (count >= 5) positions.push({ x: 0, y: 26, variant: 1 });
        if (count >= 6) positions.push({ x: 24, y: 26, variant: 2 });
      } else {
        positions.push({ x: -30, y: -26, variant: 1 });
        positions.push({ x: -10, y: -26, variant: 2 });
        positions.push({ x: 10, y: -26, variant: 3 });
        positions.push({ x: 30, y: -26, variant: 4 });
        positions.push({ x: -30, y: 26, variant: 2 });
        positions.push({ x: -10, y: 26, variant: 1 });
        positions.push({ x: 10, y: 26, variant: 4 });
        positions.push({ x: 30, y: 26, variant: 3 });
        if (count >= 9) positions.push({ x: -44, y: 0, variant: 1 });
        if (count >= 10) positions.push({ x: 44, y: 0, variant: 2 });
      }
    }

    return positions;
  };

  // Chuẩn hóa tên nhãn trạng thái ngắn gọn theo yêu cầu
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'AVAILABLE':
        return { label: 'Trống', bg: 'bg-[#16a34a]', text: 'text-[#16a34a]', badgeBg: 'bg-emerald-100 text-emerald-800' };
      case 'OCCUPIED':
        return { label: 'Đang phục vụ', bg: 'bg-[#ea580c]', text: 'text-[#ea580c]', badgeBg: 'bg-amber-100 text-amber-800' };
      case 'RESERVED':
        return { label: 'Đã đặt trước', bg: 'bg-[#2563eb]', text: 'text-[#2563eb]', badgeBg: 'bg-blue-100 text-blue-800' };
      case 'CLEANING':
        return { label: 'Đang dọn', bg: 'bg-[#9333ea]', text: 'text-[#9333ea]', badgeBg: 'bg-purple-100 text-purple-800' };
      case 'MAINTENANCE':
        return { label: 'Bảo trì', bg: 'bg-[#e11d48]', text: 'text-[#e11d48]', badgeBg: 'bg-rose-100 text-rose-800' };
      default:
        return { label: 'Trống', bg: 'bg-[#16a34a]', text: 'text-[#16a34a]', badgeBg: 'bg-emerald-100 text-emerald-800' };
    }
  };

  const handleCheckInAction = () => {
    if (!isAuthenticated) {
      showToast('Vui lòng đăng nhập với tài khoản Lễ tân / Bồi bàn để thực hiện check-in bàn.');
      return;
    }
    if (!currentTable) return;
    showToast(`Đã ghi nhận yêu cầu Check-in cho bàn ${currentTable.code}.`);
  };

  const handleCreateOrderAction = () => {
    if (!currentTable) return;
    navigate(`/order?table=${currentTable.code}`);
  };

  const handleUpdateStatus = async (newStatus: 'AVAILABLE' | 'OCCUPIED' | 'CLEANING' | 'MAINTENANCE') => {
    if (!currentTable?.dbId) return;
    try {
      await api.updateTableStatus(currentTable.dbId, newStatus);
      showToast(`Đã chuyển bàn ${currentTable.code} sang trạng thái "${getStatusColor(newStatus).label}".`);
      loadData();
    } catch (err: any) {
      showToast(`Lỗi cập nhật: ${err.message || 'Thử lại'}`);
    }
  };

  const canEditLayout = user?.role === 'SUPER_ADMIN' || user?.role === 'MANAGER' || user?.role === 'ADMIN' || user?.role === 'RESTAURANT_MANAGER';

  return (
    <div className="space-y-5 pb-12 select-none">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 right-6 z-50 bg-stone-900/95 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xl border border-white/20 animate-in fade-in slide-in-from-top-2">
          {toastMsg}
        </div>
      )}

      {/* 1. TOP HEADER & DATE PICKER */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-1 border-b border-stone-200/80">
        <div>
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#a3481e]" />
            <h1 className="text-xl sm:text-2xl font-bold font-serif text-stone-900 tracking-tight">
              Sơ đồ bàn nhà hàng
            </h1>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Mặt bằng 2D trực quan, kiểm soát vị trí thực tế và mô phỏng luồng phục vụ thời gian thực
          </p>
        </div>

        {/* Date Selector & Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-stone-200/90 text-xs shadow-2xs">
            <span className="font-semibold text-stone-800">📅 Thứ 5, 23/10/2026</span>
            <span className="text-stone-300">|</span>
            <span className="font-semibold text-stone-800">🕒 18:30</span>
          </div>

          <Link
            to="/reservation"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-stone-50 text-xs font-bold text-stone-700 border border-stone-200/90 shadow-2xs transition-all"
          >
            <span>Đặt bàn mới</span>
          </Link>

          {canEditLayout && (
            <button
              onClick={() => setIsEditMode(!isEditMode)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-2xs ${
                isEditMode
                  ? 'bg-amber-600 text-white border border-amber-600 animate-pulse'
                  : 'bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-300'
              }`}
            >
              <Move className="w-3.5 h-3.5" />
              <span>{isEditMode ? 'Đang chỉnh sửa' : 'Chỉnh sửa mặt bằng'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Edit Mode Sticky Bar */}
      {isEditMode && (
        <div className="p-3 bg-amber-50 border border-amber-300 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2 font-medium">
            <Move className="w-4 h-4 text-amber-600 animate-bounce" />
            <span>
              <strong>Chế độ điều chỉnh vị trí bàn:</strong> Kéo thả các bàn đến vị trí thực tế trên sơ đồ kiến trúc. Nhấn Lưu để lưu vào hệ thống.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleResetToBlueprint}
              className="px-3 py-1.5 bg-white hover:bg-amber-100 border border-amber-300 rounded-xl font-bold flex items-center gap-1"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Khôi phục vị trí chuẩn
            </button>
            <button
              onClick={handleCancelLayout}
              className="px-3 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-800 rounded-xl font-bold"
            >
              Hủy
            </button>
            <button
              onClick={handleSaveLayout}
              disabled={savingLayout}
              className="px-4 py-1.5 bg-[#a3481e] hover:bg-[#8a3311] text-white rounded-xl font-bold flex items-center gap-1 shadow-xs disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {savingLayout ? 'Đang lưu...' : 'Lưu bố cục'}
            </button>
          </div>
        </div>
      )}

      {/* 2. STATS OVERVIEW CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="bg-white p-3.5 rounded-2xl border border-stone-200/80 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-stone-100 flex items-center justify-center text-stone-600 shrink-0">
            <UtensilsCrossed className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-medium text-stone-500 block">Tổng số bàn</span>
            <span className="text-xl font-extrabold text-stone-900 font-mono">{stats.total}</span>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-stone-200/80 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-[#16a34a] shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-medium text-stone-500 block">Trống sẵn sàng</span>
            <span className="text-xl font-extrabold text-[#16a34a] font-mono">{stats.available}</span>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-stone-200/80 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-[#ea580c] shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-medium text-stone-500 block">Đang dùng bữa</span>
            <span className="text-xl font-extrabold text-[#ea580c] font-mono">{stats.occupied}</span>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-stone-200/80 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-[#2563eb] shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] font-medium text-stone-500 block">Đã đặt trước</span>
            <span className="text-xl font-extrabold text-[#2563eb] font-mono">{stats.reserved}</span>
          </div>
        </div>
      </div>

      {/* 3. CONTROLS BAR: FILTER, VIEW MODE, SEARCH, ZOOM, SIMULATION */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-2.5 rounded-2xl border border-stone-200/80 shadow-2xs">
        {/* Left: Area Filter & View mode */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-stone-50 px-3 py-1.5 rounded-xl border border-stone-200 text-xs">
            <MapIcon className="w-3.5 h-3.5 text-stone-500" />
            <select
              value={selectedArea}
              onChange={(e) => setSelectedArea(e.target.value)}
              className="bg-transparent font-bold text-stone-800 focus:outline-none cursor-pointer"
            >
              <option value="all">Tất cả khu vực</option>
              <option value="Sảnh Trệt (Trong nhà)">Sảnh Trệt (Trong nhà)</option>
              <option value="Sân Vườn Sinh Thái">Sân Vườn Sinh Thái</option>
              <option value="Phòng VIP Hoàng Gia">Phòng VIP Hoàng Gia</option>
            </select>
          </div>

          <div className="flex items-center bg-stone-100 p-1 rounded-xl">
            <button
              onClick={() => setViewMode('2d')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === '2d'
                  ? 'bg-[#a3481e] text-white shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Mặt bằng 2D</span>
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'grid'
                  ? 'bg-[#a3481e] text-white shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Thẻ lưới</span>
            </button>
          </div>
        </div>

        {/* Center: Character Simulation Controls */}
        {viewMode === '2d' && (
          <div
            className="flex flex-wrap items-center gap-1.5 bg-[#faf8f5] px-2.5 py-1 rounded-xl border border-stone-200 text-xs shadow-2xs"
            title="Bảng điều khiển mô phỏng nhân vật & phục vụ 2D"
          >
            {/* Power On/Off */}
            <button
              onClick={() => setSimActive(!simActive)}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold transition-all ${
                simActive
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'bg-stone-200 hover:bg-stone-300 text-stone-600'
              }`}
              title={simActive ? 'Tắt mô phỏng' : 'Bật mô phỏng'}
            >
              <Power className="w-3 h-3" />
              <span>{simActive ? 'Mô phỏng: Bật' : 'Mô phỏng: Tắt'}</span>
            </button>

            {simActive && (
              <>
                {/* Pause / Resume */}
                <button
                  onClick={() => setSimPaused(!simPaused)}
                  className={`p-1 rounded-lg text-xs font-bold transition-colors ${
                    simPaused
                      ? 'bg-amber-100 text-amber-700 hover:bg-amber-200'
                      : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                  title={simPaused ? 'Tiếp tục mô phỏng' : 'Tạm dừng mô phỏng'}
                >
                  {simPaused ? <Play className="w-3.5 h-3.5 text-emerald-600 fill-emerald-600" /> : <Pause className="w-3.5 h-3.5 text-amber-600 fill-amber-600" />}
                </button>

                {/* Speed buttons */}
                <div className="flex items-center bg-stone-200/80 p-0.5 rounded-lg text-[10px] font-bold">
                  {[1, 1.5, 2].map((sp) => (
                    <button
                      key={sp}
                      onClick={() => setSimSpeed(sp)}
                      className={`px-1.5 py-0.5 rounded transition-all ${
                        simSpeed === sp
                          ? 'bg-white text-stone-900 shadow-2xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                      title={`Tốc độ ${sp}x`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>

                <div className="w-[1px] h-4 bg-stone-300 mx-0.5" />

                {/* Toggle Show/Hide Guests */}
                <button
                  onClick={() => setShowGuests(!showGuests)}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold transition-all ${
                    showGuests
                      ? 'bg-amber-500/15 text-amber-900 border border-amber-500/30'
                      : 'bg-stone-100 text-stone-400 line-through'
                  }`}
                  title={showGuests ? 'Ẩn khách ngồi bàn' : 'Hiện khách ngồi bàn'}
                >
                  <Users className="w-3 h-3 text-amber-700" />
                  <span>Khách</span>
                </button>

                {/* Toggle Show/Hide Staff */}
                <button
                  onClick={() => setShowStaff(!showStaff)}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold transition-all ${
                    showStaff
                      ? 'bg-blue-500/15 text-blue-900 border border-blue-500/30'
                      : 'bg-stone-100 text-stone-400 line-through'
                  }`}
                  title={showStaff ? 'Ẩn nhân viên (bồi bàn, đầu bếp, lễ tân, dọn dẹp)' : 'Hiện nhân viên'}
                >
                  <UtensilsCrossed className="w-3 h-3 text-blue-700" />
                  <span>Nhân viên</span>
                </button>
              </>
            )}
          </div>
        )}

        {/* Right: Search box + Zoom buttons */}
        <div className="flex items-center gap-2">
          <div className="relative min-w-[150px]">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm bàn..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#a3481e] font-medium"
            />
          </div>

          <div className="flex items-center gap-1 text-stone-600">
            <button
              onClick={() => setZoomLevel((z) => Math.min(1.3, z + 0.1))}
              className="w-7 h-7 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 flex items-center justify-center text-xs font-bold"
              title="Phóng to"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setZoomLevel((z) => Math.max(0.8, z - 0.1))}
              className="w-7 h-7 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 flex items-center justify-center text-xs font-bold"
              title="Thu nhỏ"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setZoomLevel(1)}
              className="w-7 h-7 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 flex items-center justify-center text-xs font-bold"
              title="Đưa về mặc định"
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 4. MAIN WORKSPACE: SPLIT SCREEN (2D FLOOR PLAN + RIGHT DETAIL PANEL) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT / CENTER: 2D FLOOR PLAN OR GRID VIEW */}
        <div className="lg:col-span-8 bg-white rounded-3xl border border-stone-200/90 shadow-sm p-4 overflow-hidden flex flex-col">
          {viewMode === '2d' ? (
            <div>
              {/* Floor Plan Container */}
              <div
                ref={floorPlanRef}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                className={`relative w-full overflow-hidden rounded-2xl bg-[#0d130e] border border-stone-200/80 aspect-[16/10] max-h-[680px] ${
                  isEditMode ? 'cursor-crosshair ring-2 ring-amber-400' : ''
                }`}
              >
                {/* 2D Architectural Top-Down Visual Floor Plan Image */}
                <img
                  src="/images/floorplan.jpg"
                  alt="Sơ đồ mặt bằng 2D nhà hàng Hương Việt"
                  className="w-full h-full object-cover transition-transform duration-200 pointer-events-none"
                  style={{
                    transform: `scale(${zoomLevel})`,
                    transformOrigin: 'center center',
                  }}
                />

                {/* Khu vực chuẩn hóa kiến trúc trên mặt bằng thực tế */}
                {showAreasOverlay && (
                  <>
                    {/* 1. Sân Vườn Sinh Thái: Khu vườn cây xanh góc trên */}
                    <div
                      style={{ top: '6%', left: '20%' }}
                      className="absolute bg-emerald-950/85 backdrop-blur-md text-emerald-200 text-[11px] font-bold px-3 py-1 rounded-xl border border-emerald-500/30 shadow-lg pointer-events-none flex items-center gap-1.5"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                      <span>Sân Vườn Sinh Thái</span>
                    </div>

                    {/* 2. Phòng VIP Hoàng Gia 1: Phòng VIP bên trái (Bàn tròn 8 chỗ) */}
                    <div
                      style={{ top: '32%', left: '12.8%', transform: 'translateX(-50%)' }}
                      className="absolute bg-amber-950/85 backdrop-blur-md text-amber-200 text-[11px] font-bold px-2.5 py-1 rounded-xl border border-amber-500/30 shadow-lg pointer-events-none flex items-center gap-1"
                    >
                      <Crown className="w-3 h-3 text-amber-400" />
                      <span>Phòng VIP Hoàng Gia (VIP-01)</span>
                    </div>

                    {/* 3. Phòng VIP Hoàng Gia 2: Phòng VIP giữa (Bàn chữ nhật 12 chỗ) */}
                    <div
                      style={{ top: '32%', left: '29.5%', transform: 'translateX(-50%)' }}
                      className="absolute bg-amber-950/85 backdrop-blur-md text-amber-200 text-[11px] font-bold px-2.5 py-1 rounded-xl border border-amber-500/30 shadow-lg pointer-events-none flex items-center gap-1"
                    >
                      <Crown className="w-3 h-3 text-amber-400" />
                      <span>Phòng VIP Hoàng Gia (VIP-02)</span>
                    </div>

                    {/* 4. Sảnh Trệt (Trong nhà): Gian trung tâm gỗ cao cấp */}
                    <div
                      style={{ top: '32%', left: '65%', transform: 'translateX(-50%)' }}
                      className="absolute bg-stone-900/85 backdrop-blur-md text-white text-[11px] font-bold px-3 py-1 rounded-xl border border-white/20 shadow-lg pointer-events-none flex items-center gap-1.5"
                    >
                      <UtensilsCrossed className="w-3 h-3 text-amber-400" />
                      <span>Sảnh Trệt (Trong nhà)</span>
                    </div>

                    {/* 5. Khu Bếp & Chế Biến: Khu bếp inox chế biến góc dưới bên trái */}
                    <div
                      style={{ top: '72%', left: '18%', transform: 'translateX(-50%)' }}
                      className="absolute bg-stone-900/85 backdrop-blur-md text-orange-200 text-[11px] font-bold px-3 py-1 rounded-xl border border-orange-500/30 shadow-lg pointer-events-none flex items-center gap-1.5"
                    >
                      <Coffee className="w-3 h-3 text-orange-400" />
                      <span>Khu Bếp & Chế Biến</span>
                    </div>

                    {/* 6. Khu Vệ Sinh: Cạnh lối vào và khu bếp */}
                    <div
                      style={{ top: '80%', left: '43%', transform: 'translateX(-50%)' }}
                      className="absolute bg-stone-900/85 backdrop-blur-md text-stone-200 text-[10px] font-bold px-2.5 py-1 rounded-xl border border-stone-600 shadow-lg pointer-events-none"
                    >
                      <span>Khu Vệ Sinh</span>
                    </div>

                    {/* 7. Lối Vào Chính / Tiền Sảnh: Tiếp tân hồ nước */}
                    <div
                      style={{ top: '79%', left: '68%', transform: 'translateX(-50%)' }}
                      className="absolute bg-stone-900/85 backdrop-blur-md text-amber-200 text-[11px] font-bold px-3 py-1 rounded-full border border-amber-400/40 shadow-lg flex items-center gap-1 pointer-events-none"
                    >
                      <span className="text-amber-400">↑</span>
                      <span>Lối Vào Chính / Tiền Sảnh</span>
                    </div>
                  </>
                )}

                {/* Interactive Layer: Tables & Animated Characters */}
                <div
                  className="absolute inset-0 pointer-events-auto transition-transform duration-200"
                  style={{
                    transform: `scale(${zoomLevel})`,
                    transformOrigin: 'center center',
                  }}
                >
                  {/* ANIMATED CHARACTERS SIMULATION LAYER (Mô phỏng vị trí luồng nhân viên đa khu vực) */}
                  {simActive && showStaff && (
                    <>
                      {/* 1. Bếp trưởng tại Khu Bếp (Stove Station - Nấu chảo lửa & nêm nếm) */}
                      <div
                        style={{
                          position: 'absolute',
                          left: `${headChef.x / 10}%`,
                          top: `${headChef.y / 10}%`,
                          transform: 'translate(-50%, -50%)',
                          transition: `all ${1.4 / simSpeed}s ease-in-out`,
                        }}
                        className="z-25"
                      >
                        <ChefSprite
                          role="head_chef"
                          state={headChef.state}
                          direction={headChef.dir}
                          speed={simSpeed}
                          isPaused={simPaused}
                        />
                      </div>

                      {/* 2. Đầu bếp tiếp thực quầy Pass (Expediter di chuyển liên tục giữa bàn sơ chế và quầy ra món) */}
                      <div
                        style={{
                          position: 'absolute',
                          left: `${expediter.x / 10}%`,
                          top: `${expediter.y / 10}%`,
                          transform: 'translate(-50%, -50%)',
                          transition: `all ${3.2 / simSpeed}s ease-in-out`,
                        }}
                        className="z-25"
                      >
                        <ChefSprite
                          role="expediter"
                          state={expediter.state}
                          direction={expediter.dir}
                          speed={simSpeed}
                          isPaused={simPaused}
                        />
                      </div>

                      {/* 3. Waiter 1 (Bồi bàn Nam tuần tra Sảnh chính & Phòng VIP) */}
                      <div
                        style={{
                          position: 'absolute',
                          left: `${waiter1.x / 10}%`,
                          top: `${waiter1.y / 10}%`,
                          transform: 'translate(-50%, -50%)',
                          transition: `all ${3.2 / simSpeed}s ease-in-out`,
                        }}
                        className="z-25"
                      >
                        <WaiterSprite
                          gender="male"
                          state={waiter1.state}
                          direction={waiter1.dir}
                          targetTable={waiter1.target}
                          speed={simSpeed}
                          isPaused={simPaused}
                        />
                      </div>

                      {/* 4. Waiter 2 (Bồi bàn Nữ tuần tra Sảnh chính & Sân vườn) */}
                      <div
                        style={{
                          position: 'absolute',
                          left: `${waiter2.x / 10}%`,
                          top: `${waiter2.y / 10}%`,
                          transform: 'translate(-50%, -50%)',
                          transition: `all ${3.2 / simSpeed}s ease-in-out`,
                        }}
                        className="z-25"
                      >
                        <WaiterSprite
                          gender="female"
                          state={waiter2.state}
                          direction={waiter2.dir}
                          targetTable={waiter2.target}
                          speed={simSpeed}
                          isPaused={simPaused}
                        />
                      </div>

                      {/* 5. Nhân viên dọn bàn Cleaner tại bàn CLEANING */}
                      <div
                        style={{
                          position: 'absolute',
                          left: `${cleaner.x / 10}%`,
                          top: `${cleaner.y / 10}%`,
                          transform: 'translate(-50%, -50%)',
                          transition: `all ${2.5 / simSpeed}s ease-in-out`,
                        }}
                        className="z-25"
                      >
                        <CleanerSprite
                          state={cleaner.state}
                          direction={cleaner.dir}
                          targetTable={cleaner.targetTable}
                          speed={simSpeed}
                          isPaused={simPaused}
                        />
                      </div>

                      {/* 6. Lễ tân Hostess đón khách tại lối vào chính */}
                      <div
                        style={{
                          position: 'absolute',
                          left: `${host.x / 10}%`,
                          top: `${host.y / 10}%`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        className="z-25"
                      >
                        <HostSprite
                          state={host.state}
                          speed={simSpeed}
                          isPaused={simPaused}
                        />
                      </div>
                    </>
                  )}

                  {/* TABLE MARKERS OVERLAID ON TOP (Tag bàn chuẩn hóa không chồng chéo) */}
                  {displayedTables.map((tbl, tblIdx) => {
                    const st = getStatusColor(tbl.effectiveStatus);
                    const isSelected = selectedCode === tbl.code;
                    const isBeingDragged = draggedCode === tbl.code;

                    return (
                      <div
                        key={tbl.code}
                        onMouseDown={(e) => handleMouseDown(tbl.code, e)}
                        onClick={() => {
                          if (!isEditMode) setSelectedCode(tbl.code);
                        }}
                        style={{
                          position: 'absolute',
                          left: `${tbl.leftPercent}%`,
                          top: `${tbl.topPercent}%`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        className={`group/tbl cursor-pointer transition-all duration-150 ${
                          isSelected ? 'scale-110 z-30' : 'hover:scale-105 z-20'
                        } ${isBeingDragged ? 'opacity-80 scale-125 z-40' : ''}`}
                      >
                        {/* Seated Guests Simulation Characters (Chỉ hiển thị khi bàn có khách OCCUPIED và showGuests được bật) */}
                        {simActive && showGuests && tbl.effectiveStatus === 'OCCUPIED' && (
                          <div className="absolute inset-0 pointer-events-none z-15">
                            {getSeatedGuestsLayout(tbl, tblIdx).map((g, gIdx) => (
                              <div
                                key={`guest-${tbl.code}-${gIdx}`}
                                style={{
                                  position: 'absolute',
                                  left: '50%',
                                  top: '50%',
                                  transform: `translate(calc(-50% + ${g.x}px), calc(-50% + ${g.y}px))`,
                                }}
                                className="pointer-events-auto"
                              >
                                <SeatedGuestSprite
                                  variant={g.variant}
                                  tableCode={tbl.code}
                                  guestIndex={gIdx}
                                  speed={simSpeed}
                                  isPaused={simPaused}
                                />
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Table Marker Visual Card (Thiết kế tinh gọn: Mã bàn · Trạng thái) */}
                        <div
                          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full backdrop-blur-md shadow-md border transition-all ${
                            isSelected
                              ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-stone-950 bg-stone-900 text-white border-amber-400 z-30'
                              : 'bg-stone-900/90 hover:bg-stone-900 border-white/20 text-white'
                          } ${isBeingDragged ? 'cursor-move ring-1 ring-dashed ring-amber-400' : ''}`}
                        >
                          {/* Table Code */}
                          <div className="flex items-center gap-0.5 font-mono font-bold text-[11px] leading-none whitespace-nowrap">
                            {tbl.isVip && <Crown className="w-2.5 h-2.5 text-amber-300" />}
                            <span>{tbl.code}</span>
                          </div>

                          <span className="text-stone-400 text-[9px]">·</span>

                          {/* Status Dot & Short Label */}
                          <div className="flex items-center gap-1 whitespace-nowrap">
                            <span className={`w-1.5 h-1.5 rounded-full ${st.bg} ${tbl.effectiveStatus === 'OCCUPIED' ? 'animate-pulse' : ''}`} />
                            <span className="text-[10px] font-medium tracking-tight text-stone-200">
                              {st.label}
                            </span>
                          </div>
                        </div>

                        {/* Tooltip on Hover */}
                        <div className="opacity-0 group-hover/tbl:opacity-100 transition-opacity pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 bg-stone-900/95 text-white text-[11px] py-2 px-3 rounded-xl shadow-xl border border-white/10 whitespace-nowrap z-50">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold font-mono text-amber-300">
                              Bàn {tbl.code}
                            </span>
                            <span className="text-stone-400">·</span>
                            <span className="text-stone-300">{tbl.capacity} chỗ</span>
                          </div>
                          <div className="text-[10px] text-stone-300 mt-0.5">{tbl.area}</div>
                          <div className="text-[10px] text-stone-300 flex items-center gap-1 mt-1 pt-1 border-t border-white/10">
                            <span className={`w-1.5 h-1.5 rounded-full ${st.bg}`} />
                            <span className="font-medium text-white">{st.label}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Floor Plan Legend */}
              <div className="mt-3 pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between text-xs text-stone-600 gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#16a34a]" />
                    <span>Trống</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#ea580c]" />
                    <span>Đang dùng bữa</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#2563eb]" />
                    <span>Đã đặt trước</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#9333ea]" />
                    <span>Đang dọn dẹp</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#e11d48]" />
                    <span>Bảo trì</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-xs text-stone-500 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showAreasOverlay}
                      onChange={(e) => setShowAreasOverlay(e.target.checked)}
                      className="rounded text-[#a3481e] focus:ring-[#a3481e]"
                    />
                    <span>Hiển thị phân khu</span>
                  </label>
                </div>
              </div>
            </div>
          ) : (
            /* GRID VIEW MODE */
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {displayedTables.map((tbl) => {
                const st = getStatusColor(tbl.effectiveStatus);
                const isSelected = selectedCode === tbl.code;

                return (
                  <div
                    key={tbl.code}
                    onClick={() => setSelectedCode(tbl.code)}
                    className={`rounded-2xl border transition-all cursor-pointer overflow-hidden ${
                      isSelected
                        ? 'border-[#a3481e] ring-2 ring-[#a3481e]/30 bg-amber-50/40 shadow-sm'
                        : 'border-stone-200 bg-white hover:border-stone-300'
                    }`}
                  >
                    <div className="relative aspect-[4/3] bg-stone-100 overflow-hidden">
                      <img
                        src={tbl.image}
                        alt={tbl.code}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-2.5 left-2.5 bg-stone-900/80 backdrop-blur-xs text-white text-xs font-mono font-bold px-2 py-0.5 rounded-md">
                        {tbl.code}
                      </div>
                      <div className={`absolute top-2.5 right-2.5 text-[10px] font-bold px-2 py-0.5 rounded-full text-white ${st.bg}`}>
                        {st.label}
                      </div>
                    </div>

                    <div className="p-3">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-xs text-stone-900">{tbl.area}</span>
                        <span className="text-[10px] font-semibold text-stone-500 flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          {tbl.capacity} chỗ
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: TABLE DETAIL PANEL (Matching input_file_0.png) */}
        {currentTable ? (
          <div className="lg:col-span-4 bg-white rounded-3xl border border-stone-200/90 shadow-sm p-5 space-y-4">
            {/* Panel Header */}
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-stone-400" />
                <h2 className="font-serif font-extrabold text-base text-stone-900">
                  Chi tiết bàn {currentTable.code}
                </h2>
              </div>
            <div className="flex items-center gap-2">
              <span
                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                  getStatusColor(currentTable.effectiveStatus).badgeBg
                }`}
              >
                {getStatusColor(currentTable.effectiveStatus).label}
              </span>
              <button
                onClick={() => setSelectedCode('B05')}
                className="text-stone-400 hover:text-stone-700 p-0.5 rounded"
                title="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Table Atmosphere Photograph - Specific for Each Table */}
          <div className="relative aspect-[16/10] w-full rounded-2xl overflow-hidden bg-stone-100 border border-stone-200/80 shadow-2xs">
            <img
              src={currentTable.image}
              alt={`Không gian bàn tiệc ${currentTable.code}`}
              className="w-full h-full object-cover"
            />
            {/* Table Code Tag Over Photo */}
            <div className="absolute bottom-2.5 left-2.5 bg-stone-900/85 backdrop-blur-xs text-white text-xs font-mono font-bold px-2.5 py-1 rounded-lg border border-white/20">
              {currentTable.code}
            </div>
          </div>

          {/* MERGED CLUSTER BANNER IF TABLE BELONGS TO MERGED GROUP */}
          {mergedClusterInfo && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-950">
              <div className="flex items-center gap-1.5 font-bold text-amber-900 mb-1">
                <LinkIcon className="w-4 h-4 text-amber-700" />
                <span>Tổ Hợp Bàn Ghép: {mergedClusterInfo.tableCodes.join(' + ')}</span>
              </div>
              <div className="text-[11px] text-amber-800">
                Tổng sức chứa: <strong>{mergedClusterInfo.totalCapacity} khách</strong> • Đặt bàn: <strong>{mergedClusterInfo.guestCount} khách</strong>
              </div>
              <div className="text-[10px] text-stone-500 font-mono mt-0.5">
                Mã: {mergedClusterInfo.reservationCode} • Khách: {mergedClusterInfo.guestName}
              </div>
            </div>
          )}

          {/* Table Basic Metrics */}
          <div className="space-y-2.5 text-xs text-stone-700">
            <div className="flex items-center justify-between">
              <span className="text-stone-500 flex items-center gap-1.5">
                <MapIcon className="w-3.5 h-3.5 text-stone-400" />
                <span>Khu vực</span>
              </span>
              <span className="font-bold text-stone-900">{currentTable.area}</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-stone-500 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-stone-400" />
                <span>Sức chứa</span>
              </span>
              <span className="font-bold text-stone-900">{currentTable.capacity} khách</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-stone-500 flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-stone-400" />
                <span>Vị trí</span>
              </span>
              <span className="font-bold text-stone-900 flex items-center gap-1">
                {currentTable.floor}
                <span className="text-[#a3481e] font-normal cursor-pointer hover:underline">
                  (xem sơ đồ)
                </span>
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-stone-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-stone-400" />
                <span>Phiên phục vụ</span>
              </span>
              <div className="text-right">
                <span className="font-mono font-bold text-stone-900 block">
                  {currentTable.serviceSessions?.length > 0 ? 'SV-ACTIVE' : 'SV-1763'}
                </span>
                <span className="text-[10px] text-stone-400 font-medium">18:45 - Hiện tại</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-stone-100">
              <span className="text-stone-500 flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-stone-400" />
                <span>Tổng tiền tạm tính</span>
              </span>
              <span className="font-extrabold text-sm text-[#a3481e] flex items-center gap-1">
                1.245.000đ
                <ChevronRight className="w-3.5 h-3.5 text-stone-400" />
              </span>
            </div>

            {/* Quick Status Control for Staff */}
            <div className="pt-2 border-t border-stone-100">
              <span className="text-[11px] font-bold text-stone-600 block mb-1.5">
                Chuyển trạng thái bàn:
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  onClick={() => handleUpdateStatus('AVAILABLE')}
                  className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border transition-all text-center ${
                    currentTable.effectiveStatus === 'AVAILABLE'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                      : 'bg-stone-50 text-stone-700 hover:bg-emerald-50 hover:text-emerald-800 border-stone-200'
                  }`}
                >
                  Trống
                </button>
                <button
                  onClick={() => handleUpdateStatus('OCCUPIED')}
                  className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border transition-all text-center ${
                    currentTable.effectiveStatus === 'OCCUPIED'
                      ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                      : 'bg-stone-50 text-stone-700 hover:bg-amber-50 hover:text-amber-800 border-stone-200'
                  }`}
                >
                  Phục vụ
                </button>
                <button
                  onClick={() => handleUpdateStatus('CLEANING')}
                  className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border transition-all text-center ${
                    currentTable.effectiveStatus === 'CLEANING'
                      ? 'bg-purple-600 text-white border-purple-600 shadow-2xs'
                      : 'bg-stone-50 text-stone-700 hover:bg-purple-50 hover:text-purple-800 border-stone-200'
                  }`}
                >
                  Đang dọn
                </button>
                <button
                  onClick={() => handleUpdateStatus('MAINTENANCE')}
                  className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border transition-all text-center ${
                    currentTable.effectiveStatus === 'MAINTENANCE'
                      ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                      : 'bg-stone-50 text-stone-700 hover:bg-rose-50 hover:text-rose-800 border-stone-200'
                  }`}
                >
                  Bảo trì
                </button>
              </div>
            </div>
          </div>

          {/* Ordered Dishes List Section */}
          <div className="pt-3 border-t border-stone-100 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                <UtensilsCrossed className="w-3.5 h-3.5 text-[#a3481e]" />
                <span>Danh sách món đã gọi (3)</span>
              </span>
              <button
                onClick={() => navigate('/order?table=' + currentTable.code)}
                className="text-[11px] font-semibold text-[#a3481e] hover:underline"
              >
                Xem tất cả
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between p-2 rounded-xl bg-stone-50 border border-stone-200/70 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src="/images/dishes/goi-cuon.jpg"
                    alt="Gỏi Cuốn Tôm Thịt Cung Đình"
                    className="w-9 h-9 rounded-lg object-cover flex-shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="font-bold text-stone-900 block truncate">
                      Gỏi Cuốn Tôm Thịt Cung Đình
                    </span>
                    <span className="text-[10px] text-stone-500">2 x 85.000đ</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between p-2 rounded-xl bg-stone-50 border border-stone-200/70 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src="/images/dishes/ca-kho-to.jpg"
                    alt="Cá Bống Kho Tộ Niêu Đất"
                    className="w-9 h-9 rounded-lg object-cover flex-shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="font-bold text-stone-900 block truncate">
                      Cá Bống Kho Tộ Niêu Đất
                    </span>
                    <span className="text-[10px] text-stone-500">1 x 165.000đ</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between p-2 rounded-xl bg-stone-50 border border-stone-200/70 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src="/images/dishes/tra-sen-vang.jpg"
                    alt="Trà Sen Vàng Hạt Sen Long Nhãn"
                    className="w-9 h-9 rounded-lg object-cover flex-shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="font-bold text-stone-900 block truncate">
                      Trà Sen Vàng Hạt Sen Long Nhãn
                    </span>
                    <span className="text-[10px] text-stone-500">2 x 55.000đ</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Upcoming Reservation Schedule Section */}
          <div className="pt-3 border-t border-stone-100 space-y-2">
            <span className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-stone-500" />
              <span>Lịch hẹn / Đặt bàn</span>
            </span>

            <div className="p-3 rounded-2xl bg-stone-50 border border-stone-200/80 text-center text-xs space-y-2">
              <p className="text-stone-500">
                {currentTable.reservations?.length > 0
                  ? `Có 1 lịch đặt bàn (${currentTable.reservations[0].guestName} - ${currentTable.reservations[0].guestCount} khách)`
                  : 'Không có lịch hẹn'}
              </p>
              <Link
                to={`/reservation?table=${currentTable.code}`}
                className="w-full py-1.5 block bg-white hover:bg-stone-100 text-stone-800 font-bold rounded-xl border border-stone-200 transition-colors shadow-2xs"
              >
                Xem thông tin đặt bàn
              </Link>
            </div>
          </div>

          {/* Action Buttons (3 Bottom Buttons) */}
          <div className="pt-2 grid grid-cols-3 gap-2">
            <button
              onClick={() => showToast(`Tính năng chuyển bàn ${currentTable.code} đã sẵn sàng.`)}
              className="py-2.5 px-2 bg-[#a3481e] hover:bg-[#8a3311] text-white rounded-xl text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-1 cursor-pointer"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Chuyển bàn</span>
            </button>

            <button
              onClick={handleCreateOrderAction}
              className="py-2.5 px-2 bg-white hover:bg-stone-50 text-stone-800 border border-stone-200 rounded-xl text-xs font-bold shadow-2xs transition-all flex items-center justify-center gap-1 cursor-pointer"
            >
              <FilePlus className="w-3.5 h-3.5 text-stone-500" />
              <span>Tạo đơn</span>
            </button>

            <button
              onClick={handleCheckInAction}
              className="py-2.5 px-2 bg-[#0f766e] hover:bg-[#115e59] text-white rounded-xl text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-1 cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Check-in</span>
            </button>
          </div>
        </div>
      ) : (
          <div className="lg:col-span-4 bg-white rounded-3xl border border-stone-200/90 shadow-sm p-8 text-center text-stone-400 flex flex-col items-center justify-center min-h-[300px]">
            <Clock className="w-8 h-8 mb-2 animate-spin text-stone-300" />
            <p className="text-sm font-medium">Đang tải sơ đồ bàn ăn...</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ReceptionPage;
