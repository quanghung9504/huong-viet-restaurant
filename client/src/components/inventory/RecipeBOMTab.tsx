import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  UtensilsCrossed,
  Boxes,
  Eye,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Building2,
  FileText,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { api } from '../../services/api';
import { MenuItem, Ingredient } from '../../types';

interface RecipeBOMTabProps {
  ingredients: Ingredient[];
  loading: boolean;
  branchName?: string;
}

export const RecipeBOMTab: React.FC<RecipeBOMTabProps> = ({
  ingredients,
  loading: ingredientsLoading,
  branchName = 'Chi nhánh Quận 1',
}) => {
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMenuItem, setSelectedMenuItem] = useState<MenuItem | null>(null);
  const [recipeItems, setRecipeItems] = useState<any[]>([]);
  const [loadingRecipes, setLoadingRecipes] = useState(false);

  // Map ingredients by id and code for instant stock lookup
  const ingredientMap = useMemo(() => {
    const map = new Map<string, Ingredient>();
    ingredients.forEach((i) => {
      map.set(i.id, i);
      map.set(i.code, i);
    });
    return map;
  }, [ingredients]);

  // Load menu items
  useEffect(() => {
    const loadItems = async () => {
      try {
        setLoadingMenu(true);
        const items = await api.getMenuItems();
        // Filter out legacy dummy test items
        const validItems = (items || []).filter((i) => !i.code?.startsWith('ITEM-'));
        setMenuItems(validItems);
        if (validItems.length > 0 && !selectedMenuItem) {
          setSelectedMenuItem(validItems[0]);
        }
      } catch (err) {
        console.error('Lỗi tải danh mục món ăn:', err);
      } finally {
        setLoadingMenu(false);
      }
    };

    loadItems();
  }, []);

  // When selectedMenuItem changes, load its BOM recipes
  useEffect(() => {
    if (!selectedMenuItem) return;

    const loadBOM = async () => {
      try {
        setLoadingRecipes(true);
        const data = await api.getMenuItemRecipes(selectedMenuItem.id);
        setRecipeItems(data || []);
      } catch (err) {
        console.error(`Lỗi tải BOM cho món ${selectedMenuItem.code}:`, err);
        setRecipeItems([]);
      } finally {
        setLoadingRecipes(false);
      }
    };

    loadBOM();
  }, [selectedMenuItem]);

  // Filtered menu items
  const filteredMenuItems = useMemo(() => {
    return menuItems.filter((item) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      return item.name.toLowerCase().includes(q) || item.code.toLowerCase().includes(q);
    });
  }, [menuItems, searchQuery]);

  // Calculate maximum cookable portions for current selected dish
  const maxPortions = useMemo(() => {
    if (recipeItems.length === 0) return 0;
    let minPossible = Infinity;

    for (const r of recipeItems) {
      const ing = ingredientMap.get(r.ingredientId) || ingredientMap.get(r.ingredientCode);
      const stock = ing ? Number(ing.currentStock) : 0;
      const needed = Number(r.quantityNeeded);
      if (needed > 0) {
        const canCook = Math.floor(stock / needed);
        if (canCook < minPossible) {
          minPossible = canCook;
        }
      }
    }

    return minPossible === Infinity ? 0 : minPossible;
  }, [recipeItems, ingredientMap]);

  return (
    <div className="space-y-4">
      {/* 1. Top Informational Header */}
      <div className="bg-[#FFFFFF] p-4 rounded border border-[#E5E5E5] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <UtensilsCrossed className="w-5 h-5 text-[#8F2635]" />
          <div>
            <h3 className="text-sm font-bold text-[#292929]">Định lượng món ăn</h3>
          </div>
        </div>

        <div className="text-xs text-[#777777]">
          Tổng số món trong thực đơn: <strong className="text-[#292929]">{menuItems.length} món</strong>
        </div>
      </div>

      {/* 2. Workspace: Master Menu List (Left) & BOM Formula Table (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Menu Items Selector */}
        <div className="lg:col-span-5 bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-xs overflow-hidden flex flex-col max-h-[700px]">
          <div className="p-3 border-b border-[#E5E5E5] bg-[#F7F7F7]">
            <div className="relative">
              <Search className="w-4 h-4 text-[#777777] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm món ăn trong thực đơn..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#FFFFFF] border border-[#E5E5E5] rounded focus:outline-none focus:border-[#8F2635] text-[#292929] placeholder-[#777777]"
              />
            </div>
          </div>

          <div className="overflow-y-auto flex-1 divide-y divide-[#E5E5E5]">
            {loadingMenu ? (
              <div className="p-8 text-center text-xs text-[#777777]">
                Đang nạp danh mục thực đơn...
              </div>
            ) : filteredMenuItems.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#777777]">
                Không tìm thấy món ăn phù hợp.
              </div>
            ) : (
              filteredMenuItems.map((item) => {
                const isSelected = selectedMenuItem?.id === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedMenuItem(item)}
                    className={`p-3 transition-colors cursor-pointer flex items-center justify-between text-xs ${
                      isSelected
                        ? 'bg-[#8F2635]/10 border-l-4 border-l-[#8F2635]'
                        : 'hover:bg-[#F7F7F7]'
                    }`}
                  >
                    <div className="min-w-0 flex-1 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-[#8F2635]">{item.code}</span>
                        <span className="font-semibold text-[#292929] truncate">{item.name}</span>
                      </div>
                      <div className="text-[11px] text-[#777777] mt-0.5">
                        Giá niêm yết: {Number(item.basePrice).toLocaleString('vi-VN')}đ
                      </div>
                    </div>

                    <ChevronRight className={`w-4 h-4 ${isSelected ? 'text-[#8F2635]' : 'text-[#777777]'}`} />
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: BOM Recipe Items for Selected Dish */}
        <div className="lg:col-span-7 bg-[#FFFFFF] rounded border border-[#E5E5E5] shadow-xs p-5 space-y-4">
          {selectedMenuItem ? (
            <>
              {/* Selected Dish Summary Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E5E5E5]">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#8F2635] bg-[#8F2635]/10 px-2 py-0.5 rounded border border-[#8F2635]/20">
                      {selectedMenuItem.code}
                    </span>
                    <h4 className="text-base font-bold text-[#292929]">{selectedMenuItem.name}</h4>
                  </div>
                  <p className="text-xs text-[#777777] mt-0.5">
                    Đơn giá bán: {Number(selectedMenuItem.basePrice).toLocaleString('vi-VN')}đ • Thời gian nấu: {selectedMenuItem.preparationMinutes || 15} phút
                  </p>
                </div>

                {/* Estimate Portions Badge */}
                <div className="p-2.5 bg-[#F7F7F7] rounded border border-[#E5E5E5] text-right shrink-0">
                  <span className="text-[11px] text-[#777777] block">Tồn kho hiện nấu được</span>
                  <span
                    className={`font-mono font-bold text-base ${
                      maxPortions === 0
                        ? 'text-[#C73535]'
                        : maxPortions <= 5
                        ? 'text-[#D69A24]'
                        : 'text-[#27834A]'
                    }`}
                  >
                    {maxPortions} suất món
                  </span>
                </div>
              </div>

              {/* BOM Table */}
              <div className="border border-[#E5E5E5] rounded overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7F7F7] text-[#777777] font-semibold border-b border-[#E5E5E5]">
                    <tr>
                      <th className="py-2.5 px-3">Mã NL</th>
                      <th className="py-2.5 px-3">Tên nguyên liệu</th>
                      <th className="py-2.5 px-3 text-right">Định lượng / 1 suất</th>
                      <th className="py-2.5 px-3 text-center">ĐVT</th>
                      <th className="py-2.5 px-3 text-right">Tồn kho hiện có</th>
                      <th className="py-2.5 px-3 text-center">Tình trạng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E5E5]">
                    {loadingRecipes ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-[#777777]">
                          Đang tải danh sách định mức nguyên liệu...
                        </td>
                      </tr>
                    ) : recipeItems.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-[#777777]">
                          Món ăn này chưa được cấu hình công thức định lượng.
                        </td>
                      </tr>
                    ) : (
                      recipeItems.map((recipe) => {
                        const ing = ingredientMap.get(recipe.ingredientId) || ingredientMap.get(recipe.ingredientCode);
                        const currentStock = ing ? Number(ing.currentStock) : 0;
                        const needed = Number(recipe.quantityNeeded);
                        const isEnough = currentStock >= needed;

                        return (
                          <tr key={recipe.id} className="hover:bg-[#F7F7F7]">
                            <td className="py-2.5 px-3 font-mono font-medium text-[#8F2635]">
                              {recipe.ingredientCode || ing?.code || 'ING-XXX'}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-[#292929]">
                              {recipe.ingredientName || ing?.name}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-[#292929]">
                              {needed}
                            </td>
                            <td className="py-2.5 px-3 text-center text-[#777777]">
                              {recipe.unit || ing?.unit}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-medium text-[#292929]">
                              {currentStock.toLocaleString('vi-VN')} {recipe.unit || ing?.unit}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {isEnough ? (
                                <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#27834A]/10 text-[#27834A] border border-[#27834A]/30">
                                  Đủ nấu
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#C73535]/10 text-[#C73535] border border-[#C73535]/30">
                                  Thiếu hàng
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="py-16 text-center text-xs text-[#777777]">
              Vui lòng chọn một món ăn từ danh sách bên trái để xem bảng định lượng nguyên liệu chi tiết.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
