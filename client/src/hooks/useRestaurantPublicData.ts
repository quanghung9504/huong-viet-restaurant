import { useState, useEffect } from 'react';
import { api } from '../services/api';

export interface PublicBranchInfo {
  id: string;
  code: string;
  name: string;
  address: string;
  phone?: string;
  openTime?: string;
  closeTime?: string;
  isActive?: boolean;
  areas?: Array<{
    id: string;
    name: string;
    description?: string | null;
    floor?: number;
  }>;
}

export interface PublicRestaurantInfo {
  id?: string;
  name: string;
  tagline?: string | null;
  description?: string | null;
  phone: string;
  email: string;
  taxRate?: number;
  serviceFeeRate?: number;
  depositRequiredGuest?: number;
  defaultDepositAmount?: number;
  cancellationHoursLimit?: number;
  bufferTimeMinutes?: number;
  tableHoldMinutes?: number;
}

let cachedBranches: PublicBranchInfo[] | null = null;
let cachedInfo: PublicRestaurantInfo | null = null;
let inflightPromise: Promise<void> | null = null;

export function useRestaurantPublicData() {
  const [branches, setBranches] = useState<PublicBranchInfo[]>(cachedBranches || []);
  const [restaurantInfo, setRestaurantInfo] = useState<PublicRestaurantInfo | null>(cachedInfo);
  const [loading, setLoading] = useState<boolean>(!cachedBranches || !cachedInfo);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    if (cachedBranches && cachedInfo) {
      setBranches(cachedBranches);
      setRestaurantInfo(cachedInfo);
      setLoading(false);
      return;
    }

    if (!inflightPromise) {
      inflightPromise = Promise.all([
        api.getBranches(),
        api.getRestaurantInfo().catch(() => null),
      ])
        .then(([branchList, info]) => {
          if (Array.isArray(branchList)) {
            cachedBranches = branchList.filter((b: any) => b.isActive !== false);
          }
          if (info && typeof info === 'object') {
            cachedInfo = info;
          }
        })
        .catch((err) => {
          if (active) {
            setError(err?.message || 'Không thể tải thông tin nhà hàng');
          }
        })
        .finally(() => {
          inflightPromise = null;
        });
    }

    inflightPromise.then(() => {
      if (!active) return;
      if (cachedBranches) setBranches(cachedBranches);
      if (cachedInfo) setRestaurantInfo(cachedInfo);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const primaryBranch = branches[0] || null;
  const openHoursLabel = primaryBranch?.openTime && primaryBranch?.closeTime
    ? `${primaryBranch.openTime} – ${primaryBranch.closeTime}`
    : '08:00 – 22:30';

  return {
    branches,
    restaurantInfo,
    primaryBranch,
    openHoursLabel,
    loading,
    error,
  };
}
