import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  X,
  Compass,
  UtensilsCrossed,
  CalendarCheck,
  BookOpen,
  Receipt,
  UserCheck,
  ShoppingBag,
  ArrowRight,
  Loader2,
  CornerDownLeft,
} from 'lucide-react';
import { api } from '../../services/api';

interface SearchItem {
  id: string;
  type: 'feature' | 'table' | 'reservation' | 'menu' | 'order' | 'invoice' | 'user';
  title: string;
  subtitle?: string;
  description?: string;
  path: string;
  badge?: string;
  badgeColor?: string;
  meta?: Record<string, any>;
}

interface SearchResponseData {
  query: string;
  total: number;
  groups: {
    features: SearchItem[];
    tables: SearchItem[];
    reservations: SearchItem[];
    menuItems: SearchItem[];
    orders: SearchItem[];
    invoices: SearchItem[];
    users: SearchItem[];
  };
}

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResponseData | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const resultsContainerRef = useRef<HTMLDivElement>(null);

  // Flatten all matched items into a single navigable array
  const flatItems: SearchItem[] = React.useMemo(() => {
    if (!results) return [];
    return [
      ...results.groups.features,
      ...results.groups.tables,
      ...results.groups.reservations,
      ...results.groups.menuItems,
      ...results.groups.orders,
      ...results.groups.invoices,
      ...results.groups.users,
    ];
  }, [results]);

  // Focus input on open
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      document.body.style.overflow = 'hidden';
    } else {
      setQuery('');
      setResults(null);
      setSelectedIndex(0);
      document.body.style.overflow = '';
    }
  }, [isOpen]);

  // Debounced Search API call
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.search(trimmed);
        setResults(res);
        setSelectedIndex(0);
      } catch (err) {
        console.error('Search error:', err);
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [query]);

  // Keyboard navigation: Escape, ArrowUp, ArrowDown, Enter
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }

      if (flatItems.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev < flatItems.length - 1 ? prev + 1 : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : flatItems.length - 1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const selected = flatItems[selectedIndex];
        if (selected) {
          handleSelect(selected);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, flatItems, selectedIndex]);

  const handleSelect = (item: SearchItem) => {
    onClose();
    navigate(item.path);
  };

  const getGroupIcon = (type: string) => {
    switch (type) {
      case 'features':
        return <Compass className="w-4 h-4 text-purple-600" />;
      case 'tables':
        return <UtensilsCrossed className="w-4 h-4 text-amber-600" />;
      case 'reservations':
        return <CalendarCheck className="w-4 h-4 text-blue-600" />;
      case 'menuItems':
        return <BookOpen className="w-4 h-4 text-brand-600" />;
      case 'orders':
        return <ShoppingBag className="w-4 h-4 text-emerald-600" />;
      case 'invoices':
        return <Receipt className="w-4 h-4 text-teal-600" />;
      case 'users':
        return <UserCheck className="w-4 h-4 text-indigo-600" />;
      default:
        return <Search className="w-4 h-4 text-stone-500" />;
    }
  };

  const renderGroup = (
    groupKey: keyof SearchResponseData['groups'],
    groupTitle: string,
    items: SearchItem[]
  ) => {
    if (!items || items.length === 0) return null;

    return (
      <div className="mb-4">
        <div className="flex items-center gap-2 px-3 py-1.5 text-[11px] font-bold text-stone-500 uppercase tracking-wider bg-stone-100/70 rounded-lg mb-1.5">
          {getGroupIcon(groupKey)}
          <span>{groupTitle}</span>
          <span className="text-[10px] text-stone-400 font-medium">({items.length})</span>
        </div>
        <div className="space-y-1">
          {items.map((item) => {
            const itemIndex = flatItems.findIndex((fi) => fi.id === item.id);
            const isSelected = itemIndex === selectedIndex;

            return (
              <div
                key={item.id}
                onClick={() => handleSelect(item)}
                onMouseEnter={() => setSelectedIndex(itemIndex)}
                className={`flex items-center justify-between p-3 rounded-2xl cursor-pointer transition-all duration-150 ${
                  isSelected
                    ? 'bg-brand-50 border border-brand-200 shadow-xs translate-x-1'
                    : 'hover:bg-stone-50 border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0 pr-3">
                  {/* Category icon or item image */}
                  {item.meta?.imageUrl ? (
                    <img
                      src={item.meta.imageUrl}
                      alt={item.title}
                      className="w-10 h-10 rounded-xl object-cover border border-stone-200 flex-shrink-0"
                    />
                  ) : (
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                        isSelected ? 'bg-brand-100 text-brand-700' : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {getGroupIcon(groupKey)}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-stone-900 truncate">
                        {item.title}
                      </span>
                      {item.badge && (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            item.badgeColor || 'bg-stone-100 text-stone-700'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </div>
                    {item.subtitle && (
                      <p className="text-xs text-stone-500 truncate mt-0.5 font-medium">
                        {item.subtitle}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0 text-stone-400">
                  {isSelected && (
                    <span className="text-[10px] font-bold text-brand-600 flex items-center gap-1">
                      Mở <CornerDownLeft className="w-3 h-3" />
                    </span>
                  )}
                  <ArrowRight className={`w-4 h-4 transition-transform ${isSelected ? 'text-brand-600 translate-x-0.5' : 'text-stone-300'}`} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto p-4 sm:p-6 md:p-20 flex justify-center animate-in fade-in duration-150">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-stone-900/60 backdrop-blur-sm transition-opacity"
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-stone-200/90 overflow-hidden flex flex-col max-h-[85vh] z-10 animate-in zoom-in-95 duration-150">
        {/* Search Input Bar */}
        <div className="relative border-b border-stone-200/80 bg-white px-5 py-4 flex items-center gap-3">
          <Search className="w-5 h-5 text-stone-400 flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm chức năng, bàn, đặt bàn, món ăn, đơn hàng..."
            className="w-full bg-transparent text-stone-900 placeholder-stone-400 text-base sm:text-lg focus:outline-none font-medium"
          />
          {loading && (
            <Loader2 className="w-5 h-5 text-brand-500 animate-spin flex-shrink-0" />
          )}
          {query && !loading && (
            <button
              onClick={() => setQuery('')}
              className="p-1 rounded-lg text-stone-400 hover:text-stone-600 hover:bg-stone-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center px-2 py-1 text-[10px] font-bold font-mono text-stone-400 bg-stone-100 border border-stone-200 rounded-md">
            ESC
          </kbd>
        </div>

        {/* Results Area */}
        <div ref={resultsContainerRef} className="flex-1 overflow-y-auto p-4 sm:p-5">
          {/* Default state when empty */}
          {!query && (
            <div className="py-8 text-center">
              <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mx-auto mb-3">
                <Compass className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-stone-800 mb-1">
                Tìm kiếm toàn hệ thống Hương Việt
              </h4>
              <p className="text-xs text-stone-500 max-w-xs mx-auto mb-4">
                Nhập tên món ăn, mã bàn (B01, VIP-01), mã đặt bàn (RES-...), hóa đơn hoặc chức năng muốn mở.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {['Bàn B05', 'Bò Wagyu', 'Sơ đồ bàn', 'Kho', 'Thực đơn', 'Thu ngân'].map((hint) => (
                  <button
                    key={hint}
                    onClick={() => setQuery(hint)}
                    className="px-2.5 py-1 rounded-xl text-xs bg-stone-100 hover:bg-stone-200 text-stone-700 font-medium transition-colors"
                  >
                    {hint}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Not found state */}
          {query && !loading && results && results.total === 0 && (
            <div className="py-12 text-center">
              <div className="w-12 h-12 rounded-2xl bg-stone-100 text-stone-400 flex items-center justify-center mx-auto mb-3">
                <Search className="w-6 h-6" />
              </div>
              <h4 className="text-sm font-bold text-stone-800 mb-1">
                Không tìm thấy kết quả phù hợp
              </h4>
              <p className="text-xs text-stone-500 max-w-sm mx-auto">
                Không có dữ liệu khớp với từ khóa "{query}". Vui lòng thử từ khóa khác hoặc kiểm tra lại quyền truy cập của vai trò hiện tại.
              </p>
            </div>
          )}

          {/* Render Groups */}
          {results && results.total > 0 && (
            <div>
              {renderGroup('features', 'Chức Năng & Phím Tắt', results.groups.features)}
              {renderGroup('tables', 'Bàn Ăn', results.groups.tables)}
              {renderGroup('reservations', 'Đặt Bàn', results.groups.reservations)}
              {renderGroup('menuItems', 'Thực Đơn & Món Ăn', results.groups.menuItems)}
              {renderGroup('orders', 'Đơn Hàng', results.groups.orders)}
              {renderGroup('invoices', 'Hóa Đơn & Thu Ngân', results.groups.invoices)}
              {renderGroup('users', 'Nhân Sự & Người Dùng', results.groups.users)}
            </div>
          )}
        </div>

        {/* Footer info bar */}
        <div className="px-5 py-3 border-t border-stone-200/80 bg-stone-50 flex items-center justify-between text-[11px] text-stone-500">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-stone-200 font-mono text-[10px]">↑</kbd>
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-stone-200 font-mono text-[10px]">↓</kbd>
              để di chuyển
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-stone-200 font-mono text-[10px]">↵</kbd>
              để chọn
            </span>
          </div>
          <span>Được bảo vệ bởi RBAC Hương Việt</span>
        </div>
      </div>
    </div>
  );
};
