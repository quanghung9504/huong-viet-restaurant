import { useEffect } from 'react';
import { setPageMeta } from '../utils/pageTitle';

/**
 * Hook cho phép một trang hoặc tab con chủ động gán tiêu đề tab và mô tả
 */
export function useDocumentTitle(title: string, description?: string) {
  useEffect(() => {
    setPageMeta(title, description);
  }, [title, description]);
}
