import React from 'react';

export type CharacterState = 'idle' | 'walking' | 'serving' | 'cooking' | 'prep' | 'pass' | 'cleaning' | 'greeting' | 'seated';

interface BaseCharacterProps {
  speed?: number; // 1, 1.5, 2
  isPaused?: boolean;
  className?: string;
}

interface WaiterProps extends BaseCharacterProps {
  gender?: 'male' | 'female';
  state?: 'idle' | 'walking' | 'serving';
  direction?: 'left' | 'right';
  targetTable?: string;
}

interface ChefProps extends BaseCharacterProps {
  role?: 'head_chef' | 'expediter';
  state?: 'cooking' | 'prep' | 'pass';
  direction?: 'left' | 'right';
}

interface HostProps extends BaseCharacterProps {
  state?: 'greeting' | 'idle';
}

interface CleanerProps extends BaseCharacterProps {
  state?: 'cleaning' | 'walking';
  direction?: 'left' | 'right';
  targetTable?: string;
}

interface SeatedGuestProps extends BaseCharacterProps {
  variant?: 1 | 2 | 3 | 4;
  position?: 'top' | 'bottom' | 'left' | 'right';
  tableCode?: string;
  guestIndex?: number;
}

/**
 * 1. BỒI BÀN (WAITER / WAITRESS)
 * Đồng phục: Sơ mi trắng, áo ghi-lê navy tối màu, nơ cổ đỏ burgundy, khay phục vụ đĩa đậy cloche có khói
 */
export const WaiterSprite: React.FC<WaiterProps> = ({
  gender = 'male',
  state = 'walking',
  direction = 'right',
  speed = 1,
  isPaused = false,
  targetTable,
  className = '',
}) => {
  const imgSrc =
    gender === 'female'
      ? state === 'idle'
        ? '/images/characters/waiter/waiter_female_idle.svg'
        : '/images/characters/waiter/waiter_female_walking.svg'
      : state === 'idle'
        ? '/images/characters/waiter/waiter_male_idle.svg'
        : '/images/characters/waiter/waiter_male_walking.svg';

  const animDuration = isPaused ? 0 : (state === 'serving' ? 2 : 0.8) / speed;

  return (
    <div
      className={`group/waiter relative flex flex-col items-center pointer-events-auto cursor-pointer ${className}`}
      title={`Bồi bàn (${gender === 'male' ? 'Nam' : 'Nữ'})${targetTable ? ` · Đang phục vụ bàn ${targetTable}` : ' · Đang tuần tra'}`}
    >
      {/* Role Pill Badge */}
      <div className="absolute -top-4.5 z-30 flex items-center gap-1 bg-stone-900/90 text-amber-300 border border-amber-400/40 text-[9px] font-bold px-1.5 py-0.2 rounded-full whitespace-nowrap shadow-md pointer-events-none group-hover/waiter:scale-110 transition-transform">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
        <span>Bồi bàn{targetTable ? ` → ${targetTable}` : ''}</span>
      </div>

      {/* Animated Character Body with Facing Direction */}
      <div
        style={{
          transform: `scaleX(${direction === 'left' ? -1 : 1})`,
          transition: 'transform 0.3s ease',
        }}
        className="relative w-10 h-13 flex items-center justify-center"
      >
        <img
          src={imgSrc}
          alt="Bồi bàn Hương Việt"
          className="w-full h-full object-contain filter drop-shadow-md select-none pointer-events-none"
          style={{
            animation: !isPaused
              ? state === 'walking'
                ? `char-walk-bob ${animDuration}s infinite ease-in-out`
                : state === 'serving'
                ? `char-serve-lean ${animDuration}s infinite ease-in-out`
                : 'char-idle-breathe 2.5s infinite ease-in-out'
              : 'none',
          }}
        />
      </div>

      {/* Interactive Tooltip on Hover */}
      <div className="absolute top-12 opacity-0 group-hover/waiter:opacity-100 transition-opacity z-50 pointer-events-none bg-stone-950/95 text-stone-100 text-[10px] py-1 px-2 rounded-lg border border-amber-500/30 whitespace-nowrap shadow-xl">
        <p className="font-bold text-amber-300">Nhân viên Phục vụ ({gender === 'male' ? 'Nam' : 'Nữ'})</p>
        <p className="text-stone-300 text-[9px]">
          {state === 'serving' ? `Đang dọn món lên bàn ${targetTable || ''}` : 'Mang món từ quầy Pass đến bàn'}
        </p>
      </div>
    </div>
  );
};

/**
 * 2. ĐẦU BẾP (CHEF / EXPEDITER)
 * Đồng phục: Áo bếp trắng 2 hàng khuy, mũ toque cao, chảo xào có lửa/khói, chuyển động thực sự
 */
export const ChefSprite: React.FC<ChefProps> = ({
  role = 'head_chef',
  state = 'cooking',
  direction = 'right',
  speed = 1,
  isPaused = false,
  className = '',
}) => {
  const imgSrc =
    role === 'head_chef'
      ? '/images/characters/chef/chef_male_cook.svg'
      : '/images/characters/chef/chef_prep_pass.svg';

  const animDuration = isPaused ? 0 : (role === 'head_chef' ? 1.4 : 1.8) / speed;

  return (
    <div
      className={`group/chef relative flex flex-col items-center pointer-events-auto cursor-pointer ${className}`}
      title={role === 'head_chef' ? 'Bếp trưởng · Đang chế biến món ăn' : 'Tiếp thực quầy Pass · Giao nhận món'}
    >
      {/* Role Pill Badge */}
      <div className="absolute -top-4.5 z-30 flex items-center gap-1 bg-stone-900/90 text-orange-300 border border-orange-400/40 text-[9px] font-bold px-1.5 py-0.2 rounded-full whitespace-nowrap shadow-md pointer-events-none group-hover/chef:scale-110 transition-transform">
        <span className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-pulse" />
        <span>{role === 'head_chef' ? 'Bếp trưởng' : 'Quầy Pass'}</span>
      </div>

      <div
        style={{
          transform: `scaleX(${direction === 'left' ? -1 : 1})`,
          transition: 'transform 0.3s ease',
        }}
        className="relative w-10 h-13 flex items-center justify-center"
      >
        <img
          src={imgSrc}
          alt="Đầu bếp Hương Việt"
          className="w-full h-full object-contain filter drop-shadow-md select-none pointer-events-none"
          style={{
            animation: !isPaused
              ? role === 'head_chef'
                ? `char-cook-pan ${animDuration}s infinite ease-in-out`
                : `char-pass-motion ${animDuration}s infinite ease-in-out`
              : 'none',
          }}
        />
      </div>

      <div className="absolute top-12 opacity-0 group-hover/chef:opacity-100 transition-opacity z-50 pointer-events-none bg-stone-950/95 text-stone-100 text-[10px] py-1 px-2 rounded-lg border border-orange-500/30 whitespace-nowrap shadow-xl">
        <p className="font-bold text-orange-300">{role === 'head_chef' ? 'Bếp trưởng điều hành' : 'Tiếp thực / Kiểm món'}</p>
        <p className="text-stone-300 text-[9px]">
          {role === 'head_chef' ? 'Đang thao tác bếp nấu & chế biến món ăn' : 'Kiểm tra món chín và giao cho bồi bàn'}
        </p>
      </div>
    </div>
  );
};

/**
 * 3. LỄ TÂN (RECEPTIONIST / HOSTESS)
 * Đồng phục: Áo dài đỏ truyền thống viền vàng kim, động tác cúi chào đón khách tại sảnh vào
 */
export const HostSprite: React.FC<HostProps> = ({
  state = 'greeting',
  speed = 1,
  isPaused = false,
  className = '',
}) => {
  const imgSrc = '/images/characters/host/host_female_greet.svg';
  const animDuration = isPaused ? 0 : 2.4 / speed;

  return (
    <div
      className={`group/host relative flex flex-col items-center pointer-events-auto cursor-pointer ${className}`}
      title="Lễ tân nhà hàng · Đang đón tiếp khách tại lối vào chính"
    >
      <div className="absolute -top-4.5 z-30 flex items-center gap-1 bg-stone-900/90 text-amber-200 border border-amber-400/40 text-[9px] font-bold px-1.5 py-0.2 rounded-full whitespace-nowrap shadow-md pointer-events-none group-hover/host:scale-110 transition-transform">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
        <span>Lễ tân</span>
      </div>

      <div className="relative w-10 h-13 flex items-center justify-center">
        <img
          src={imgSrc}
          alt="Lễ tân Hương Việt"
          className="w-full h-full object-contain filter drop-shadow-md select-none pointer-events-none"
          style={{
            animation: !isPaused ? `char-greet-bow ${animDuration}s infinite ease-in-out` : 'none',
          }}
        />
      </div>

      <div className="absolute top-12 opacity-0 group-hover/host:opacity-100 transition-opacity z-50 pointer-events-none bg-stone-950/95 text-stone-100 text-[10px] py-1 px-2 rounded-lg border border-amber-500/30 whitespace-nowrap shadow-xl">
        <p className="font-bold text-amber-300">Lễ tân nhà hàng Hương Việt</p>
        <p className="text-stone-300 text-[9px]">Tiếp đón, tra cứu đặt bàn và hướng dẫn khách vào bàn</p>
      </div>
    </div>
  );
};

/**
 * 4. NHÂN VIÊN DỌN BÀN (CLEANER / BUSSER)
 * Tạp dề tím, bình xịt cồn y tế, khăn lau microfiber với hoạt ảnh lau bàn di chuyển
 */
export const CleanerSprite: React.FC<CleanerProps> = ({
  state = 'cleaning',
  direction = 'right',
  speed = 1,
  isPaused = false,
  targetTable,
  className = '',
}) => {
  const imgSrc = '/images/characters/cleaner/cleaner_wipe.svg';
  const animDuration = isPaused ? 0 : (state === 'cleaning' ? 1.2 : 0.9) / speed;

  return (
    <div
      className={`group/cleaner relative flex flex-col items-center pointer-events-auto cursor-pointer ${className}`}
      title={`Nhân viên vệ sinh · ${targetTable ? `Đang dọn bàn ${targetTable}` : 'Đang chuẩn bị dụng cụ'}`}
    >
      <div className="absolute -top-4.5 z-30 flex items-center gap-1 bg-stone-900/90 text-purple-300 border border-purple-400/40 text-[9px] font-bold px-1.5 py-0.2 rounded-full whitespace-nowrap shadow-md pointer-events-none group-hover/cleaner:scale-110 transition-transform">
        <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-spin" />
        <span>Dọn bàn{targetTable ? ` ${targetTable}` : ''}</span>
      </div>

      <div
        style={{
          transform: `scaleX(${direction === 'left' ? -1 : 1})`,
          transition: 'transform 0.3s ease',
        }}
        className="relative w-10 h-13 flex items-center justify-center"
      >
        <img
          src={imgSrc}
          alt="Nhân viên dọn bàn"
          className="w-full h-full object-contain filter drop-shadow-md select-none pointer-events-none"
          style={{
            animation: !isPaused
              ? state === 'cleaning'
                ? `char-wipe-sweep ${animDuration}s infinite ease-in-out`
                : `char-walk-bob ${animDuration}s infinite ease-in-out`
              : 'none',
          }}
        />
      </div>

      <div className="absolute top-12 opacity-0 group-hover/cleaner:opacity-100 transition-opacity z-50 pointer-events-none bg-stone-950/95 text-stone-100 text-[10px] py-1 px-2 rounded-lg border border-purple-500/30 whitespace-nowrap shadow-xl">
        <p className="font-bold text-purple-300">Nhân viên Thu dọn & Vệ sinh</p>
        <p className="text-stone-300 text-[9px]">Dọn dẹp đĩa chén, khử khuẩn mặt bàn và sắp xếp ghế</p>
      </div>
    </div>
  );
};

/**
 * 5. KHÁCH HÀNG (SEATED GUESTS)
 * 4 biến thể nhân vật nam/nữ đa dạng (ăn, cười nói, nâng ly, thưởng thức tráng miệng)
 */
export const SeatedGuestSprite: React.FC<SeatedGuestProps> = ({
  variant = 1,
  position = 'top',
  tableCode,
  guestIndex = 1,
  speed = 1,
  isPaused = false,
  className = '',
}) => {
  const images = {
    1: '/images/characters/guest/guest_male_eat.svg',
    2: '/images/characters/guest/guest_female_chat.svg',
    3: '/images/characters/guest/guest_male_drink.svg',
    4: '/images/characters/guest/guest_female_dine.svg',
  };

  const descriptions = {
    1: 'Thực khách nam · Đang gắp món',
    2: 'Thực khách nữ · Đang trò chuyện vui vẻ',
    3: 'Thực khách nam · Đang nâng ly thưởng thức',
    4: 'Thực khách nữ · Đang thưởng thức tráng miệng',
  };

  const imgSrc = images[variant] || images[1];
  const desc = descriptions[variant] || descriptions[1];

  // Slight stagger in animation based on guestIndex
  const delay = (guestIndex * 0.4) % 2;
  const duration = (2.2 + (guestIndex % 3) * 0.4) / speed;

  return (
    <div
      className={`group/guest relative flex flex-col items-center pointer-events-auto cursor-pointer ${className}`}
      title={`${desc} tại bàn ${tableCode || ''}`}
    >
      <div className="relative w-8 h-10 flex items-center justify-center">
        <img
          src={imgSrc}
          alt="Khách dùng bữa"
          className="w-full h-full object-contain filter drop-shadow select-none pointer-events-none"
          style={{
            animation: !isPaused
              ? `char-dine-eat ${duration}s infinite ease-in-out ${delay}s`
              : 'none',
          }}
        />
      </div>

      {/* Subtle tooltip */}
      <div className="absolute top-10 opacity-0 group-hover/guest:opacity-100 transition-opacity z-50 pointer-events-none bg-stone-900/95 text-stone-100 text-[9px] py-1 px-2 rounded-md border border-white/20 whitespace-nowrap shadow-lg">
        <p className="font-semibold text-amber-300">{desc}</p>
        <p className="text-stone-400 text-[8px]">Bàn {tableCode || ''} (Đang phục vụ)</p>
      </div>
    </div>
  );
};
