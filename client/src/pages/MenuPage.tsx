import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Flame,
  Leaf,
  Clock,
  AlertTriangle,
  CalendarCheck,
  QrCode,
  Tag,
} from 'lucide-react';
import { api } from '../services/api';
import { MenuItem, MenuCategory } from '../types';

export const MenuPage: React.FC = () => {
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [selectedCatId, setSelectedCatId] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [vegetarianOnly, setVegetarianOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.getMenuCategories(), api.getMenuItems()])
      .then(([catsData, itemsData]) => {
        setCategories(catsData);
        setItems(itemsData);
      })
      .catch((err) => console.error('Lỗi tải thực đơn:', err))
      .finally(() => setLoading(false));
  }, []);

  const filteredItems = items.filter((item) => {
    if (selectedCatId !== 'all' && item.categoryId !== selectedCatId) return false;
    if (vegetarianOnly && !item.isVegetarian) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        (item.description && item.description.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-stone-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-10">
          <span className="text-xs font-bold text-brand-600 uppercase tracking-widest block mb-2">
            Thực Đơn Tinh Hoa
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold font-display text-stone-900 mb-4">
            Khám Phá Hương Vị Hương Việt
          </h1>
          <p className="text-sm sm:text-base text-stone-600">
            Tuyển tập món ngon ba miền được chế biến từ nông sản hữu cơ nguyên bản, tôn vinh nghệ thuật ẩm thực tinh tế của người Việt.
          </p>
        </div>

        {/* Filter & Search Bar */}
        <div className="bg-white p-4 sm:p-6 rounded-3xl shadow-sm border border-stone-200 mb-10">
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between mb-6">
            {/* Search Input */}
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                placeholder="Tìm món ăn, nguyên liệu, mã món..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-stone-50 border border-stone-200 text-stone-900 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            {/* Filter checkboxes */}
            <div className="flex items-center gap-4 w-full md:w-auto justify-end">
              <label className="flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={vegetarianOnly}
                  onChange={(e) => setVegetarianOnly(e.target.checked)}
                  className="rounded border-stone-300 text-brand-600 focus:ring-brand-500 w-4 h-4"
                />
                <Leaf className="w-3.5 h-3.5 text-emerald-600" />
                Chỉ hiện món chay
              </label>

              <Link
                to="/qr-order"
                className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-semibold shadow-sm transition-all flex items-center gap-1.5"
              >
                <QrCode className="w-3.5 h-3.5" />
                Gọi món tại bàn
              </Link>
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
            <button
              onClick={() => setSelectedCatId('all')}
              className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                selectedCatId === 'all'
                  ? 'bg-stone-900 text-white shadow-sm'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              Tất Cả Món ({items.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCatId(cat.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                  selectedCatId === cat.id
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Menu Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="bg-white rounded-2xl h-80 animate-pulse border border-stone-200" />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-3xl border border-stone-200">
            <Tag className="w-12 h-12 text-stone-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-stone-700">Không tìm thấy món ăn phù hợp</h3>
            <p className="text-xs text-stone-500 mt-1">Vui lòng thử đổi từ khóa hoặc bộ lọc danh mục khác.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className="bg-white rounded-3xl overflow-hidden border border-stone-200/90 hover:shadow-xl transition-all duration-300 flex flex-col group"
              >
                {/* Photo */}
                <div className="h-52 overflow-hidden relative bg-stone-100">
                  <img
                    src={
                      item.imageUrl ||
                      'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80'
                    }
                    alt={item.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                    <span className="bg-stone-900/80 backdrop-blur text-white text-[10px] font-mono font-bold px-2 py-0.5 rounded-full">
                      {item.code}
                    </span>
                    {item.isFeatured && (
                      <span className="bg-brand-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Flame className="w-3 h-3" /> Bán Chạy
                      </span>
                    )}
                    {item.isVegetarian && (
                      <span className="bg-emerald-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                        <Leaf className="w-3 h-3" /> Chay
                      </span>
                    )}
                  </div>

                  {item.status === 'OUT_OF_STOCK' && (
                    <div className="absolute inset-0 bg-stone-950/70 backdrop-blur-sm flex items-center justify-center text-white font-bold text-sm">
                      TẠM HẾT MÓN HÔM NAY
                    </div>
                  )}
                </div>

                {/* Content */}
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <h3 className="font-bold font-display text-lg text-stone-900 group-hover:text-brand-600 transition-colors">
                        {item.name}
                      </h3>
                      <span className="text-base font-extrabold text-brand-600 shrink-0">
                        {Number(item.basePrice).toLocaleString('vi-VN')}đ
                      </span>
                    </div>

                    <p className="text-xs text-stone-500 leading-relaxed mb-4 line-clamp-2">
                      {item.description || 'Hương vị thơm ngon truyền thống chuẩn công thức bếp trưởng.'}
                    </p>
                  </div>

                  <div>
                    {/* Attributes */}
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-500 pt-3 border-t border-stone-100 mb-4">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-stone-400" />
                        ~{item.preparationMinutes || 15} phút
                      </span>

                      {item.spiceLevel > 0 && (
                        <span className="flex items-center gap-1 text-rose-600 font-semibold">
                          <Flame className="w-3.5 h-3.5" />
                          Cay cấp {item.spiceLevel}
                        </span>
                      )}

                      {item.allergens && (
                        <span className="flex items-center gap-1 text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                          <AlertTriangle className="w-3 h-3 text-amber-600" />
                          Dị ứng: {item.allergens}
                        </span>
                      )}
                    </div>

                    {/* Booking trigger */}
                    <Link
                      to="/reservation"
                      className="w-full py-2.5 rounded-xl bg-stone-100 hover:bg-brand-600 text-stone-700 hover:text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                    >
                      <CalendarCheck className="w-3.5 h-3.5" />
                      Đặt Bàn Thưởng Thức
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
