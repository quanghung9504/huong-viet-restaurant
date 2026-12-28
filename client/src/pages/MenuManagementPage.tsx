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
  Home,
  ChevronRight,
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

  // Filter & View
  const [search, setSearch] = useState('');
  const [selectedCatId, setSelectedCatId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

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
      showNotification('Vui lòng nhập tên món và giá bán');
      return;
    }
    const price = Number(formData.basePrice);
    if (!Number.isFinite(price) || price <= 0 || price > 100_000_000) {
      showNotification('Giá bán phải là số hợp lệ từ 1 đến 100.000.000 đ');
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
      showNotification(err.message || 'Lỗi khi lưu món ăn');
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
      showNotification(err.message || 'Lỗi khi đổi trạng thái');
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
      showNotification(err.message || 'Lỗi khi xóa món');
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
      showNotification(err?.message || 'Lỗi tải công thức BOM');
    } finally {
      setBomLoading(false);
    }
  };

  // Add Ingredient to Recipe
  const handleAddRecipeIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIngredientId || !newQuantity) {
      showNotification('Vui lòng chọn nguyên liệu và số lượng định lượng');
      return;
    }
    const qty = Number(newQuantity);
    if (isNaN(qty) || qty <= 0) {
      showNotification('Số lượng định lượng phải là số dương lớn hơn 0');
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
      showNotification(err.message || 'Lỗi khi lưu định lượng nguyên liệu');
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
      showNotification(err.message || 'Lỗi khi xóa nguyên liệu');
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

  const selectedCategoryName =
    categories.find((c) => c.id === formData.categoryId)?.name || '';

  const getCategoryLevelConfig = (catName: string) => {
    const lower = (catName || '').toLowerCase();
    if (lower.includes('đồ uống') || lower.includes('thức uống') || lower.includes('nước')) {
      return {
        label: 'Mức độ ngọt / đá',
        options: [
          { value: '0', label: '0 - Không đường / Ít đá' },
          { value: '1', label: '1 - Ít đường (30%)' },
          { value: '2', label: '2 - Ngọt vừa (70%)' },
          { value: '3', label: '3 - Ngọt đậm (100%)' },
        ],
        badgeShort: ['Không đường', 'Ít đường', 'Ngọt vừa', 'Ngọt đậm'],
      };
    }
    if (lower.includes('tráng miệng') || lower.includes('chè') || lower.includes('kem')) {
      return {
        label: 'Độ ngọt & lạnh',
        options: [
          { value: '0', label: '0 - Thanh nhẹ, không lạnh' },
          { value: '1', label: '1 - Ít ngọt, mát nhẹ' },
          { value: '2', label: '2 - Ngọt vừa, dùng lạnh' },
          { value: '3', label: '3 - Ngọt đậm, thêm đá/kem' },
        ],
        badgeShort: ['Thanh nhẹ', 'Ít ngọt', 'Ngọt vừa', 'Ngọt đậm'],
      };
    }
    if (lower.includes('súp') || lower.includes('canh')) {
      return {
        label: 'Độ sánh & đậm vị',
        options: [
          { value: '0', label: '0 - Thanh trong, ít gia vị' },
          { value: '1', label: '1 - Sánh nhẹ, vừa miệng' },
          { value: '2', label: '2 - Sánh mịn, đậm vị' },
          { value: '3', label: '3 - Đậm đà, béo thơm' },
        ],
        badgeShort: ['Thanh trong', 'Sánh nhẹ', 'Đậm vị', 'Béo thơm'],
      };
    }
    if (lower.includes('hấp')) {
      return {
        label: 'Độ chín & hương vị',
        options: [
          { value: '0', label: '0 - Thanh đạm nguyên vị' },
          { value: '1', label: '1 - Vừa chín tới, thơm gừng sả' },
          { value: '2', label: '2 - Đậm vị nước sốt hấp' },
          { value: '3', label: '3 - Đậm đà, cay nhẹ tiêu ớt' },
        ],
        badgeShort: ['Nguyên vị', 'Thơm gừng sả', 'Đậm sốt hấp', 'Cay nhẹ'],
      };
    }
    if (lower.includes('chiên')) {
      return {
        label: 'Độ giòn & vị cay',
        options: [
          { value: '0', label: '0 - Giòn nhẹ, không cay' },
          { value: '1', label: '1 - Giòn vừa, cay nhẹ' },
          { value: '2', label: '2 - Giòn rụm, cay vừa' },
          { value: '3', label: '3 - Giòn rụm, cay nhiều' },
        ],
        badgeShort: ['Giòn nhẹ', 'Giòn cay nhẹ', 'Giòn cay vừa', 'Giòn cay nhiều'],
      };
    }
    if (lower.includes('nướng')) {
      return {
        label: 'Độ chín & mức cay',
        options: [
          { value: '0', label: '0 - Nướng vừa, không cay' },
          { value: '1', label: '1 - Nướng thơm, cay nhẹ' },
          { value: '2', label: '2 - Nướng cháy cạnh, cay vừa' },
          { value: '3', label: '3 - Nướng sa tế / muối ớt cay nồng' },
        ],
        badgeShort: ['Nướng vừa', 'Cay nhẹ', 'Cháy cạnh', 'Cay nồng'],
      };
    }
    if (lower.includes('lẩu')) {
      return {
        label: 'Vị nước lẩu',
        options: [
          { value: '0', label: '0 - Nước dùng thanh ngọt, không cay' },
          { value: '1', label: '1 - Chua cay nhẹ' },
          { value: '2', label: '2 - Chua cay đậm đà' },
          { value: '3', label: '3 - Cay nồng kiểu Thái' },
        ],
        badgeShort: ['Thanh ngọt', 'Chua cay nhẹ', 'Chua cay đậm', 'Cay nồng'],
      };
    }
    if (lower.includes('hải sản')) {
      return {
        label: 'Mức độ chế biến & cay',
        options: [
          { value: '0', label: '0 - Nguyên vị biển, không cay' },
          { value: '1', label: '1 - Sốt bơ tỏi / rang muối nhẹ' },
          { value: '2', label: '2 - Sốt me / tiêu xanh cay vừa' },
          { value: '3', label: '3 - Sốt sa tế / ớt xiêm cay nồng' },
        ],
        badgeShort: ['Nguyên vị', 'Rang muối nhẹ', 'Cay vừa', 'Cay nồng'],
      };
    }
    if (lower.includes('xào') || lower.includes('kho')) {
      return {
        label: 'Độ đậm đà & cay',
        options: [
          { value: '0', label: '0 - Vừa miệng, không cay' },
          { value: '1', label: '1 - Đậm vị, cay tiêu nhẹ' },
          { value: '2', label: '2 - Kho kẹo / xào đậm, cay vừa' },
          { value: '3', label: '3 - Đậm đà cay nồng' },
        ],
        badgeShort: ['Vừa miệng', 'Cay tiêu nhẹ', 'Đậm vị', 'Cay nồng'],
      };
    }
    if (lower.includes('cơm') || lower.includes('mì')) {
      return {
        label: 'Khẩu vị chế biến',
        options: [
          { value: '0', label: '0 - Tơi nhẹ, không cay' },
          { value: '1', label: '1 - Vừa ăn, thêm tiêu nhẹ' },
          { value: '2', label: '2 - Đậm vị, cay vừa' },
          { value: '3', label: '3 - Xào lửa lớn, cay nhiều' },
        ],
        badgeShort: ['Tơi nhẹ', 'Tiêu nhẹ', 'Cay vừa', 'Cay nhiều'],
      };
    }
    if (lower.includes('khai vị') || lower.includes('gỏi') || lower.includes('salad')) {
      return {
        label: 'Vị chua cay',
        options: [
          { value: '0', label: '0 - Thanh mát, không cay' },
          { value: '1', label: '1 - Chua ngọt dịu, cay nhẹ' },
          { value: '2', label: '2 - Chua cay hài hòa' },
          { value: '3', label: '3 - Chua cay đậm vị' },
        ],
        badgeShort: ['Thanh mát', 'Chua ngọt nhẹ', 'Chua cay vừa', 'Chua cay đậm'],
      };
    }
    if (lower.includes('chay')) {
      return {
        label: 'Hương vị chay',
        options: [
          { value: '0', label: '0 - Thanh đạm thuần chay' },
          { value: '1', label: '1 - Vừa miệng, thơm nấm' },
          { value: '2', label: '2 - Đậm vị, cay tiêu nhẹ' },
          { value: '3', label: '3 - Đậm đà, cay nồng' },
        ],
        badgeShort: ['Thanh đạm', 'Thơm nấm', 'Đậm vị', 'Cay nồng'],
      };
    }
    return {
      label: 'Cấp độ cay',
      options: [
        { value: '0', label: '0 - Không cay' },
        { value: '1', label: '1 - Cay nhẹ' },
        { value: '2', label: '2 - Cay vừa' },
        { value: '3', label: '3 - Cay nhiều' },
      ],
      badgeShort: ['Không cay', 'Cay nhẹ', 'Cay vừa', 'Cay nhiều'],
    };
  };

  const activeLevelConfig = getCategoryLevelConfig(selectedCategoryName);

  return (
    <div className="min-h-screen bg-[#F7F7F7] text-[#292929] space-y-4">
      {/* Header */}
      <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
        <div>
          <h1 className="text-[22px] sm:text-2xl font-semibold text-[#292929] flex items-center gap-2.5">
            <UtensilsCrossed className="w-5 h-5 text-[#8F2635]" />
            Quản lý thực đơn & Định lượng
          </h1>
          <p className="text-xs text-[#777777] mt-0.5">
            Quản lý danh mục món ăn, giá bán, trạng thái kinh doanh và công thức định lượng nguyên liệu.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={loadData}
            disabled={loading}
            className="btn-rms-secondary h-10 px-4 rounded-md text-sm font-medium flex items-center gap-2"
            title="Làm mới"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
          <button
            onClick={handleOpenCreateModal}
            className="btn-rms-primary h-10 px-4 rounded-md text-sm font-medium flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Thêm món mới
          </button>
        </div>
      </div>

      {/* Success Notification */}
      {successMsg && (
        <div className="p-3.5 bg-[#1E6F43]/10 border border-[#1E6F43]/30 text-[#1E6F43] rounded flex items-center gap-2 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Menu Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#263B35]/20 border-t-2 border-t-[#263B35] bg-[#263B35]/[0.04] p-4 sm:p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">Tổng số món</div>
          <div className="text-[28px] font-bold font-mono text-[#263B35] mt-1 tabular-nums">{items.length}</div>
        </div>
        <div className="rounded-xl border border-emerald-200 border-t-2 border-t-emerald-600 bg-emerald-50/55 p-4 sm:p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">Đang phục vụ</div>
          <div className="text-[28px] font-bold font-mono text-emerald-800 mt-1 tabular-nums">
            {items.filter((i) => i.status === 'AVAILABLE').length}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 border-t-2 border-t-amber-600 bg-amber-50/60 p-4 sm:p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">Tạm hết món</div>
          <div className="text-[28px] font-bold font-mono text-amber-800 mt-1 tabular-nums">
            {items.filter((i) => i.status === 'OUT_OF_STOCK').length}
          </div>
        </div>
        <div className="rounded-xl border border-stone-200 border-t-2 border-t-stone-500 bg-stone-50/80 p-4 sm:p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">Ngừng kinh doanh</div>
          <div className="text-[28px] font-bold font-mono text-stone-700 mt-1 tabular-nums">
            {items.filter((i) => i.status === 'DISCONTINUED').length}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded-lg p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-sm">
        {/* Search */}
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Tìm theo mã, tên món ăn..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-10 pl-9 pr-3 bg-[#F7F7F7] border border-[#E5E5E5] rounded-md text-sm text-[#292929] focus:outline-none focus:border-[#8F2635]"
          />
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto flex-wrap">
          {/* Category Filter */}
          <select
            value={selectedCatId}
            onChange={(e) => setSelectedCatId(e.target.value)}
            className="h-10 px-3 bg-[#F7F7F7] border border-[#E5E5E5] rounded-md text-sm text-[#292929] focus:outline-none focus:border-[#8F2635]"
          >
            <option value="all">Tất cả danh mục ({items.length})</option>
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
            className="h-10 px-3 bg-[#F7F7F7] border border-[#E5E5E5] rounded-md text-sm text-[#292929] focus:outline-none focus:border-[#8F2635]"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="AVAILABLE">Đang phục vụ</option>
            <option value="OUT_OF_STOCK">Tạm hết món</option>
            <option value="DISCONTINUED">Ngừng kinh doanh</option>
          </select>

          <div className="inline-flex rounded-md border border-[#E5E5E5] bg-[#F7F7F7] p-0.5 h-10 items-center">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`h-8 px-3 rounded text-xs font-medium cursor-pointer ${
                viewMode === 'table' ? 'bg-[#8F2635] text-white' : 'text-[#777777] hover:text-[#292929]'
              }`}
            >
              Dạng bảng
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`h-8 px-3 rounded text-xs font-medium cursor-pointer ${
                viewMode === 'grid' ? 'bg-[#8F2635] text-white' : 'text-[#777777] hover:text-[#292929]'
              }`}
            >
              Dạng thẻ
            </button>
          </div>
        </div>
      </div>

      {/* Items Table or Grid */}
      <div className="bg-[#FFFFFF] border border-[#E5E5E5] rounded-lg overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#777777]">Đang tải danh sách thực đơn...</div>
        ) : error ? (
          <div className="p-6 text-center text-sm text-[#B91C1C] flex items-center justify-center gap-1.5">
            <AlertCircle className="w-4 h-4" />
            <span>{error}</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#777777]">
            Không tìm thấy món ăn nào phù hợp với điều kiện tìm kiếm.
          </div>
        ) : viewMode === 'grid' ? (
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {filteredItems.map((item) => {
              const catLabel =
                item.category?.name ||
                categories.find((c) => c.id === item.categoryId)?.name ||
                '—';
              return (
                <div key={item.id} className="card-rms-hover rounded-lg overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="h-36 bg-[#F7F7F7] relative overflow-hidden">
                      <img
                        src={item.imageUrl || '/images/dishes/goi-cuon.jpg'}
                        alt={item.name}
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = '/images/dishes/goi-cuon.jpg';
                        }}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#292929]/80 text-white text-[11px] font-mono">
                        {item.code}
                      </span>
                    </div>
                    <div className="p-3.5 space-y-1.5">
                      <div className="text-xs text-[#777777]">{catLabel}</div>
                      <h3 className="font-semibold text-sm text-[#292929] line-clamp-1">{item.name}</h3>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-mono font-bold text-base text-[#8F2635]">
                          {Number(item.basePrice).toLocaleString('vi-VN')} đ
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                            item.status === 'AVAILABLE'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : item.status === 'OUT_OF_STOCK'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-[#F7F7F7] text-[#777777] border-[#E5E5E5]'
                          }`}
                        >
                          {item.status === 'AVAILABLE'
                            ? 'Đang phục vụ'
                            : item.status === 'OUT_OF_STOCK'
                            ? 'Tạm hết'
                            : 'Ngừng KD'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="px-3.5 py-2.5 border-t border-[#E5E5E5] bg-[#F7F7F7] flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpenBOMModal(item)}
                      className="btn-rms-secondary h-8 px-2.5 rounded text-xs font-medium flex items-center gap-1"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Định lượng
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(item)}
                        className="btn-rms-secondary h-8 w-8 flex items-center justify-center rounded"
                        title="Chỉnh sửa"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item)}
                        className="h-8 w-8 flex items-center justify-center bg-white border border-[#E5E5E5] hover:bg-red-50 text-red-700 rounded"
                        title="Ngừng kinh doanh"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse hv-table">
              <thead className="hv-table-head">
                <tr>
                  <th className="py-3 px-4">Món Ăn</th>
                  <th className="py-3 px-4">Danh Mục</th>
                  <th className="py-3 px-4 text-right">Giá Niêm Yết</th>
                  <th className="py-3 px-4">Thời Gian / Thuộc Tính</th>
                  <th className="py-3 px-4">Trạng Thái</th>
                  <th className="py-3 px-4 text-right">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5E5]">
                {filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F7F7F7]/60 transition-colors">
                    {/* Item Name & Photo */}
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={
                            item.imageUrl ||
                            'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=150'
                          }
                          alt={item.name}
                          className="w-10 h-10 rounded border border-[#E5E5E5] object-cover shrink-0"
                        />
                        <div>
                          <div className="font-medium text-[#292929] flex items-center gap-1">
                            {item.name}
                            {item.isFeatured && (
                              <span className="text-[10px] bg-[#8F2635]/10 text-[#8F2635] px-1 py-0.2 rounded font-medium">
                                Nổi bật
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#777777] font-mono">Mã: {item.code}</div>
                        </div>
                      </div>
                    </td>

                    {/* Category */}
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-[11px] text-[#292929]">
                        {item.category?.name ||
                          categories.find((c) => c.id === item.categoryId)?.name ||
                          '—'}
                      </span>
                    </td>

                    {/* Price */}
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#8F2635]">
                      {Number(item.basePrice).toLocaleString('vi-VN')} đ
                    </td>

                    {/* Attributes */}
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5 text-[11px] text-[#777777]">
                        <span className="flex items-center gap-0.5">
                          <Clock className="w-3 h-3 text-[#777777]" />
                          {item.preparationMinutes || 15}p
                        </span>
                        {item.isVegetarian && (
                          <span className="text-[#1E6F43] bg-[#1E6F43]/10 px-1 py-0.2 rounded text-[10px] font-medium flex items-center gap-0.5">
                            <Leaf className="w-2.5 h-2.5" /> Chay
                          </span>
                        )}
                        {item.spiceLevel > 0 && (() => {
                          const catName =
                            item.category?.name ||
                            categories.find((c) => c.id === item.categoryId)?.name ||
                            '';
                          const cfg = getCategoryLevelConfig(catName);
                          const shortLabel = cfg.badgeShort[item.spiceLevel] || `Mức ${item.spiceLevel}`;
                          return (
                            <span className="text-[#B91C1C] bg-[#B91C1C]/10 px-1 py-0.2 rounded text-[10px] font-medium flex items-center gap-0.5">
                              <Flame className="w-2.5 h-2.5" /> {shortLabel}
                            </span>
                          );
                        })()}
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-2.5 px-3">
                      <button
                        onClick={() => handleToggleStatus(item)}
                        className={`px-2 py-0.5 rounded text-[10px] font-medium border flex items-center gap-1 transition-colors ${
                          item.status === 'AVAILABLE'
                            ? 'bg-[#1E6F43]/10 text-[#1E6F43] border-[#1E6F43]/30 hover:bg-[#1E6F43]/20'
                            : item.status === 'OUT_OF_STOCK'
                            ? 'bg-[#D97706]/10 text-[#D97706] border-[#D97706]/30 hover:bg-[#D97706]/20'
                            : 'bg-[#F7F7F7] text-[#777777] border-[#E5E5E5]'
                        }`}
                        title="Bấm để chuyển trạng thái"
                      >
                        {item.status === 'AVAILABLE' ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" /> Đang phục vụ
                          </>
                        ) : item.status === 'OUT_OF_STOCK' ? (
                          <>
                            <XCircle className="w-3 h-3" /> Tạm hết món
                          </>
                        ) : (
                          'Ngừng kinh doanh'
                        )}
                      </button>
                    </td>

                    {/* Actions */}
                    <td className="py-2.5 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenBOMModal(item)}
                          className="h-7 px-2 bg-[#FFFFFF] border border-[#E5E5E5] hover:border-[#8F2635] text-[#292929] hover:text-[#8F2635] rounded text-xs flex items-center gap-1 transition-colors"
                          title="Quản lý định lượng nguyên liệu"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          Định lượng
                        </button>
                        <button
                          onClick={() => handleOpenEditModal(item)}
                          className="h-7 w-7 flex items-center justify-center bg-[#FFFFFF] border border-[#E5E5E5] hover:bg-[#F7F7F7] text-[#292929] rounded transition-colors"
                          title="Chỉnh sửa"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteItem(item)}
                          className="h-7 w-7 flex items-center justify-center bg-[#FFFFFF] border border-[#E5E5E5] hover:bg-[#B91C1C]/10 text-[#B91C1C] rounded transition-colors"
                          title="Ngừng kinh doanh"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* MODAL: Thêm / Sửa Món Ăn */}
      {showItemModal && (
        <div className="fixed inset-0 z-50 bg-[#292929]/50 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E5]">
              <h2 className="text-sm font-semibold text-[#292929] flex items-center gap-2">
                <UtensilsCrossed className="w-4 h-4 text-[#8F2635]" />
                {editingItem ? 'Chỉnh Sửa Món Ăn' : 'Thêm Món Ăn Mới'}
              </h2>
              <button
                onClick={() => setShowItemModal(false)}
                className="p-1 text-[#777777] hover:text-[#292929] rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitItem} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                    Mã món *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded font-mono font-medium focus:outline-none focus:border-[#8F2635]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                    Danh mục *
                  </label>
                  <select
                    value={formData.categoryId}
                    onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                    className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:outline-none focus:border-[#8F2635]"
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
                <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                  Tên món ăn *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded font-medium focus:outline-none focus:border-[#8F2635]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                    Giá niêm yết (VNĐ) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1000"
                    step="any"
                    value={formData.basePrice}
                    onChange={(e) => setFormData({ ...formData, basePrice: e.target.value })}
                    className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded font-mono font-medium text-[#8F2635] focus:outline-none focus:border-[#8F2635]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                    Thời gian chuẩn bị (phút)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formData.preparationMinutes}
                    onChange={(e) => setFormData({ ...formData, preparationMinutes: e.target.value })}
                    className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:outline-none focus:border-[#8F2635]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                    {activeLevelConfig.label}
                  </label>
                  <select
                    value={formData.spiceLevel}
                    onChange={(e) => setFormData({ ...formData, spiceLevel: e.target.value })}
                    className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:outline-none focus:border-[#8F2635]"
                  >
                    {activeLevelConfig.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                    Cảnh báo dị ứng
                  </label>
                  <input
                    type="text"
                    value={formData.allergens}
                    onChange={(e) => setFormData({ ...formData, allergens: e.target.value })}
                    placeholder="VD: Hải sản, đậu phộng..."
                    className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:outline-none focus:border-[#8F2635]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                  Đường dẫn hình ảnh (URL)
                </label>
                <input
                  type="url"
                  value={formData.imageUrl}
                  onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full h-8 px-2.5 bg-[#F7F7F7] border border-[#E5E5E5] rounded font-mono text-[11px] focus:outline-none focus:border-[#8F2635]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#777777] uppercase mb-1">
                  Mô tả món ăn
                </label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full p-2 bg-[#F7F7F7] border border-[#E5E5E5] rounded focus:outline-none focus:border-[#8F2635]"
                />
              </div>

              <div className="flex items-center gap-4 pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={formData.isVegetarian}
                    onChange={(e) => setFormData({ ...formData, isVegetarian: e.target.checked })}
                    className="rounded text-[#1E6F43] focus:ring-0"
                  />
                  <span>Món ăn chay</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={formData.isFeatured}
                    onChange={(e) => setFormData({ ...formData, isFeatured: e.target.checked })}
                    className="rounded text-[#8F2635] focus:ring-0"
                  />
                  <span>Món đặc biệt nổi bật</span>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5E5E5]">
                <button
                  type="button"
                  onClick={() => setShowItemModal(false)}
                  className="h-8 px-3 bg-[#FFFFFF] border border-[#E5E5E5] rounded text-xs text-[#292929] hover:bg-[#F7F7F7]"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="h-8 px-4 bg-[#8F2635] text-white rounded text-xs font-medium hover:bg-[#70202D]"
                >
                  {editingItem ? 'Lưu thay đổi' : 'Thêm món'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Quản Lý Định Lượng BOM */}
      {showBOMModal && bomItem && (
        <div className="fixed inset-0 z-50 bg-[#292929]/50 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded border border-[#E5E5E5] max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E5]">
              <div>
                <span className="text-[10px] font-semibold uppercase text-[#777777] block">
                  Định mức tiêu hao nguyên liệu
                </span>
                <h2 className="text-sm font-semibold text-[#292929] flex items-center gap-2 mt-0.5">
                  <Layers className="w-4 h-4 text-[#8F2635]" />
                  {bomItem.name} ({bomItem.code})
                </h2>
              </div>
              <button
                onClick={() => setShowBOMModal(false)}
                className="p-1 text-[#777777] hover:text-[#292929] rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Existing Ingredients Table */}
            <div>
              <div className="text-xs font-semibold text-[#292929] mb-2 flex items-center gap-1.5">
                <Boxes className="w-3.5 h-3.5 text-[#8F2635]" />
                Nguyên liệu cấu thành 1 suất món ({recipes.length})
              </div>

              {bomLoading ? (
                <div className="p-4 text-center text-xs text-[#777777]">Đang nạp công thức...</div>
              ) : recipes.length === 0 ? (
                <div className="p-4 bg-[#F7F7F7] border border-[#E5E5E5] rounded text-center text-xs text-[#777777]">
                  Chưa thiết lập công thức định lượng. Vui lòng thêm bên dưới.
                </div>
              ) : (
                <div className="border border-[#E5E5E5] rounded overflow-hidden">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#F7F7F7] border-b border-[#E5E5E5] text-[#777777] uppercase text-[10px]">
                      <tr>
                        <th className="py-2 px-3">Mã NL</th>
                        <th className="py-2 px-3">Tên Nguyên Liệu</th>
                        <th className="py-2 px-3 text-right">Định Lượng / Suất</th>
                        <th className="py-2 px-3 text-center">Xóa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E5E5]">
                      {recipes.map((r) => (
                        <tr key={r.id || r.ingredientId} className="hover:bg-[#F7F7F7]/60">
                          <td className="py-2 px-3 font-mono text-[#777777]">{r.ingredientCode}</td>
                          <td className="py-2 px-3 font-medium text-[#292929]">{r.ingredientName}</td>
                          <td className="py-2 px-3 text-right font-mono font-semibold text-[#8F2635]">
                            {r.quantityNeeded} {r.unit}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <button
                              onClick={() => handleRemoveRecipeIngredient(r.ingredientId)}
                              className="p-1 text-[#B91C1C] hover:bg-[#B91C1C]/10 rounded"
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

            {/* Add Recipe Form */}
            <form
              onSubmit={handleAddRecipeIngredient}
              className="bg-[#F7F7F7] p-3 border border-[#E5E5E5] rounded space-y-2.5"
            >
              <div className="text-xs font-semibold text-[#292929]">Thêm / Cập nhật nguyên liệu</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#777777] mb-1">Nguyên liệu trong kho</label>
                  <select
                    value={newIngredientId}
                    onChange={(e) => setNewIngredientId(e.target.value)}
                    className="w-full h-8 px-2 bg-[#FFFFFF] border border-[#E5E5E5] rounded text-xs focus:outline-none focus:border-[#8F2635]"
                  >
                    {ingredients.map((ing) => (
                      <option key={ing.id} value={ing.id}>
                        {ing.name} ({ing.unit}) — Tồn: {ing.currentStock} {ing.unit}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#777777] mb-1">Định lượng / 1 suất</label>
                  <input
                    type="number"
                    step="any"
                    min="0.001"
                    required
                    placeholder="VD: 0.25"
                    value={newQuantity}
                    onChange={(e) => setNewQuantity(e.target.value)}
                    className="w-full h-8 px-2 bg-[#FFFFFF] border border-[#E5E5E5] rounded text-xs font-mono focus:outline-none focus:border-[#8F2635]"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full h-8 bg-[#8F2635] text-white rounded text-xs font-medium hover:bg-[#70202D] flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Lưu định lượng
              </button>
            </form>

            <div className="pt-2 text-right">
              <button
                onClick={() => setShowBOMModal(false)}
                className="h-8 px-4 bg-[#292929] text-white rounded text-xs font-medium hover:bg-[#1a1a1a]"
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
