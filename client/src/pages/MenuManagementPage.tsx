import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { SYSTEM_SHORT_NAME } from '../utils/pageTitle';
import {
  UtensilsCrossed,
  Plus,
  Edit2,
  Trash2,
  Search,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Layers,
  Clock,
  Flame,
  Leaf,
  X,
  RefreshCw,
  Boxes,
} from 'lucide-react';

export const MenuManagementPage: React.FC = () => {
  useDocumentTitle(
    `Quản lý thực đơn | ${SYSTEM_SHORT_NAME}`,
    'Hệ thống quản lý thực đơn, giá bán và công thức định lượng nguyên liệu (BOM).'
  );

  const [categories, setCategories] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [ingredients, setIngredients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Filter
  const [search, setSearch] = useState('');
  const [selectedCatId, setSelectedCatId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Modal Create / Edit Item
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [formData, setFormData] = useState({
    code: '',
    name: '',
    categoryId: '',
    basePrice: '',
    description: '',
    imageUrl: '',
    preparationMinutes: '15',
    spiceLevel: '0',
    isVegetarian: false,
    allergens: '',
    isFeatured: false,
  });

  // Modal BOM (Recipe)
  const [showBOMModal, setShowBOMModal] = useState(false);
  const [bomItem, setBomItem] = useState<any | null>(null);
  const [recipes, setRecipes] = useState<any[]>([]);
  const [bomLoading, setBomLoading] = useState(false);
  const [newIngredientId, setNewIngredientId] = useState('');
  const [newQuantity, setNewQuantity] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [catsData, itemsData, ingsData] = await Promise.all([
        api.getMenuCategories(),
        api.getMenuItems(),
        api.getIngredients(),
      ]);
      setCategories(catsData || []);
      setItems(itemsData || []);
      setIngredients(ingsData || []);
      if (catsData?.length > 0 && !formData.categoryId) {
        setFormData((prev) => ({ ...prev, categoryId: catsData[0].id }));
      }
    } catch (err: any) {
      setError(err.message || 'Không thể tải dữ liệu thực đơn');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const showNotification = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setEditingItem(null);
    setFormData({
      code: `MNU-${Math.floor(100 + Math.random() * 900)}`,
      name: '',
      categoryId: categories[0]?.id || '',
      basePrice: '',
      description: '',
      imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=500',
      preparationMinutes: '15',
      spiceLevel: '0',
      isVegetarian: false,
      allergens: '',
      isFeatured: false,
    });
    setShowItemModal(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (item: any) => {
    setEditingItem(item);
    setFormData({
      code: item.code,
      name: item.name,
      categoryId: item.categoryId,
      basePrice: String(Number(item.basePrice)),
      description: item.description || '',
      imageUrl: item.imageUrl || '',
      preparationMinutes: String(item.preparationMinutes || 15),
      spiceLevel: String(item.spiceLevel || 0),
      isVegetarian: !!item.isVegetarian,
      allergens: item.allergens || '',
      isFeatured: !!item.isFeatured,
    });
    setShowItemModal(true);
  };

  // Save Item (Create or Update)
  const handleSubmitItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.basePrice) {
      alert('Vui lòng nhập tên món và giá bán');
      return;
    }
    const price = Number(formData.basePrice);
    if (isNaN(price) || price <= 0) {
      alert('Giá bán phải là số dương lớn hơn 0');
      return;
    }

    try {
      const payload = {
        ...formData,
        basePrice: price,
        preparationMinutes: Number(formData.preparationMinutes) || 15,
        spiceLevel: Number(formData.spiceLevel) || 0,
      };

      if (editingItem) {
        await api.updateMenuItem(editingItem.id, payload);
        showNotification(`Đã cập nhật món "${payload.name}" thành công!`);
      } else {
        await api.createMenuItem(payload);
        showNotification(`Đã tạo món mới "${payload.name}" thành công!`);
      }
      setShowItemModal(false);
      loadData();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi lưu món ăn');
    }
  };

  // Toggle Availability Status
  const handleToggleStatus = async (item: any) => {
    const nextStatus = item.status === 'AVAILABLE' ? 'OUT_OF_STOCK' : 'AVAILABLE';
    try {
      await api.updateItemStatus(item.id, nextStatus);
      showNotification(
        `Đã đổi trạng thái món "${item.name}" sang: ${
          nextStatus === 'AVAILABLE' ? 'Đang phục vụ' : 'Tạm hết món'
        }`
      );
      loadData();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi đổi trạng thái');
    }
  };

  // Discontinue Item
  const handleDeleteItem = async (item: any) => {
    if (!window.confirm(`Bạn có chắc chắn muốn NGỪNG KINH DOANH món "${item.name}"?`)) return;
    try {
      await api.deleteMenuItem(item.id);
      showNotification(`Đã ngừng kinh doanh món "${item.name}"`);
      loadData();
    } catch (err: any) {
      alert(err.message || 'Lỗi khi xóa món');
    }
  };

  // Open BOM Modal
  const handleOpenBOMModal = async (item: any) => {
    setBomItem(item);
    setShowBOMModal(true);
    setBomLoading(true);
    setNewIngredientId(ingredients[0]?.id || '');
    setNewQuantity('');
    try {
      const data = await api.getMenuItemRecipes(item.id);
      setRecipes(data || []);
    } catch (err: any) {
      console.error('Lỗi tải công thức BOM:', err);
    } finally {
      setBomLoading(false);
    }
  };

  // Add Ingredient to Recipe
  const handleAddRecipeIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIngredientId || !newQuantity) {
      alert('Vui lòng chọn nguyên liệu và số lượng định lượng');
      return;
    }
    const qty = Number(newQuantity);
    if (isNaN(qty) || qty <= 0) {
      alert('Số lượng định lượng phải là số dương lớn hơn 0');
      return;
    }

    try {
      await api.saveMenuItemRecipe(bomItem.id, {
        ingredientId: newIngredientId,
        quantityNeeded: qty,
      });
      showNotification('Đã cập nhật nguyên liệu vào công thức định lượng');
      setNewQuantity('');
      // Reload BOM
      const data = await api.getMenuItemRecipes(bomItem.id);
      setRecipes(data || []);
    } catch (err: any) {
      alert(err.message || 'Lỗi khi lưu định lượng nguyên liệu');
    }
  };

  // Remove Ingredient from Recipe
  const handleRemoveRecipeIngredient = async (ingredientId: string) => {
    if (!window.confirm('Bạn có chắc muốn xóa nguyên liệu này khỏi công thức?')) return;
    try {
      await api.deleteMenuItemRecipe(bomItem.id, ingredientId);
      showNotification('Đã xóa nguyên liệu khỏi công thức');
      const data = await api.getMenuItemRecipes(bomItem.id);
      setRecipes(data || []);
    } catch (err: any) {
      alert(err.message || 'Lỗi khi xóa nguyên liệu');
    }
  };

  // Filter Items
  const filteredItems = items.filter((item) => {
    if (selectedCatId !== 'all' && item.categoryId !== selectedCatId) return false;
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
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
    <div className="min-h-screen bg-stone-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-white p-6 rounded-3xl border border-stone-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-bold text-brand-600 uppercase tracking-widest block">
                Phân Hệ Bếp & Vận Hành
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-stone-100 text-stone-700 border border-stone-200">
                Menu & BOM Management
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-display text-stone-900 flex items-center gap-2.5">
              <UtensilsCrossed className="w-7 h-7 text-brand-600" />
              Quản Lý Thực Đơn & Định Lượng (BOM)
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={loadData}
              disabled={loading}
              className="p-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition-all"
              title="Làm mới dữ liệu"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={handleOpenCreateModal}
              className="px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-500/20 transition-all flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Thêm Món Ăn Mới
            </button>
          </div>
        </div>

        {/* Success Toast */}
        {successMsg && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl flex items-center gap-2 text-sm font-semibold shadow-sm animate-fade-in">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Filter Bar */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-stone-200 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
          {/* Search */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              placeholder="Tìm kiếm theo mã, tên món..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-stone-50 border border-stone-200 text-xs sm:text-sm focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            {/* Category Filter */}
            <select
              value={selectedCatId}
              onChange={(e) => setSelectedCatId(e.target.value)}
              className="px-3 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs font-semibold text-stone-700 focus:ring-2 focus:ring-brand-500"
            >
              <option value="all">Tất Cả Danh Mục ({items.length})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs font-semibold text-stone-700 focus:ring-2 focus:ring-brand-500"
            >
              <option value="all">Tất Cả Trạng Thái</option>
              <option value="AVAILABLE">Đang Phục Vụ</option>
              <option value="OUT_OF_STOCK">Tạm Hết Món</option>
              <option value="DISCONTINUED">Ngừng Kinh Doanh</option>
            </select>
          </div>
        </div>

        {/* Table List of Menu Items */}
        <div className="bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-stone-400 animate-pulse font-medium">
              Đang tải danh sách thực đơn...
            </div>
          ) : error ? (
            <div className="p-8 text-center text-rose-600 flex items-center justify-center gap-2">
              <AlertCircle className="w-5 h-5" />
              <span>{error}</span>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-12 text-center text-stone-500">
              Không tìm thấy món ăn nào phù hợp với bộ lọc hiện tại.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase tracking-wider font-semibold text-[11px]">
                  <tr>
                    <th className="py-3.5 px-4">Món Ăn</th>
                    <th className="py-3.5 px-3">Danh Mục</th>
                    <th className="py-3.5 px-3">Giá Niêm Yết</th>
                    <th className="py-3.5 px-3">Đặc Tính</th>
                    <th className="py-3.5 px-3">Trạng Thái</th>
                    <th className="py-3.5 px-4 text-right">Thao Tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-stone-700">
                  {filteredItems.map((item) => (
                    <tr key={item.id} className="hover:bg-stone-50/80 transition-colors">
                      {/* Name & Photo */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={
                              item.imageUrl ||
                              'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=150'
                            }
                            alt={item.name}
                            className="w-12 h-12 rounded-xl object-cover border border-stone-200 shrink-0"
                          />
                          <div>
                            <div className="font-bold text-stone-900 text-sm flex items-center gap-1.5">
                              {item.name}
                              {item.isFeatured && (
                                <span className="text-[10px] bg-brand-50 text-brand-700 px-1.5 py-0.2 rounded font-semibold border border-brand-200">
                                  HOT
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-stone-400">Mã: {item.code}</div>
                          </div>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-3.5 px-3">
                        <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-stone-100 text-stone-700">
                          {item.category?.name ||
                            categories.find((c) => c.id === item.categoryId)?.name ||
                            'Chưa phân loại'}
                        </span>
                      </td>

                      {/* Price */}
                      <td className="py-3.5 px-3">
                        <div className="font-extrabold text-brand-600 text-sm font-mono">
                          {Number(item.basePrice).toLocaleString('vi-VN')} đ
                        </div>
                      </td>

                      {/* Attributes */}
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-1.5 text-xs text-stone-500">
                          <span className="flex items-center gap-0.5 text-stone-600">
                            <Clock className="w-3 h-3 text-stone-400" />
                            {item.preparationMinutes || 15}p
                          </span>
                          {item.isVegetarian && (
                            <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded text-[10px] font-bold flex items-center gap-0.5">
                              <Leaf className="w-2.5 h-2.5" /> Chay
                            </span>
                          )}
                          {item.spiceLevel > 0 && (
                            <span className="text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded text-[10px] font-bold flex items-center gap-0.5">
                              <Flame className="w-2.5 h-2.5" /> Cay {item.spiceLevel}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-3">
                        <button
                          onClick={() => handleToggleStatus(item)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase transition-all flex items-center gap-1 ${
                            item.status === 'AVAILABLE'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : item.status === 'OUT_OF_STOCK'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100'
                              : 'bg-stone-100 text-stone-500 border border-stone-200'
                          }`}
                          title="Nhấp để chuyển trạng thái phục vụ"
                        >
                          {item.status === 'AVAILABLE' ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" /> Đang Phục Vụ
                            </>
                          ) : item.status === 'OUT_OF_STOCK' ? (
                            <>
                              <XCircle className="w-3 h-3" /> Tạm Hết Món
                            </>
                          ) : (
                            'Ngừng Bán'
                          )}
                        </button>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* BOM Button */}
                          <button
                            onClick={() => handleOpenBOMModal(item)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 transition-colors flex items-center gap-1"
                            title="Quản lý định lượng nguyên liệu món ăn (BOM)"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            Định Lượng (BOM)
                          </button>

                          {/* Edit Button */}
                          <button
                            onClick={() => handleOpenEditModal(item)}
                            className="p-1.5 rounded-lg text-stone-600 hover:bg-stone-200 hover:text-stone-900 transition-colors"
                            title="Chỉnh sửa thông tin món"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>

                          {/* Delete/Discontinue Button */}
                          <button
                            onClick={() => handleDeleteItem(item)}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700 transition-colors"
                            title="Ngừng kinh doanh món"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* MODAL: Thêm / Sửa Món Ăn */}
      {showItemModal && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-stone-200 p-6 sm:p-8 animate-scale-in">
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-stone-100">
              <h2 className="text-xl font-bold font-display text-stone-900 flex items-center gap-2">
                <UtensilsCrossed className="w-5 h-5 text-brand-600" />
                {editingItem ? 'Chỉnh Sửa Món Ăn' : 'Thêm Món Ăn Mới'}
              </h2>
              <button
                onClick={() => setShowItemModal(false)}
                className="p-2 text-stone-400 hover:text-stone-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitItem} className="space-y-4 text-xs sm:text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                    Mã Món Ăn *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    placeholder="VD: KV-01, MC-05"
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 font-mono font-bold focus:ring-2 focus:ring-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                    Danh Mục *
                  </label>
                  <select
                    value={formData.categoryId}
                    onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 font-medium focus:ring-2 focus:ring-brand-500"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                  Tên Món Ăn *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="VD: Lẩu Cua Đồng Hải Sản Tươi"
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 font-semibold focus:ring-2 focus:ring-brand-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                    Giá Bán (VNĐ) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1000"
                    step="1000"
                    value={formData.basePrice}
                    onChange={(e) => setFormData({ ...formData, basePrice: e.target.value })}
                    placeholder="VD: 150000"
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 font-mono font-bold text-brand-600 focus:ring-2 focus:ring-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                    Thời Gian Nấu (phút)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formData.preparationMinutes}
                    onChange={(e) => setFormData({ ...formData, preparationMinutes: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                    Cấp Độ Cay (0-3)
                  </label>
                  <select
                    value={formData.spiceLevel}
                    onChange={(e) => setFormData({ ...formData, spiceLevel: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="0">0 - Không cay</option>
                    <option value="1">1 - Cay nhẹ</option>
                    <option value="2">2 - Cay vừa</option>
                    <option value="3">3 - Rất cay</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                    Cảnh Báo Dị Ứng
                  </label>
                  <input
                    type="text"
                    value={formData.allergens}
                    onChange={(e) => setFormData({ ...formData, allergens: e.target.value })}
                    placeholder="VD: Đậu phộng, hải sản..."
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                  Đường Dẫn Hình Ảnh (URL)
                </label>
                <input
                  type="url"
                  value={formData.imageUrl}
                  onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:ring-2 focus:ring-brand-500 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 uppercase mb-1">
                  Mô Tả Hương Vị & Thành Phần
                </label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Mô tả sự hòa quyện giữa các tầng hương vị..."
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:ring-2 focus:ring-brand-500 text-xs"
                />
              </div>

              <div className="flex items-center gap-6 pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-stone-800">
                  <input
                    type="checkbox"
                    checked={formData.isVegetarian}
                    onChange={(e) => setFormData({ ...formData, isVegetarian: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <Leaf className="w-3.5 h-3.5 text-emerald-600" />
                  Món Ăn Chay
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-stone-800">
                  <input
                    type="checkbox"
                    checked={formData.isFeatured}
                    onChange={(e) => setFormData({ ...formData, isFeatured: e.target.checked })}
                    className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500"
                  />
                  <Flame className="w-3.5 h-3.5 text-brand-600" />
                  Món Đặc Biệt (Featured)
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowItemModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-stone-200 font-bold text-stone-600 hover:bg-stone-50"
                >
                  Hủy Bỏ
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold shadow-md shadow-brand-500/20"
                >
                  {editingItem ? 'Lưu Thay Đổi' : 'Thêm Món Ăn'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Quản Lý Định Lượng Nguyên Liệu (BOM) */}
      {showBOMModal && bomItem && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-stone-200 p-6 sm:p-8 animate-scale-in space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-stone-100">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-purple-600 block">
                  Bill of Materials (BOM)
                </span>
                <h2 className="text-xl font-bold font-display text-stone-900 flex items-center gap-2">
                  <Layers className="w-5 h-5 text-purple-600" />
                  Công Thức: {bomItem.name}
                </h2>
              </div>
              <button
                onClick={() => setShowBOMModal(false)}
                className="p-2 text-stone-400 hover:text-stone-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Current Recipes Table */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 mb-3 flex items-center gap-1.5">
                <Boxes className="w-4 h-4 text-brand-600" />
                Nguyên Liệu Cần Cho 1 Suất Món ({recipes.length})
              </h3>

              {bomLoading ? (
                <div className="p-6 text-center text-stone-400 animate-pulse text-xs">
                  Đang nạp công thức định lượng...
                </div>
              ) : recipes.length === 0 ? (
                <div className="p-6 bg-stone-50 rounded-2xl border border-stone-200 text-center text-xs text-stone-500">
                  Món này chưa được thiết lập công thức định lượng. Hãy thêm nguyên liệu bên dưới.
                </div>
              ) : (
                <div className="border border-stone-200 rounded-2xl overflow-hidden text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 font-semibold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-3">Mã NL</th>
                        <th className="py-2.5 px-3">Tên Nguyên Liệu</th>
                        <th className="py-2.5 px-3 text-right">Định Lượng / Suất</th>
                        <th className="py-2.5 px-3 text-center">Xóa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {recipes.map((r) => (
                        <tr key={r.id || r.ingredientId} className="hover:bg-stone-50">
                          <td className="py-2.5 px-3 font-mono font-bold text-stone-500">
                            {r.ingredientCode}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-stone-800">
                            {r.ingredientName}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-extrabold text-purple-700">
                            {r.quantityNeeded} {r.unit}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              onClick={() => handleRemoveRecipeIngredient(r.ingredientId)}
                              className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded"
                              title="Xóa nguyên liệu"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Add Ingredient Form */}
            <form
              onSubmit={handleAddRecipeIngredient}
              className="bg-stone-50 p-4 rounded-2xl border border-stone-200 space-y-3"
            >
              <h4 className="text-xs font-bold text-stone-900 uppercase tracking-wider">
                + Thêm / Cập Nhật Định Lượng Nguyên Liệu
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-stone-600 mb-1">
                    Chọn Nguyên Liệu Từ Kho
                  </label>
                  <select
                    value={newIngredientId}
                    onChange={(e) => setNewIngredientId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs font-medium focus:ring-2 focus:ring-purple-500"
                  >
                    {ingredients.map((ing) => (
                      <option key={ing.id} value={ing.id}>
                        {ing.name} ({ing.unit}) - Tồn: {ing.currentStock} {ing.unit}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-stone-600 mb-1">
                    Số Lượng / 1 Suất Món
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.001"
                    required
                    placeholder="VD: 0.2 (kg) hoặc 1 (hộp)"
                    value={newQuantity}
                    onChange={(e) => setNewQuantity(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-stone-200 text-xs font-mono font-bold focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Lưu Định Lượng Vào Công Thức
              </button>
            </form>

            <div className="pt-2 text-right">
              <button
                onClick={() => setShowBOMModal(false)}
                className="px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
