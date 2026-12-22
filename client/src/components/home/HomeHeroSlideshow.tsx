import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarCheck,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';

export interface SlideItem {
  id: number;
  title: string;
  topic: string;
  subtitle: string;
  image: string;
  fallback: string;
  badge: string;
}

export const SLIDESHOW_DATA: SlideItem[] = [
  {
    id: 1,
    topic: 'Toàn cảnh nhà hàng Hương Việt',
    title: 'HƯƠNG VIỆT — ẨM THỰC TINH HOA',
    subtitle: 'Không gian kiến trúc sang trọng, phong vị ẩm thực truyền thống & đương đại',
    badge: '1/10 • Toàn Cảnh Nhà Hàng',
    image: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1920&q=80',
    fallback: '/images/tables/table-b05.jpg',
  },
  {
    id: 2,
    topic: 'Không gian phòng ăn trong nhà',
    title: 'SẢNH TRỆT ẤM CÚNG & THANH LỊCH',
    subtitle: 'Nội thất gỗ trầm ấm áp, ánh sáng dịu nhẹ mang lại cảm giác thân thuộc',
    badge: '2/10 • Phòng Ăn Trong Nhà',
    image: 'https://images.unsplash.com/photo-1550966871-3ed3cdb5ed0c?auto=format&fit=crop&w=1920&q=80',
    fallback: '/images/tables/table-square-4.jpg',
  },
  {
    id: 3,
    topic: 'Không gian sân vườn xanh mát',
    title: 'SÂN VƯỜN SINH THÁI THOÁNG ĐÃNG',
    subtitle: 'Hòa mình vào thiên nhiên trong lành, ngắm cây xanh rợp bóng mát',
    badge: '3/10 • Sân Vườn Sinh Thái',
    image: 'https://images.unsplash.com/photo-1543007630-9710e4a00a20?auto=format&fit=crop&w=1920&q=80',
    fallback: '/images/tables/table-garden.jpg',
  },
  {
    id: 4,
    topic: 'Phòng VIP gia đình & khách đoàn',
    title: 'PHÒNG VIP HOÀNG GIA RIÊNG TƯ',
    subtitle: 'Không gian đẳng cấp dành cho tiệc gia đình thân mật và gặp gỡ đối tác',
    badge: '4/10 • Phòng VIP Riêng Tư',
    image: 'https://images.unsplash.com/photo-1578474846511-04ba529f0b88?auto=format&fit=crop&w=1920&q=80',
    fallback: '/images/tables/table-vip.jpg',
  },
  {
    id: 5,
    topic: 'Bàn tiệc trang trí đẹp mắt',
    title: 'BÀN TIỆC CHUẨN MỰC 5 SAO',
    subtitle: 'Từng chi tiết được chăm chút tỉ mỉ từ khăn trải, chén gốm đến hoa tươi',
    badge: '5/10 • Bàn Tiệc Tinh Tế',
    image: 'https://images.unsplash.com/photo-1525610553991-2bede1a236e2?auto=format&fit=crop&w=1920&q=80',
    fallback: '/images/tables/table-private-room.jpg',
  },
  {
    id: 6,
    topic: 'Các món đặc sản Việt Nam',
    title: 'ĐẶC SẢN VIỆT — HƯƠNG VỊ CỐI NGUỒN',
    subtitle: 'Gói trọn phong vị ba miền đất nước qua bàn tay chế biến của nghệ nhân',
    badge: '6/10 • Đặc Sản Tinh Hoa',
    image: 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?auto=format&fit=crop&w=1920&q=80',
    fallback: '/images/dishes/bo-wagyu.jpg',
  },
  {
    id: 7,
    topic: 'Món hải sản tươi ngon',
    title: 'HẢI SẢN TƯƠI SỐNG CAO CẤP',
    subtitle: 'Đánh bắt và nhập tươi trong ngày, giữ nguyên vị ngọt đậm đà của biển cả',
    badge: '7/10 • Hải Sản Biển Sâu',
    image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=1920&q=80',
    fallback: '/images/dishes/ca-kho-to.jpg',
  },
  {
    id: 8,
    topic: 'Lẩu truyền thống & nhóm đông',
    title: 'LẨU TRỨ DANH HƯƠNG VIỆT',
    subtitle: 'Nồi lẩu bốc khói nghi ngút, nước dùng thanh ngọt thơm nồng sum vầy',
    badge: '8/10 • Lẩu Đầm Ấm',
    image: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=1920&q=80',
    fallback: '/images/dishes/lau-cua-dong.jpg',
  },
  {
    id: 9,
    topic: 'Đầu bếp chế biến món ăn',
    title: 'TÂM HUYẾT TRONG TỪNG NÉT BẾP',
    subtitle: 'Đội ngũ Bếp trưởng điều hành với ngọn lửa đam mê và sự khéo léo bậc thầy',
    badge: '9/10 • Nghệ Nhân Ẩm Thực',
    image: 'https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=1920&q=80',
    fallback: '/images/tables/table-round-6.jpg',
  },
  {
    id: 10,
    topic: 'Gia đình & bạn bè dùng bữa',
    title: 'TRỌN VẸN KHOẢNH KHẮC SUM HỌP',
    subtitle: 'Nơi tiếng cười hòa cùng hương vị món ngon, lưu giữ kỷ niệm khó phai',
    badge: '10/10 • Gắn Kết Yêu Thương',
    image: 'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1920&q=80',
    fallback: '/images/tables/table-rectangle-6.jpg',
  },
];

export const HomeHeroSlideshow: React.FC = () => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const totalSlides = SLIDESHOW_DATA.length;

  const nextSlide = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  const prevSlide = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  // Tự động chuyển slide sau mỗi 2.000 ms (2 giây) theo yêu cầu bắt buộc
  useEffect(() => {
    if (isPaused) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      // Tự động dừng nếu tab bị ẩn để tiết kiệm tài nguyên CPU
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }
      nextSlide();
    }, 2000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPaused, nextSlide]);

  // Hỗ trợ điều hướng bằng phím mũi tên trái / phải
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') nextSlide();
      if (e.key === 'ArrowLeft') prevSlide();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [nextSlide, prevSlide]);

  const currentSlide = SLIDESHOW_DATA[currentIndex];

  return (
    <div
      className="relative w-full h-[430px] sm:h-[580px] lg:h-[680px] overflow-hidden bg-stone-950 text-white select-none group rounded-lg sm:rounded-none"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      role="region"
      aria-label="Slideshow giới thiệu không gian và ẩm thực Hương Việt"
    >
      {/* 10 BACKGROUND SLIDES WITH SMOOTH CROSS-FADE TRANSITION */}
      {SLIDESHOW_DATA.map((slide, idx) => {
        const isActive = idx === currentIndex;
        const imgSrc = failedImages[slide.id] ? slide.fallback : slide.image;

        return (
          <div
            key={slide.id}
            className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
              isActive ? 'opacity-100 z-10 scale-100' : 'opacity-0 z-0 scale-105 pointer-events-none'
            }`}
            style={{
              transitionProperty: 'opacity, transform',
              transitionDuration: '700ms',
            }}
          >
            <img
              src={imgSrc}
              alt={slide.topic}
              onError={() => {
                setFailedImages((prev) => ({ ...prev, [slide.id]: true }));
              }}
              className="w-full h-full object-cover object-center transform transition-transform duration-3000 ease-out"
              loading={idx === 0 ? 'eager' : 'lazy'}
            />
            {/* Lớp phủ đa tầng bảo đảm chữ luôn sắc nét và tương phản tuyệt đối */}
            <div className="absolute inset-0 bg-gradient-to-t from-stone-950 via-stone-950/60 to-stone-950/30" />
            <div className="absolute inset-0 bg-black/25" />
          </div>
        );
      })}

      {/* OVERLAY CONTENT CHÍNH GIỮA */}
      <div className="relative z-20 max-w-5xl mx-auto h-full px-10 sm:px-12 lg:px-8 flex flex-col justify-center items-center text-center">
        {/* Badge nhận diện chủ đề ảnh hiện tại */}
        <div className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1 sm:py-1.5 rounded-full bg-black/40 border border-amber-500/40 text-amber-300 text-[11px] sm:text-sm font-semibold tracking-wide mb-3 sm:mb-4 backdrop-blur-md animate-in fade-in shadow-lg">
          <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 animate-pulse shrink-0" />
          <span>{currentSlide.badge}</span>
        </div>

        {/* Tiêu đề thương hiệu Hương Việt */}
        <h1 className="text-2xl sm:text-5xl lg:text-6xl font-extrabold font-display tracking-tight text-white mb-2.5 sm:mb-4 leading-tight drop-shadow-md">
          HƯƠNG VIỆT — ẨM THỰC TINH HOA
        </h1>

        {/* Thông điệp ý nghĩa & Trích dẫn */}
        <p className="font-sans italic text-sm sm:text-2xl text-amber-200 mb-2 sm:mb-3 drop-shadow">
          “Trọn vị ẩm thực Việt, đậm tình sum họp.”
        </p>

        {/* Mô tả chi tiết chủ đề đang trình chiếu */}
        <p className="max-w-2xl text-xs sm:text-base text-stone-200 mb-5 sm:mb-8 font-light leading-relaxed drop-shadow-sm px-1">
          {currentSlide.subtitle}
        </p>

        {/* Nút Kêu gọi Hành động (CTA) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 sm:gap-5 w-full max-w-xs sm:max-w-none">
          <Link
            to="/reservation"
            className="px-5 sm:px-8 py-2.5 sm:py-3.5 rounded-xl bg-gradient-to-r from-[#a3481e] via-[#c2410c] to-amber-600 hover:from-[#8a3311] hover:to-amber-500 text-white font-bold text-sm sm:text-base shadow-xl shadow-orange-950/50 hover:scale-105 transition-all flex items-center justify-center gap-2 border border-white/20"
          >
            <CalendarCheck className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>Đặt Bàn Ngay</span>
          </Link>
          <Link
            to="/menu"
            className="px-5 sm:px-8 py-2.5 sm:py-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-sm sm:text-base border border-white/30 backdrop-blur-md hover:scale-105 transition-all flex items-center justify-center gap-2 shadow-lg"
          >
            <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-amber-300" />
            <span>Khám Phá Thực Đơn</span>
          </Link>
        </div>
      </div>

      {/* CONTROLS: PREV & NEXT BUTTONS */}
      <button
        onClick={prevSlide}
        className="absolute left-2 sm:left-6 top-1/2 -translate-y-1/2 z-30 w-8 h-8 sm:w-12 sm:h-12 rounded-full bg-black/40 hover:bg-[#a3481e] text-white flex items-center justify-center border border-white/20 backdrop-blur-md transition-all shadow-xl hover:scale-110 active:scale-95"
        title="Ảnh trước (Mũi tên trái)"
        aria-label="Ảnh trước"
      >
        <ChevronLeft className="w-4 h-4 sm:w-6 sm:h-6" />
      </button>

      <button
        onClick={nextSlide}
        className="absolute right-2 sm:right-6 top-1/2 -translate-y-1/2 z-30 w-8 h-8 sm:w-12 sm:h-12 rounded-full bg-black/40 hover:bg-[#a3481e] text-white flex items-center justify-center border border-white/20 backdrop-blur-md transition-all shadow-xl hover:scale-110 active:scale-95"
        title="Ảnh tiếp theo (Mũi tên phải)"
        aria-label="Ảnh tiếp theo"
      >
        <ChevronRight className="w-4 h-4 sm:w-6 sm:h-6" />
      </button>

    </div>
  );
};
