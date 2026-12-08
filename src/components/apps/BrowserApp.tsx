import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  ChevronLeft,
  Globe,
  Loader2,
  Plus,
  X,
  History,
  Lock,
  ArrowUpRight,
  Compass,
  BookOpen,
  CloudRain,
  Code2,
  Sparkles,
  Utensils,
  Bookmark,
  BookmarkCheck,
  Dices,
  Timer,
  CalendarHeart,
  RotateCcw,
  Play,
  Pause,
} from 'lucide-react';
import { BrowserHistoryItem, EngineConfig } from '../../types';
import { toCustomApiPayload } from '../../utils/apiClient';
import { PhoneStatusBar } from '../PhoneStatusBar';

interface BrowserAppProps {
  timeText: string;
  history: BrowserHistoryItem[];
  engine: EngineConfig;
  onBack: () => void;
  onAddHistoryItem: (item: BrowserHistoryItem) => void;
}

const BOOKMARKS_STORAGE_KEY = 'load_browser_bookmarks_v1';

function getBucketLabel(ts: number): string {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  if (ts >= todayStart) return '今天';
  if (ts >= todayStart - dayMs) return '昨天';
  if (ts >= todayStart - dayMs * 2) return '前天';
  const d = new Date(ts);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function formatClockOnly(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const EXPLORE_CHANNELS: Array<{
  tag: string;
  title: string;
  query: string;
  desc: string;
}> = [
  {
    tag: '深夜食堂',
    title: '热牛奶加肉桂失眠配方',
    query: '热牛奶加肉桂失眠配方',
    desc: '微甜不腻的睡前温饮做法与比例',
  },
  {
    tag: '摄影胶片',
    title: '黑白胶片冲洗与颗粒控制',
    query: '黑白胶片冲洗与颗粒控制',
    desc: '暗房显影温度与银盐质感笔记',
  },
  {
    tag: '校园漫游',
    title: '雨夜校园图书馆与钟楼传说',
    query: '雨夜校园图书馆熄灯时间与旧钟楼故事',
    desc: '听雨看书的安静角落攻略',
  },
  {
    tag: '生活手作',
    title: '苹果切兔耳与便当摆盘技巧',
    query: '苹果切兔耳摆盘技巧',
    desc: '三分钟学会的可爱果盘细节',
  },
  {
    tag: '灵感杂谈',
    title: '适合两人窝在沙发看的旧电影',
    query: '适合雨天窝在沙发一起看的文艺旧电影推荐',
    desc: '九十年代胶片色调与温柔配乐清单',
  },
  {
    tag: '气象百科',
    title: '城市夜景薄雾形成条件观测',
    query: '城市夜景薄雾形成条件与天文观测',
    desc: '夜空透明度与流星雨观测窗口',
  },
];

const DECISION_PRESETS = [
  '草莓奶油小蛋糕',
  '冰镇海盐荔枝汽水',
  '热焦糖布丁',
  '抹茶红豆千层',
  '现烤可颂配热拿铁',
  '深夜关东煮萝卜',
];

export const BrowserApp: React.FC<BrowserAppProps> = ({
  timeText,
  history,
  engine,
  onBack,
  onAddHistoryItem,
}) => {
  const [openTabIds, setOpenTabIds] = useState<string[]>(() =>
    history.slice(0, 4).map((item) => item.id)
  );
  const [activeTabId, setActiveTabId] = useState<string | null>(() => history[0]?.id || null);
  const [viewMode, setViewMode] = useState<'reader' | 'tabs' | 'history'>('reader');
  const [homeTab, setHomeTab] = useState<'explore' | 'bookmarks' | 'tools'>('explore');
  const [searchInput, setSearchInput] = useState('');
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Bookmarks persisted locally
  const [bookmarkIds, setBookmarkIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(bookmarkIds));
    } catch {
      // ignore
    }
  }, [bookmarkIds]);

  // Mini Tool 1: Decision Spinner
  const [customOptionsInput, setCustomOptionsInput] = useState(DECISION_PRESETS.join('、'));
  const [spinningChoice, setSpinningChoice] = useState(false);
  const [chosenResult, setChosenResult] = useState<string | null>(null);

  // Mini Tool 2: Countdown Day Calculator
  const [targetDateStr, setTargetDateStr] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  });
  const [countdownLabel, setCountdownLabel] = useState('下次见面的日子');

  // Mini Tool 3: Focus Pomodoro Timer
  const [focusSecLeft, setFocusSecLeft] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);

  useEffect(() => {
    if (!focusRunning) return;
    const tid = window.setInterval(() => {
      setFocusSecLeft((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(tid);
  }, [focusRunning]);

  const openTabs = useMemo(
    () =>
      openTabIds
        .map((id) => history.find((item) => item.id === id))
        .filter((item): item is BrowserHistoryItem => Boolean(item)),
    [openTabIds, history]
  );

  const activeTab = useMemo(
    () => (activeTabId ? history.find((item) => item.id === activeTabId) || null : null),
    [activeTabId, history]
  );

  const bookmarkedItems = useMemo(
    () => history.filter((item) => bookmarkIds.includes(item.id)),
    [history, bookmarkIds]
  );

  const groupedHistory = useMemo(() => {
    const sorted = [...history].sort((a, b) => b.visitedAt - a.visitedAt);
    const map = new Map<string, BrowserHistoryItem[]>();
    for (const item of sorted) {
      const label = getBucketLabel(item.visitedAt);
      const bucket = map.get(label) || [];
      bucket.push(item);
      map.set(label, bucket);
    }
    return Array.from(map.entries());
  }, [history]);

  const toggleBookmark = (itemId: string) => {
    setBookmarkIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [itemId, ...prev]
    );
  };

  const openItemAsTab = (itemId: string) => {
    setOpenTabIds((prev) => (prev.includes(itemId) ? prev : [itemId, ...prev]));
    setActiveTabId(itemId);
    setViewMode('reader');
    setErrorMsg('');
  };

  const closeTab = (itemId: string) => {
    const remaining = openTabIds.filter((id) => id !== itemId);
    setOpenTabIds(remaining);
    if (activeTabId === itemId) {
      setActiveTabId(remaining[0] || null);
    }
  };

  const visitQuery = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q || loadingSearch) return;
    setLoadingSearch(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/browser-visit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          customConfig: toCustomApiPayload(engine),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '访问页面失败');
      const newItem: BrowserHistoryItem = {
        id: `bh_${Date.now()}`,
        title: data.title || `${q} - 搜索结果`,
        domain: data.domain || 'search.local',
        category: data.category || '百科',
        visitedAt: Date.now(),
        durationLabel: '1m20s',
        summary: data.summary || '',
        content: data.content || '',
      };
      onAddHistoryItem(newItem);
      setOpenTabIds((prev) => [newItem.id, ...prev]);
      setActiveTabId(newItem.id);
      setViewMode('reader');
      setSearchInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '加载网页失败，请重试');
    } finally {
      setLoadingSearch(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    visitQuery(searchInput);
  };

  const renderCategoryIcon = (category: string) => {
    if (category.includes('气象')) return <CloudRain className="w-4 h-4 text-sky-400" />;
    if (category.includes('料理')) return <Utensils className="w-4 h-4 text-amber-400" />;
    if (category.includes('技术')) return <Code2 className="w-4 h-4 text-indigo-400" />;
    if (category.includes('手工')) return <Sparkles className="w-4 h-4 text-violet-400" />;
    if (category.includes('校园')) return <Compass className="w-4 h-4 text-emerald-400" />;
    return <BookOpen className="w-4 h-4 text-zinc-400" />;
  };

  const stepToPrevTab = () => {
    if (openTabs.length <= 1 || !activeTabId) {
      setViewMode('tabs');
      return;
    }
    const idx = openTabIds.indexOf(activeTabId);
    const nextIdx = (idx + 1) % openTabIds.length;
    setActiveTabId(openTabIds[nextIdx]);
  };

  const handleSpinDecision = () => {
    if (spinningChoice) return;
    const pool = customOptionsInput
      .split(/[、,，\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (pool.length === 0) return;
    setSpinningChoice(true);
    let ticks = 0;
    const iv = window.setInterval(() => {
      setChosenResult(pool[Math.floor(Math.random() * pool.length)]);
      ticks++;
      if (ticks >= 12) {
        window.clearInterval(iv);
        setSpinningChoice(false);
      }
    }, 85);
  };

  const countdownDays = useMemo(() => {
    const today = new Date();
    const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const [y, m, d] = targetDateStr.split('-').map(Number);
    const t1 = new Date(y || today.getFullYear(), (m || 1) - 1, d || 1).getTime();
    return Math.round((t1 - t0) / 86400000);
  }, [targetDateStr]);

  /* -------------------- 2-Column Mobile Tab Switcher View -------------------- */
  if (viewMode === 'tabs') {
    return (
      <div className="flex-1 flex flex-col bg-black text-zinc-100 overflow-hidden">
        <div className="bg-black border-b border-zinc-800 shrink-0">
          <PhoneStatusBar timeText={timeText} tone="light" />
          <div className="h-[50px] px-2 flex items-center justify-between">
            <button
              type="button"
              onClick={onBack}
              className="min-w-[44px] min-h-[44px] px-2 flex items-center gap-0.5 text-sm font-bold text-zinc-300 hover:text-white rounded-xl whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
              <span>桌面</span>
            </button>
            <h1 className="text-[15px] font-extrabold text-white whitespace-nowrap">
              标签页 ({openTabs.length})
            </h1>
            <button
              type="button"
              onClick={() => setViewMode('history')}
              className="min-w-[44px] min-h-[44px] px-2.5 flex items-center gap-1 text-xs font-bold text-zinc-300 hover:text-white rounded-xl whitespace-nowrap shrink-0"
            >
              <History className="w-4 h-4" />
              <span>足迹</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3.5 phone-scroll">
          {openTabs.length === 0 ? (
            <div className="bg-zinc-950 rounded-3xl border border-zinc-800 p-8 text-center space-y-3 mt-4">
              <Globe className="w-8 h-8 text-zinc-600 mx-auto" />
              <div className="text-sm font-bold text-white">暂无打开的标签页</div>
              <p className="text-xs text-zinc-500">
                点击下方新建标签页搜索或使用小工具，也可以从历史足迹重新打开
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTabId(null);
                  setViewMode('reader');
                }}
                className="px-4 py-2 rounded-full bg-white text-black text-xs font-extrabold whitespace-nowrap"
              >
                新建标签页
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {openTabs.map((tab) => {
                const isActive = tab.id === activeTabId;
                return (
                  <div
                    key={tab.id}
                    onClick={() => {
                      setActiveTabId(tab.id);
                      setViewMode('reader');
                    }}
                    className={`group rounded-2xl bg-zinc-950 overflow-hidden cursor-pointer flex flex-col justify-between transition-all active:scale-[0.98] ${
                      isActive
                        ? 'ring-2 ring-white border border-white'
                        : 'border border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    <div className="px-2.5 py-2 bg-zinc-900 border-b border-zinc-800 flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {renderCategoryIcon(tab.category)}
                        <span className="text-[11px] font-semibold text-zinc-400 truncate font-mono">
                          {tab.domain}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={`关闭标签 ${tab.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          closeTab(tab.id);
                        }}
                        className="w-6 h-6 rounded-full hover:bg-zinc-800 text-zinc-400 flex items-center justify-center shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <h3 className="text-xs font-bold text-white leading-snug line-clamp-2">
                          {tab.title}
                        </h3>
                        <p className="text-[11px] text-zinc-400 leading-relaxed line-clamp-3">
                          {tab.summary}
                        </p>
                      </div>
                      <div className="pt-2 border-t border-zinc-900 text-[10px] text-zinc-500 tabular-nums truncate">
                        {formatClockOnly(tab.visitedAt)} · {tab.category}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="h-[56px] px-3 bg-black border-t border-zinc-800 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTabId(null);
              setViewMode('reader');
            }}
            className="min-h-[44px] px-3 rounded-xl hover:bg-zinc-900 text-xs font-bold text-zinc-300 flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>新建标签</span>
          </button>

          {openTabs.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setOpenTabIds([]);
                setActiveTabId(null);
              }}
              className="min-h-[44px] px-3 rounded-xl hover:bg-rose-950/50 text-xs font-bold text-rose-400 whitespace-nowrap shrink-0"
            >
              全部关闭
            </button>
          )}

          <button
            type="button"
            onClick={() => setViewMode('reader')}
            className="min-h-[44px] px-4 rounded-full bg-white text-black text-xs font-extrabold whitespace-nowrap shrink-0"
          >
            完成
          </button>
        </div>
      </div>
    );
  }

  /* -------------------- Timestamped History Drawer View -------------------- */
  if (viewMode === 'history') {
    return (
      <div className="flex-1 flex flex-col bg-black text-zinc-100 overflow-hidden">
        <div className="bg-black border-b border-zinc-800 shrink-0">
          <PhoneStatusBar timeText={timeText} tone="light" />
          <div className="h-[50px] px-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setViewMode('tabs')}
              className="min-w-[44px] min-h-[44px] px-2 flex items-center gap-0.5 text-sm font-bold text-zinc-300 hover:text-white rounded-xl whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
              <span>标签页</span>
            </button>
            <h1 className="text-[15px] font-extrabold text-white whitespace-nowrap">
              历史足迹 ({history.length})
            </h1>
            <button
              type="button"
              onClick={() => setViewMode('reader')}
              className="min-w-[44px] min-h-[44px] px-2.5 text-xs font-bold text-zinc-300 hover:text-white whitespace-nowrap shrink-0"
            >
              返回浏览
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-4 phone-scroll pb-6">
          {groupedHistory.map(([dayLabel, items]) => (
            <section key={dayLabel} className="space-y-1.5">
              <div className="px-1 text-xs font-bold text-zinc-500">
                {dayLabel} · {items.length} 条记录
              </div>
              <div className="bg-zinc-950 border border-zinc-800 rounded-2xl divide-y divide-zinc-900 overflow-hidden">
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openItemAsTab(item.id)}
                    className="w-full p-3.5 flex items-center gap-3 text-left hover:bg-zinc-900/70 transition-colors"
                  >
                    <div className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
                      {renderCategoryIcon(item.category)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-bold text-white truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-zinc-500 mt-0.5 tabular-nums truncate">
                        {formatClockOnly(item.visitedAt)} · {item.domain} · {item.category}
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-zinc-600 shrink-0" />
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    );
  }

  /* -------------------- Active Tab Webpage Reader / Diversified Start Page -------------------- */
  const isBookmarked = activeTab ? bookmarkIds.includes(activeTab.id) : false;

  return (
    <div className="flex-1 flex flex-col bg-black text-zinc-100 overflow-hidden">
      {/* Compact Pure Black Browser Chrome */}
      <div className="bg-black border-b border-zinc-800 shrink-0">
        <PhoneStatusBar timeText={timeText} tone="light" />
        <div className="h-[50px] px-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="min-w-[44px] min-h-[44px] px-2 flex items-center gap-0.5 text-sm font-bold text-zinc-300 hover:text-white rounded-xl whitespace-nowrap shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
            <span>桌面</span>
          </button>

          <div className="min-w-0 flex items-center justify-center gap-1.5 text-xs text-zinc-400 font-mono truncate">
            {activeTab ? (
              <>
                <Lock className="w-3 h-3 text-zinc-500 shrink-0" />
                <span className="truncate">{activeTab.domain}</span>
              </>
            ) : (
              <span className="font-sans font-extrabold text-white">Safari · 探索空间</span>
            )}
          </div>

          <div className="flex items-center shrink-0">
            {activeTab && (
              <button
                type="button"
                aria-label="收藏网页"
                onClick={() => toggleBookmark(activeTab.id)}
                className="w-9 h-9 flex items-center justify-center text-zinc-300 hover:bg-zinc-900 rounded-xl"
              >
                {isBookmarked ? (
                  <BookmarkCheck className="w-4 h-4 text-amber-400" />
                ) : (
                  <Bookmark className="w-4 h-4" />
                )}
              </button>
            )}
            <button
              type="button"
              aria-label="打开历史足迹"
              onClick={() => setViewMode('history')}
              className="w-9 h-9 flex items-center justify-center text-zinc-300 hover:bg-zinc-900 rounded-xl shrink-0"
            >
              <History className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Reader / Start Page Viewport */}
      <div className="flex-1 overflow-y-auto px-3 py-3 phone-scroll">
        {errorMsg && (
          <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-rose-950/60 border border-rose-800 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}

        {activeTab ? (
          <div className="space-y-4 pb-4">
            <article className="bg-zinc-950 border border-zinc-800 rounded-3xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                {renderCategoryIcon(activeTab.category)}
                <span className="font-semibold">{activeTab.category}</span>
                <span aria-hidden="true">·</span>
                <span>{formatClockOnly(activeTab.visitedAt)}</span>
                <span aria-hidden="true">·</span>
                <span>停留 {activeTab.durationLabel}</span>
              </div>

              <h2 className="text-lg font-extrabold text-white leading-snug text-balance">
                {activeTab.title}
              </h2>

              <div className="bg-zinc-900/90 border border-zinc-800 rounded-2xl p-3.5 text-xs text-zinc-300 leading-relaxed">
                {activeTab.summary}
              </div>

              <p className="text-[14px] text-zinc-200 leading-relaxed whitespace-pre-wrap">
                {activeTab.content}
              </p>
            </article>

            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-zinc-300">顺手再看一页</span>
                <button
                  type="button"
                  onClick={() => setViewMode('tabs')}
                  className="text-zinc-400 hover:text-white font-bold whitespace-nowrap"
                >
                  管理全部标签 ({openTabs.length})
                </button>
              </div>
              <div className="divide-y divide-zinc-900">
                {history
                  .filter((item) => item.id !== activeTab.id)
                  .slice(0, 3)
                  .map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openItemAsTab(item.id)}
                      className="w-full py-2.5 flex items-center justify-between gap-2 text-left hover:opacity-80"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-zinc-200 truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-0.5 truncate">
                          {item.domain} · {formatClockOnly(item.visitedAt)}
                        </div>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
                    </button>
                  ))}
              </div>
            </div>
          </div>
        ) : (
          /* Diversified Start Page: Explore | Bookmarks | Mini-Tools */
          <div className="space-y-3.5 pb-4">
            <div className="grid grid-cols-3 gap-1.5 bg-zinc-950 p-1 rounded-2xl border border-zinc-800">
              <button
                type="button"
                onClick={() => setHomeTab('explore')}
                className={`h-8 rounded-xl text-xs font-bold transition-colors ${
                  homeTab === 'explore' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                探索发现
              </button>
              <button
                type="button"
                onClick={() => setHomeTab('bookmarks')}
                className={`h-8 rounded-xl text-xs font-bold transition-colors ${
                  homeTab === 'bookmarks' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                书签 ({bookmarkedItems.length})
              </button>
              <button
                type="button"
                onClick={() => setHomeTab('tools')}
                className={`h-8 rounded-xl text-xs font-bold transition-colors ${
                  homeTab === 'tools' ? 'bg-white text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                实用工具
              </button>
            </div>

            {homeTab === 'explore' && (
              <>
                <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-4 space-y-3">
                  <div className="flex items-center gap-2 text-white">
                    <Compass className="w-5 h-5 text-zinc-300" />
                    <h2 className="text-base font-extrabold">今日热搜与灵感专栏</h2>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {EXPLORE_CHANNELS.map((ch) => (
                      <button
                        key={ch.title}
                        type="button"
                        disabled={loadingSearch}
                        onClick={() => visitQuery(ch.query)}
                        className="p-3 rounded-2xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-left space-y-1 transition-colors"
                      >
                        <span className="inline-block px-1.5 py-0.5 rounded bg-zinc-950 border border-zinc-800 text-[9.5px] font-bold text-zinc-400">
                          {ch.tag}
                        </span>
                        <div className="text-xs font-bold text-white leading-snug line-clamp-2">
                          {ch.title}
                        </div>
                        <div className="text-[10.5px] text-zinc-500 line-clamp-1">{ch.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 space-y-2">
                  <div className="text-xs font-bold text-zinc-400">最近常看</div>
                  <div className="divide-y divide-zinc-900">
                    {history.slice(0, 4).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openItemAsTab(item.id)}
                        className="w-full py-2.5 flex items-center justify-between gap-2 text-left"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-zinc-200 truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-zinc-500 truncate">
                            {item.domain} · {formatClockOnly(item.visitedAt)}
                          </div>
                        </div>
                        <ArrowUpRight className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {homeTab === 'bookmarks' && (
              <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-white">
                  <BookmarkCheck className="w-5 h-5 text-amber-400" />
                  <h2 className="text-base font-extrabold">我的网页书签</h2>
                </div>
                {bookmarkedItems.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-6 text-center">
                    暂无收藏的网页，打开任意文章点击右上角书签即可加入收藏。
                  </p>
                ) : (
                  <div className="divide-y divide-zinc-900">
                    {bookmarkedItems.map((item) => (
                      <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openItemAsTab(item.id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="text-xs font-bold text-white truncate">{item.title}</div>
                          <div className="text-[10.5px] text-zinc-500 truncate">
                            {item.domain} · {item.category}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleBookmark(item.id)}
                          className="p-1.5 text-zinc-500 hover:text-rose-400 shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {homeTab === 'tools' && (
              <div className="space-y-3">
                {/* Mini Tool 1: Decision Picker */}
                <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-4 space-y-3">
                  <div className="flex items-center gap-2 text-white">
                    <Dices className="w-4 h-4 text-rose-400" />
                    <h3 className="text-sm font-extrabold">帮我做决定抽签器</h3>
                  </div>
                  <textarea
                    rows={2}
                    value={customOptionsInput}
                    onChange={(e) => setCustomOptionsInput(e.target.value)}
                    placeholder="用顿号或逗号隔开可选项…"
                    className="w-full rounded-2xl bg-zinc-900 border border-zinc-800 p-2.5 text-xs text-zinc-200 focus:outline-none"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1 rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs font-extrabold text-amber-300 truncate">
                      {chosenResult ? `选中：${chosenResult}` : '点击右侧按钮帮你选'}
                    </div>
                    <button
                      type="button"
                      onClick={handleSpinDecision}
                      className="h-9 px-4 rounded-xl bg-white text-black text-xs font-extrabold shrink-0"
                    >
                      {spinningChoice ? '抽签中…' : '抽一个'}
                    </button>
                  </div>
                </div>

                {/* Mini Tool 2: Countdown Calculator */}
                <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-white">
                    <CalendarHeart className="w-4 h-4 text-emerald-400" />
                    <h3 className="text-sm font-extrabold">纪念日 / 倒数日计算</h3>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={countdownLabel}
                      onChange={(e) => setCountdownLabel(e.target.value)}
                      className="h-9 px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white focus:outline-none"
                    />
                    <input
                      type="date"
                      value={targetDateStr}
                      onChange={(e) => setTargetDateStr(e.target.value)}
                      className="h-9 px-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white tabular-nums focus:outline-none"
                    />
                  </div>
                  <div className="rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-zinc-300 flex items-center justify-between">
                    <span className="truncate">{countdownLabel || '目标日期'}</span>
                    <span className="font-extrabold text-white tabular-nums shrink-0">
                      {countdownDays === 0
                        ? '就是今天！'
                        : countdownDays > 0
                        ? `还有 ${countdownDays} 天`
                        : `已过去 ${Math.abs(countdownDays)} 天`}
                    </span>
                  </div>
                </div>

                {/* Mini Tool 3: Focus Timer */}
                <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-white">
                      <Timer className="w-4 h-4 text-sky-400" />
                      <h3 className="text-sm font-extrabold">专注倒计时</h3>
                    </div>
                    <div className="text-2xl font-extrabold text-white tabular-nums mt-1">
                      {String(Math.floor(focusSecLeft / 60)).padStart(2, '0')}:
                      {String(focusSecLeft % 60).padStart(2, '0')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFocusRunning((v) => !v)}
                      className="w-10 h-10 rounded-2xl bg-white text-black flex items-center justify-center"
                    >
                      {focusRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFocusRunning(false);
                        setFocusSecLeft(25 * 60);
                      }}
                      className="w-10 h-10 rounded-2xl bg-zinc-900 border border-zinc-800 text-zinc-300 flex items-center justify-center"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Pure Black Safari Toolbar */}
      <div className="bg-black border-t border-zinc-800 px-2.5 py-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="切换上一个标签"
            onClick={stepToPrevTab}
            className="w-10 h-10 rounded-xl hover:bg-zinc-900 text-zinc-300 flex items-center justify-center shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <form onSubmit={handleSearchSubmit} className="flex-1 min-w-0">
            <div className="h-10 flex items-center gap-2 bg-zinc-950 rounded-full px-3 border border-zinc-800 focus-within:border-zinc-600">
              <Search className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={activeTab ? `搜索或打开新网页…` : '输入任何问题或话题…'}
                className="flex-1 min-w-0 bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
              />
              {loadingSearch ? (
                <Loader2 className="w-3.5 h-3.5 text-zinc-400 animate-spin shrink-0" />
              ) : (
                searchInput.trim() && (
                  <button
                    type="submit"
                    className="text-[11px] font-extrabold text-white whitespace-nowrap shrink-0"
                  >
                    前往
                  </button>
                )
              )}
            </div>
          </form>

          <button
            type="button"
            aria-label="新建标签页"
            onClick={() => setActiveTabId(null)}
            className="w-10 h-10 rounded-xl hover:bg-zinc-900 text-zinc-300 flex items-center justify-center shrink-0"
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            aria-label={`打开标签切换视图，当前 ${openTabs.length} 个标签`}
            onClick={() => setViewMode('tabs')}
            className="w-10 h-10 rounded-xl hover:bg-zinc-900 text-zinc-200 flex items-center justify-center shrink-0"
          >
            <span className="w-[22px] h-[22px] rounded-[6px] border-[1.75px] border-zinc-400 text-[11px] font-extrabold tabular-nums flex items-center justify-center leading-none">
              {openTabs.length}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
