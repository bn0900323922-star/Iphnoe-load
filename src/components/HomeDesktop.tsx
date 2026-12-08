import React, { useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Image as ImageIcon, Lock, X } from 'lucide-react';
import { AppLockInfo, CharacterCard, DesktopTheme, PhoneAppId } from '../types';
import { PhoneStatusBar } from './PhoneStatusBar';
import { HomeAppIconArt } from './HomeIcons';

interface HomeDesktopProps {
  timeText: string;
  wallpaper: string;
  desktopTheme: DesktopTheme;
  gridColumns: 2 | 3;
  footerText: string;
  activeCharacter: CharacterCard;
  unreadHint?: string;
  worldbookCount: number;
  memoryCount: number;
  walletBalance: number;
  shopCount: number;
  browserCount: number;
  wishCount?: number;
  musicTrackCount?: number;
  momentsCount?: number;
  companionSubtitle?: string;
  lockedApps?: Partial<Record<PhoneAppId, AppLockInfo>>;
  customAppIcons?: Partial<Record<PhoneAppId, string>>;
  currentPage: 0 | 1;
  onChangePage: (page: 0 | 1) => void;
  gridOrder?: PhoneAppId[];
  dockOrder?: PhoneAppId[];
  onUpdateIconOrder?: (gridOrder: PhoneAppId[], dockOrder: PhoneAppId[]) => void;
  onUpdateWallpaper?: (wallpaperValue: string) => void;
  onOpenApp: (appId: PhoneAppId) => void;
  onLock: () => void;
}

const DEFAULT_GRID_ORDER: PhoneAppId[] = [
  'forum',
  'wallet',
  'chat',
  'moments',
  'shop',
  'location',
  'schedule',
  'game',
  'browser',
  'locks',
  'memory',
  'diary',
  'engine',
  'wish',
  'inspiration',
  'music',
];

const DEFAULT_DOCK_ORDER: PhoneAppId[] = ['locks', 'engine', 'character', 'worldbook'];

export const MONOCHROME_RIBBED_WALLPAPER_STYLE: React.CSSProperties = {
  backgroundColor: '#050507',
  backgroundImage: [
    'repeating-linear-gradient(90deg, rgba(255,255,255,0.065) 0px, rgba(255,255,255,0.065) 2px, rgba(0,0,0,0.58) 3.6px, rgba(72,72,78,0.14) 5.4px, rgba(0,0,0,0.42) 7px)',
    'radial-gradient(ellipse 68% 52% at 24% 25%, rgba(160,160,170,0.22) 0%, rgba(72,72,78,0.12) 46%, transparent 74%)',
    'radial-gradient(ellipse 56% 42% at 80% 34%, rgba(180,180,190,0.18) 0%, rgba(64,64,70,0.1) 50%, transparent 76%)',
    'radial-gradient(ellipse 84% 50% at 50% 78%, rgba(90,90,98,0.14) 0%, rgba(10,10,12,0.92) 66%, #000000 100%)',
  ].join(', '),
};

const QUICK_DARK_WALLPAPERS = [
  { id: 'monochrome_ribbed_dark', label: '黑白光栅', value: 'monochrome_ribbed_dark' },
  { id: 'pure_black', label: '极致纯黑', value: 'linear-gradient(180deg, #000000 0%, #09090b 100%)' },
  { id: 'dark_smoke', label: '暗黑胶片', value: '/src/assets/images/theme_wallpaper_dark_1796446273807.jpg' },
  { id: 'night_kt1', label: 'Empty Box 客厅', value: '/src/assets/images/emptybox_home_kt1_1796621336561.jpg' },
];

function getDesktopBgStyle(wallpaper: string): React.CSSProperties {
  if (!wallpaper || wallpaper === 'monochrome_ribbed_dark') {
    return MONOCHROME_RIBBED_WALLPAPER_STYLE;
  }
  if (wallpaper.includes('gradient')) {
    return { background: wallpaper };
  }
  return {
    backgroundImage: `url(${wallpaper})`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };
}

interface DesktopAppMeta {
  id: PhoneAppId;
  label: string;
  subtitle: string;
  badgeCount?: number;
}

export const HomeDesktop: React.FC<HomeDesktopProps> = ({
  timeText,
  wallpaper,
  desktopTheme,
  footerText,
  activeCharacter,
  unreadHint,
  worldbookCount,
  memoryCount,
  walletBalance,
  shopCount,
  browserCount,
  wishCount = 0,
  musicTrackCount = 3,
  momentsCount = 0,
  companionSubtitle,
  lockedApps,
  customAppIcons,
  currentPage,
  onChangePage,
  gridOrder,
  dockOrder,
  onUpdateIconOrder,
  onUpdateWallpaper,
  onOpenApp,
  onLock,
}) => {
  const activeLockCount = Object.values(lockedApps || {}).filter(
    (info) => info && info.unlockAt > Date.now()
  ).length;

  const [isReordering, setIsReordering] = useState(false);
  const [wallpaperPickerOpen, setWallpaperPickerOpen] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const [draggingSlot, setDraggingSlot] = useState<{
    zone: 'grid' | 'dock';
    index: number;
    appId: PhoneAppId;
    x: number;
    y: number;
  } | null>(null);

  const swipeStartRef = useRef<{ x: number; y: number; active: boolean; lockedHorizontal: boolean }>({
    x: 0,
    y: 0,
    active: false,
    lockedHorizontal: false,
  });
  const longPressTimerRef = useRef<number | null>(null);
  const wallpaperPressTimerRef = useRef<number | null>(null);
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const suppressNextClickRef = useRef(false);
  const lastEdgeFlipAtRef = useRef(0);

  const resolvedGridOrder =
    gridOrder && gridOrder.length >= 8 ? gridOrder : DEFAULT_GRID_ORDER;
  const resolvedDockOrder =
    dockOrder && dockOrder.length === 4 ? dockOrder : DEFAULT_DOCK_ORDER;

  const appMetaMap: Record<PhoneAppId, DesktopAppMeta> = {
    forum: { id: 'forum', label: '秘密基地', subtitle: companionSubtitle || '秘密基地' },
    schedule: { id: 'schedule', label: '日程', subtitle: '今日作息' },
    game: { id: 'game', label: '小游戏', subtitle: `${activeCharacter.name} 陪玩` },
    wallet: { id: 'wallet', label: '钱包', subtitle: `¥${walletBalance.toFixed(0)}` },
    chat: {
      id: 'chat',
      label: '微信',
      subtitle: unreadHint || '即时聊天',
      badgeCount: unreadHint ? 1 : undefined,
    },
    shop: { id: 'shop', label: '商城', subtitle: `${shopCount} 款好物` },
    location: { id: 'location', label: '位置', subtitle: '附近与行踪' },
    character: { id: 'character', label: '人设卡', subtitle: activeCharacter.name },
    worldbook: { id: 'worldbook', label: '世界书', subtitle: `${worldbookCount} 词条` },
    memory: { id: 'memory', label: '记忆本', subtitle: `${memoryCount} 条记忆` },
    diary: { id: 'diary', label: '日记', subtitle: '随手记' },
    browser: { id: 'browser', label: '浏览器', subtitle: `${browserCount} 条足迹` },
    engine: { id: 'engine', label: '设定', subtitle: '参数与存档' },
    locks: {
      id: 'locks',
      label: '锁记录',
      subtitle: activeLockCount > 0 ? `${activeLockCount} 项锁定` : '无锁定',
      badgeCount: activeLockCount > 0 ? activeLockCount : undefined,
    },
    wish: { id: 'wish', label: '许愿', subtitle: `${wishCount} 个心愿` },
    inspiration: { id: 'inspiration', label: '灵感', subtitle: '梗与文案库' },
    music: { id: 'music', label: '播放器', subtitle: `${musicTrackCount} 首曲目` },
    moments: { id: 'moments', label: '朋友圈', subtitle: momentsCount > 0 ? `${momentsCount} 条动态` : '图文日常' },
  };

  const page1Apps = resolvedGridOrder.slice(0, 12).map((id) => appMetaMap[id]).filter(Boolean);
  const page2Apps = resolvedGridOrder.slice(12).map((id) => appMetaMap[id]).filter(Boolean);
  const dockApps = resolvedDockOrder.map((id) => appMetaMap[id]).filter(Boolean);

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const clearWallpaperLongPress = () => {
    if (wallpaperPressTimerRef.current) {
      window.clearTimeout(wallpaperPressTimerRef.current);
      wallpaperPressTimerRef.current = null;
    }
  };

  const swapSlots = (
    fromZone: 'grid' | 'dock',
    fromIdx: number,
    toZone: 'grid' | 'dock',
    toIdx: number
  ) => {
    if (!onUpdateIconOrder) return;
    if (fromZone === toZone && fromIdx === toIdx) return;

    const nextGrid = [...resolvedGridOrder];
    const nextDock = [...resolvedDockOrder];

    if (fromZone === 'grid' && toZone === 'grid') {
      const a = nextGrid[fromIdx];
      const b = nextGrid[toIdx];
      if (!a || !b) return;
      nextGrid[fromIdx] = b;
      nextGrid[toIdx] = a;
    } else if (fromZone === 'dock' && toZone === 'dock') {
      const a = nextDock[fromIdx];
      const b = nextDock[toIdx];
      if (!a || !b) return;
      nextDock[fromIdx] = b;
      nextDock[toIdx] = a;
    } else if (fromZone === 'grid' && toZone === 'dock') {
      const a = nextGrid[fromIdx];
      const b = nextDock[toIdx];
      if (!a || !b) return;
      nextGrid[fromIdx] = b;
      nextDock[toIdx] = a;
    } else if (fromZone === 'dock' && toZone === 'grid') {
      const a = nextDock[fromIdx];
      const b = nextGrid[toIdx];
      if (!a || !b) return;
      nextDock[fromIdx] = b;
      nextGrid[toIdx] = a;
    }

    onUpdateIconOrder(nextGrid, nextDock);
  };

  const handleSlotPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    zone: 'grid' | 'dock',
    index: number,
    appId: PhoneAppId
  ) => {
    clearLongPress();
    clearWallpaperLongPress();
    suppressNextClickRef.current = false;

    if (isReordering) {
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture issues
      }
      setDraggingSlot({ zone, index, appId, x: e.clientX, y: e.clientY });
      return;
    }

    const startX = e.clientX;
    const startY = e.clientY;
    longPressTimerRef.current = window.setTimeout(() => {
      suppressNextClickRef.current = true;
      setIsSwiping(false);
      setDragOffsetPx(0);
      swipeStartRef.current.active = false;
      setIsReordering(true);
      setDraggingSlot({ zone, index, appId, x: startX, y: startY });
    }, 460);
  };

  const handleSlotPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingSlot) return;
    e.stopPropagation();
    suppressNextClickRef.current = true;
    setDraggingSlot((prev) => (prev ? { ...prev, x: e.clientX, y: e.clientY } : null));

    const now = Date.now();
    if (now - lastEdgeFlipAtRef.current > 700) {
      const parentRect = e.currentTarget.closest('.phone-page-viewport')?.getBoundingClientRect();
      if (parentRect) {
        if (currentPage === 0 && e.clientX > parentRect.right - 26) {
          lastEdgeFlipAtRef.current = now;
          onChangePage(1);
        } else if (currentPage === 1 && e.clientX < parentRect.left + 26) {
          lastEdgeFlipAtRef.current = now;
          onChangePage(0);
        }
      }
    }

    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const targetBtn = el?.closest('[data-drop-zone]') as HTMLElement | null;
    if (targetBtn) {
      const targetZone = targetBtn.dataset.dropZone as 'grid' | 'dock';
      const targetIdx = Number(targetBtn.dataset.dropIndex);
      if (
        (targetZone === 'grid' || targetZone === 'dock') &&
        !Number.isNaN(targetIdx) &&
        (targetZone !== draggingSlot.zone || targetIdx !== draggingSlot.index)
      ) {
        swapSlots(draggingSlot.zone, draggingSlot.index, targetZone, targetIdx);
        setDraggingSlot((prev) =>
          prev ? { ...prev, zone: targetZone, index: targetIdx } : null
        );
      }
    }
  };

  const handleSlotPointerUp = () => {
    clearLongPress();
    if (draggingSlot) {
      setDraggingSlot(null);
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 90);
    }
  };

  const handleSwipeDown = (e: React.PointerEvent<HTMLDivElement>) => {
    clearWallpaperLongPress();
    if (isReordering || draggingSlot) return;

    const targetEl = e.target as HTMLElement | null;
    const pressedAppSlot = Boolean(targetEl?.closest('button[data-drop-zone]'));

    if (!pressedAppSlot && !targetEl?.closest('button')) {
      wallpaperPressTimerRef.current = window.setTimeout(() => {
        swipeStartRef.current.active = false;
        setIsSwiping(false);
        setDragOffsetPx(0);
        setWallpaperPickerOpen(true);
      }, 500);
    }

    swipeStartRef.current = { x: e.clientX, y: e.clientY, active: true, lockedHorizontal: false };
    setDragOffsetPx(0);
  };

  const handleSwipeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current.active || isReordering || draggingSlot) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;
    if (Math.hypot(dx, dy) > 10) {
      clearWallpaperLongPress();
    }
    if (
      !swipeStartRef.current.lockedHorizontal &&
      Math.abs(dx) > 18 &&
      Math.abs(dx) > Math.abs(dy) * 1.25
    ) {
      swipeStartRef.current.lockedHorizontal = true;
      setIsSwiping(true);
      clearLongPress();
    }
    if (swipeStartRef.current.lockedHorizontal) {
      suppressNextClickRef.current = true;
      const resisting = (currentPage === 0 && dx > 0) || (currentPage === 1 && dx < 0);
      setDragOffsetPx(resisting ? dx * 0.28 : Math.max(-340, Math.min(340, dx)));
    }
  };

  const handleSwipeUp = (e: React.PointerEvent<HTMLDivElement>) => {
    clearLongPress();
    clearWallpaperLongPress();
    const s = swipeStartRef.current;
    swipeStartRef.current.active = false;
    setIsSwiping(false);
    setDragOffsetPx(0);

    if (!s.active || isReordering || draggingSlot) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (s.lockedHorizontal && Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy) * 0.95) {
      suppressNextClickRef.current = true;
      if (dx < 0 && currentPage === 0) {
        onChangePage(1);
      } else if (dx > 0 && currentPage === 1) {
        onChangePage(0);
      }
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 110);
    } else {
      suppressNextClickRef.current = false;
    }
  };

  const handleUploadWallpaperFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpdateWallpaper) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateWallpaper(reader.result);
        setWallpaperPickerOpen(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const renderIconTile = (
    app: DesktopAppMeta,
    zone: 'grid' | 'dock',
    slotIndex: number,
    showLabel = true
  ) => {
    const lockInfo = lockedApps?.[app.id];
    const isAppLocked = Boolean(lockInfo && lockInfo.unlockAt > Date.now());
    const isDraggingThis =
      draggingSlot?.zone === zone && draggingSlot?.index === slotIndex;

    return (
      <button
        key={`${zone}-${app.id}-${slotIndex}`}
        type="button"
        data-drop-zone={zone}
        data-drop-index={slotIndex}
        onPointerDown={(e) => handleSlotPointerDown(e, zone, slotIndex, app.id)}
        onPointerMove={handleSlotPointerMove}
        onPointerUp={handleSlotPointerUp}
        onPointerCancel={handleSlotPointerUp}
        onClick={(e) => {
          e.stopPropagation();
          if (suppressNextClickRef.current) {
            suppressNextClickRef.current = false;
            return;
          }
          if (isReordering) return;
          onOpenApp(app.id);
        }}
        className={`group flex flex-col items-center justify-start focus-visible:outline-2 focus-visible:outline-white/80 rounded-2xl transition-transform select-none touch-manipulation ${
          isDraggingThis
            ? 'opacity-35 scale-95'
            : isReordering
            ? 'animate-[wiggle_0.34s_ease-in-out_infinite_alternate] cursor-grab active:cursor-grabbing'
            : 'active:scale-[0.94]'
        }`}
      >
        <div
          className={`relative w-[56px] h-[56px] rounded-[16px] transition-all duration-150 ${
            isReordering ? 'ring-2 ring-white/55' : 'group-hover:scale-[1.03]'
          } bg-white/10 border border-white/15 shadow-[0_6px_18px_rgba(0,0,0,0.65)]`}
        >
          <div className="w-full h-full rounded-[15px] overflow-hidden relative bg-[#0e0e11]">
            <HomeAppIconArt
              appId={app.id}
              theme={desktopTheme}
              characterAvatar={activeCharacter.avatar}
              customIcon={customAppIcons?.[app.id]}
            />
            {isAppLocked && (
              <div
                aria-label="已上锁"
                className="absolute inset-0 bg-black/78 backdrop-blur-[1px] flex flex-col items-center justify-center gap-0.5"
              >
                <Lock className="w-3.5 h-3.5 text-red-500" />
                <span className="pixel-lock-text text-[10px] font-bold leading-none">
                  已锁
                </span>
              </div>
            )}
          </div>

          {typeof app.badgeCount === 'number' && app.badgeCount > 0 && !isAppLocked && (
            <span
              aria-label={`${app.badgeCount}条新提醒`}
              className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#e23b32] text-white text-[10px] font-extrabold flex items-center justify-center shadow-sm ring-1 ring-white/40 tabular-nums"
            >
              {app.badgeCount}
            </span>
          )}
        </div>

        {showLabel && (
          <span
            className={`mt-1.5 text-[11px] font-bold leading-tight whitespace-nowrap tracking-tight ${
              isAppLocked
                ? 'pixel-lock-text font-bold'
                : 'text-white/95 drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]'
            }`}
          >
            {app.label}
          </span>
        )}
      </button>
    );
  };

  return (
    <div
      style={getDesktopBgStyle(wallpaper)}
      className="phone-page-viewport relative flex-1 flex flex-col overflow-hidden select-none bg-black"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-gradient-to-b from-black/30 via-black/15 to-black/45"
      />

      <PhoneStatusBar
        timeText={timeText}
        tone="light"
        rightLabel="Load OS"
      />

      {/* Clean iPhone-style Top Strip (no cream/arrange/dressup buttons) */}
      <div className="relative z-10 px-4 pt-0.5 pb-1.5 flex items-center justify-between gap-2 min-h-[34px]">
        <span className="text-[11px] font-bold truncate max-w-[190px] text-white/75 drop-shadow">
          {activeCharacter.statusText}
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          {isReordering && (
            <button
              type="button"
              onClick={() => setIsReordering(false)}
              className="h-7 px-3 rounded-full bg-white text-black text-[11.5px] font-extrabold flex items-center gap-1 shadow-lg active:scale-95 transition-transform"
            >
              <Check className="w-3 h-3" />
              <span>完成</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLock}
            aria-label="锁屏"
            title="回到锁屏"
            className="w-7 h-7 rounded-full flex items-center justify-center backdrop-blur-md bg-white/10 text-white/90 border border-white/15 hover:bg-white/20 transition-colors"
          >
            <Lock className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Main Home Content with Full-Height Horizontal Swipe Pages & Long-Press Wallpaper / App Reorder */}
      <div
        onPointerDown={handleSwipeDown}
        onPointerMove={handleSwipeMove}
        onPointerUp={handleSwipeUp}
        onPointerCancel={handleSwipeUp}
        className="relative z-10 flex-1 flex flex-col justify-between px-4 pt-2 pb-2.5 overflow-hidden touch-pan-y"
      >
        <div className="flex-1 flex flex-col justify-start space-y-2.5">
          {isReordering && (
            <div className="text-center text-[11px] font-bold text-white/90 bg-zinc-900/90 border border-white/15 rounded-xl py-1 px-2.5">
              拖动图标可跨页调换位置，点右上角「完成」退出整理
            </div>
          )}

          {/* Swipeable 2-Page Container */}
          <div className="overflow-hidden flex-1">
            <div
              className={`flex w-[200%] h-full ${
                isSwiping ? '' : 'transition-transform duration-300 ease-out'
              }`}
              style={{
                transform: `translateX(calc(-${currentPage * 50}% + ${dragOffsetPx}px))`,
              }}
            >
              {/* Page 1: 12 icons (3 rows x 4 cols) */}
              <div className="w-1/2 pr-1">
                <div className="grid grid-cols-4 gap-x-2.5 gap-y-4 pt-2">
                  {page1Apps.map((app, i) => renderIconTile(app, 'grid', i, true))}
                </div>
              </div>

              {/* Page 2: Wish, Inspiration, Music & overflow icons */}
              <div className="w-1/2 pl-1">
                <div className="grid grid-cols-4 gap-x-2.5 gap-y-4 pt-2">
                  {page2Apps.map((app, i) => renderIconTile(app, 'grid', 12 + i, true))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Pagination Indicator + Dock */}
        <div className="pt-2 space-y-2.5 shrink-0">
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={() => onOpenApp('engine')}
              className="text-[10.5px] font-bold px-3 py-0.5 rounded-lg transition-colors truncate max-w-full text-white/60 hover:text-white"
            >
              {footerText || '秘密基地 · 只属于 Load 与你的局部世界'}
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-label="上一页"
                disabled={currentPage === 0}
                onClick={() => onChangePage(0)}
                className="w-6 h-6 rounded-full flex items-center justify-center transition-opacity disabled:opacity-30 bg-white/12 text-white border border-white/15"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <div className="flex items-center gap-2 px-3 py-1 rounded-full backdrop-blur-md bg-black/50 border border-white/15">
                {[0, 1].map((pageIdx) => {
                  const active = currentPage === pageIdx;
                  return (
                    <button
                      key={pageIdx}
                      type="button"
                      aria-label={`切换到第 ${pageIdx + 1} 页`}
                      onClick={() => onChangePage(pageIdx as 0 | 1)}
                      className={`h-2 rounded-full transition-all ${
                        active ? 'w-5 bg-white' : 'w-2 bg-white/35'
                      }`}
                    />
                  );
                })}
              </div>
              <button
                type="button"
                aria-label="下一页"
                disabled={currentPage === 1}
                onClick={() => onChangePage(1)}
                className="w-6 h-6 rounded-full flex items-center justify-center transition-opacity disabled:opacity-30 bg-white/12 text-white border border-white/15"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="rounded-[24px] px-3.5 py-2.5 grid grid-cols-4 gap-2 backdrop-blur-xl bg-black/65 border border-white/15 shadow-[0_12px_32px_rgba(0,0,0,0.75)]">
            {dockApps.map((app, i) => renderIconTile(app, 'dock', i, false))}
          </div>
        </div>
      </div>

      {/* Floating Drag Ghost Preview */}
      {draggingSlot && (
        <div
          style={{
            left: draggingSlot.x - 32,
            top: draggingSlot.y - 32,
          }}
          className="pointer-events-none fixed z-50 w-16 h-16 rounded-[18px] overflow-hidden shadow-2xl scale-110 ring-2 ring-white/90 opacity-90"
        >
          <HomeAppIconArt
            appId={draggingSlot.appId}
            theme={desktopTheme}
            customIcon={customAppIcons?.[draggingSlot.appId]}
          />
        </div>
      )}

      {/* iPhone-style Long-Press Wallpaper Photo Picker */}
      {wallpaperPickerOpen && (
        <div
          onClick={() => setWallpaperPickerOpen(false)}
          className="absolute inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end justify-center p-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-[26px] bg-zinc-950 border border-zinc-800 p-4 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[14px] font-extrabold text-white">自定桌布照片</h3>
                <p className="text-[11px] font-semibold text-zinc-400">
                  长按桌面空白处可随时更换壁纸照片
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWallpaperPickerOpen(false)}
                className="w-7 h-7 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => wallpaperInputRef.current?.click()}
              className="w-full py-2.5 rounded-2xl bg-white text-black text-[12.5px] font-extrabold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
            >
              <ImageIcon className="w-4 h-4" />
              <span>从手机相册选照片当桌布</span>
            </button>
            <input
              ref={wallpaperInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadWallpaperFile}
              className="hidden"
            />

            <div className="grid grid-cols-2 gap-2">
              {QUICK_DARK_WALLPAPERS.map((wp) => {
                const selected = wallpaper === wp.value;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => {
                      onUpdateWallpaper?.(wp.value);
                      setWallpaperPickerOpen(false);
                    }}
                    className={`rounded-xl p-2 text-left border transition-colors ${
                      selected
                        ? 'border-white bg-zinc-900 text-white'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white'
                    }`}
                  >
                    <div
                      style={getDesktopBgStyle(wp.value)}
                      className="w-full h-11 rounded-lg mb-1.5 border border-white/10"
                    />
                    <span className="text-[11px] font-bold block truncate">{wp.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

