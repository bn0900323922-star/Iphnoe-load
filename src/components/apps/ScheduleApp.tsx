import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  Clock,
  MapPin,
  Plus,
  Pencil,
  Trash2,
  Sparkles,
  Moon,
  BookOpen,
  Utensils,
  Coffee,
  Briefcase,
  Star,
  Loader2,
  Check,
  Lock,
  List,
  CalendarDays,
  UserCheck,
} from 'lucide-react';
import {
  CharacterCard,
  EngineConfig,
  FixedRoutineItem,
  MemoryItem,
  ScheduleItem,
  UserPersona,
  UserScheduleItem,
  WeatherSnapshot,
  WorldbookEntry,
} from '../../types';
import { toCustomApiPayload } from '../../utils/apiClient';
import { PhoneStatusBar } from '../PhoneStatusBar';

interface ScheduleAppProps {
  timeText: string;
  activeCharacter: CharacterCard;
  userPersona: UserPersona;
  worldbook: WorldbookEntry[];
  memories: MemoryItem[];
  engine: EngineConfig;
  weatherSnapshot?: WeatherSnapshot;
  schedules: ScheduleItem[];
  fixedRoutines: FixedRoutineItem[];
  userSchedules?: UserScheduleItem[];
  onBack: () => void;
  onSaveSchedules: (next: ScheduleItem[]) => void;
  onSaveFixedRoutines: (next: FixedRoutineItem[]) => void;
  onSaveUserSchedules?: (next: UserScheduleItem[]) => void;
}

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function parseMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '00:00').split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

function addMinutesToHHMM(hhmm: string, delta: number): string {
  const total = Math.max(0, Math.min(23 * 60 + 59, parseMinutes(hhmm) + delta));
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function isCharacterOnlineBySchedule(
  fixedRoutines: FixedRoutineItem[],
  characterId: string,
  now: Date = new Date()
): { online: boolean; activeActivity?: string } {
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const charRoutines = fixedRoutines.filter((r) => r.characterId === characterId);

  for (const r of charRoutines) {
    if (r.kind !== 'sleep') continue;
    const startMin = parseMinutes(r.startTime);
    const endMin = parseMinutes(r.endTime);
    const inSleep =
      startMin <= endMin
        ? nowMin >= startMin && nowMin < endMin
        : nowMin >= startMin || nowMin < endMin;
    if (inSleep) {
      return { online: false, activeActivity: r.title };
    }
  }
  return { online: true };
}

const WEEK_CHARS = ['日', '一', '二', '三', '四', '五', '六'];

export const ScheduleApp: React.FC<ScheduleAppProps> = ({
  timeText,
  activeCharacter,
  userPersona,
  worldbook,
  memories,
  engine,
  weatherSnapshot,
  schedules,
  fixedRoutines,
  userSchedules = [],
  onBack,
  onSaveSchedules,
  onSaveFixedRoutines,
  onSaveUserSchedules,
}) => {
  const [clockNow, setClockNow] = useState(() => new Date());
  useEffect(() => {
    const tid = window.setInterval(() => setClockNow(new Date()), 15_000);
    return () => window.clearInterval(tid);
  }, []);

  const todayKey = useMemo(() => toDateKey(clockNow), [clockNow]);
  const nowMinutes = clockNow.getHours() * 60 + clockNow.getMinutes();

  const [selectedDateKey, setSelectedDateKey] = useState(() => toDateKey(new Date()));
  const [viewMode, setViewMode] = useState<'list' | 'month' | 'day' | 'routine'>('list');
  const [calYear, setCalYear] = useState(() => new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(() => new Date().getMonth()); // 0-indexed
  const [generating, setGenerating] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const todayRowRef = useRef<HTMLButtonElement | null>(null);

  // Add / Edit Load Schedule Modal
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [schTitle, setSchTitle] = useState('');
  const [schStartTime, setSchStartTime] = useState('10:00');
  const [schDuration, setSchDuration] = useState('60');
  const [schLocation, setSchLocation] = useState('');
  const [schMonologue, setSchMonologue] = useState('');
  const [schImportance, setSchImportance] = useState<'normal' | 'important'>('normal');

  // Add My Schedule Modal (strict: title, location, startTime, endTime required)
  const [showUserModal, setShowUserModal] = useState(false);
  const [myTitle, setMyTitle] = useState('');
  const [myLocation, setMyLocation] = useState('');
  const [myStartTime, setMyStartTime] = useState('14:00');
  const [myEndTime, setMyEndTime] = useState('15:30');
  const [myFormError, setMyFormError] = useState('');

  // Add / Edit Fixed Routine Modal
  const [showRoutineModal, setShowRoutineModal] = useState(false);
  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null);
  const [rtTitle, setRtTitle] = useState('');
  const [rtStartTime, setRtStartTime] = useState('23:30');
  const [rtEndTime, setRtEndTime] = useState('07:30');
  const [rtKind, setRtKind] = useState<'sleep' | 'activity'>('sleep');

  const selectedDateObj = useMemo(() => parseDateKey(selectedDateKey), [selectedDateKey]);
  const isPastDate = selectedDateKey < todayKey;
  const isTodayDate = selectedDateKey === todayKey;

  const charDisplayName = activeCharacter.remark || activeCharacter.nickname || activeCharacter.name;
  const onlineState = isCharacterOnlineBySchedule(fixedRoutines, activeCharacter.id, clockNow);

  const flashToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 2600);
  };

  // Vertical scrolling list of dates (-7 past days .. today .. +30 future days)
  const verticalDateRows = useMemo(() => {
    const base = parseDateKey(todayKey);
    const list: Array<{
      key: string;
      month: number;
      day: number;
      weekLabel: string;
      isToday: boolean;
      isPast: boolean;
      isFuture: boolean;
      diffDays: number;
    }> = [];
    for (let offset = -7; offset <= 30; offset++) {
      const d = new Date(base);
      d.setDate(d.getDate() + offset);
      const key = toDateKey(d);
      list.push({
        key,
        month: d.getMonth() + 1,
        day: d.getDate(),
        weekLabel: `周${WEEK_CHARS[d.getDay()]}`,
        isToday: key === todayKey,
        isPast: key < todayKey,
        isFuture: key > todayKey,
        diffDays: offset,
      });
    }
    return list;
  }, [todayKey]);

  // Month grid cells synced to (calYear, calMonth)
  const monthCells = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1);
    const startWeekday = firstDay.getDay(); // 0=Sun
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: Array<{ key: string; day: number } | null> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(calYear, calMonth, day);
      cells.push({ key: toDateKey(d), day });
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  }, [calYear, calMonth]);

  const loadSchedulesByDate = useMemo(() => {
    const map = new Map<string, ScheduleItem[]>();
    for (const s of schedules) {
      if (s.characterId !== activeCharacter.id) continue;
      const arr = map.get(s.dateStr) || [];
      arr.push(s);
      map.set(s.dateStr, arr);
    }
    map.forEach((arr) => arr.sort((a, b) => parseMinutes(a.startTime) - parseMinutes(b.startTime)));
    return map;
  }, [schedules, activeCharacter.id]);

  const userSchedulesByDate = useMemo(() => {
    const map = new Map<string, UserScheduleItem[]>();
    for (const u of userSchedules) {
      const arr = map.get(u.dateStr) || [];
      arr.push(u);
      map.set(u.dateStr, arr);
    }
    map.forEach((arr) => arr.sort((a, b) => parseMinutes(a.startTime) - parseMinutes(b.startTime)));
    return map;
  }, [userSchedules]);

  const dayLoadSchedules = loadSchedulesByDate.get(selectedDateKey) || [];
  const dayUserSchedules = userSchedulesByDate.get(selectedDateKey) || [];

  const charRoutines = useMemo(
    () =>
      fixedRoutines
        .filter((r) => r.characterId === activeCharacter.id)
        .sort((a, b) => parseMinutes(a.startTime) - parseMinutes(b.startTime)),
    [fixedRoutines, activeCharacter.id]
  );

  // Scroll today row into view when entering vertical list
  useEffect(() => {
    if (viewMode === 'list' && todayRowRef.current) {
      todayRowRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [viewMode]);

  const openMonthViewSyncedToday = () => {
    const d = parseDateKey(todayKey);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
    setViewMode('month');
  };

  const shiftCalMonth = (delta: number) => {
    const d = new Date(calYear, calMonth + delta, 1);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
  };

  const selectDateAndOpenDay = (dateKey: string) => {
    setSelectedDateKey(dateKey);
    setViewMode('day');
  };

  const handleGenerateAiSchedule = async () => {
    if (generating || isPastDate) return;
    setGenerating(true);
    try {
      const routineHints = charRoutines
        .map((r) => `${r.startTime}-${r.endTime} ${r.title} (${r.kind === 'sleep' ? '睡眠离线' : '固定活动'})`)
        .join('；');
      const memoryHints = memories
        .filter((m) => m.enabled && m.characterId === activeCharacter.id)
        .slice(0, 4)
        .map((m) => m.content)
        .join('；');
      const wbHints = worldbook
        .filter((w) => w.enabled && w.characterId === activeCharacter.id)
        .slice(0, 2)
        .map((w) => w.title)
        .join('、');

      const res = await fetch('/api/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          characterName: activeCharacter.name,
          characterPersona: `${activeCharacter.relationship}。${activeCharacter.persona.slice(0, 240)}`,
          userName: userPersona.name,
          dateStr: selectedDateKey,
          fixedRoutines: charRoutines,
          routinesText: routineHints || '00:00-07:30 休息',
          recentContext: `${memoryHints} ${wbHints}`.trim(),
          weatherText: weatherSnapshot
            ? `${weatherSnapshot.conditionText} ${weatherSnapshot.tempC}°C`
            : '微凉晴天',
          customConfig: toCustomApiPayload(engine),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '生成失败');
      const items = Array.isArray(data.items) ? data.items : [];
      if (items.length === 0) throw new Error('未能生成日程条目');

      const created: ScheduleItem[] = items.map(
        (
          it: {
            startTime?: string;
            durationMin?: number;
            title?: string;
            location?: string;
            monologue?: string;
            importance?: 'normal' | 'important';
            iconKind?: 'sleep' | 'work' | 'meal' | 'leisure' | 'study';
          },
          idx: number
        ) => ({
          id: `sch_ai_${Date.now()}_${idx}`,
          characterId: activeCharacter.id,
          dateStr: selectedDateKey,
          startTime: String(it.startTime || '09:00').slice(0, 5),
          durationMin: Math.max(15, Number(it.durationMin) || 60),
          title: String(it.title || '日常安排'),
          location: it.location ? String(it.location) : undefined,
          monologue: it.monologue ? String(it.monologue) : undefined,
          importance: it.importance === 'important' ? 'important' : 'normal',
          iconKind: it.iconKind || 'work',
          source: 'ai',
        })
      );

      const others = schedules.filter(
        (s) => !(s.characterId === activeCharacter.id && s.dateStr === selectedDateKey)
      );
      onSaveSchedules([...others, ...created]);
      flashToast(`已为 ${charDisplayName} 生成日程`);
    } catch (err) {
      flashToast(err instanceof Error ? err.message : '生成失败，请重试');
    } finally {
      setGenerating(false);
    }
  };

  const openAddLoadSchedule = () => {
    if (isPastDate) return;
    setEditingScheduleId(null);
    setSchTitle('');
    setSchStartTime('10:00');
    setSchDuration('60');
    setSchLocation('');
    setSchMonologue('');
    setSchImportance('normal');
    setShowScheduleModal(true);
  };

  const openEditLoadSchedule = (item: ScheduleItem) => {
    if (isPastDate) return;
    setEditingScheduleId(item.id);
    setSchTitle(item.title);
    setSchStartTime(item.startTime);
    setSchDuration(String(item.durationMin));
    setSchLocation(item.location || '');
    setSchMonologue(item.monologue || '');
    setSchImportance(item.importance || 'normal');
    setShowScheduleModal(true);
  };

  const handleSaveLoadScheduleModal = () => {
    if (!schTitle.trim()) return;
    const durationNum = Math.max(10, Math.min(720, parseInt(schDuration, 10) || 60));
    if (editingScheduleId) {
      onSaveSchedules(
        schedules.map((s) =>
          s.id === editingScheduleId
            ? {
                ...s,
                title: schTitle.trim(),
                startTime: schStartTime || '10:00',
                durationMin: durationNum,
                location: schLocation.trim() || undefined,
                monologue: schMonologue.trim() || undefined,
                importance: schImportance,
              }
            : s
        )
      );
    } else {
      const fresh: ScheduleItem = {
        id: `sch_${Date.now()}`,
        characterId: activeCharacter.id,
        dateStr: selectedDateKey,
        startTime: schStartTime || '10:00',
        durationMin: durationNum,
        title: schTitle.trim(),
        location: schLocation.trim() || undefined,
        monologue: schMonologue.trim() || undefined,
        importance: schImportance,
        iconKind: 'leisure',
        source: 'manual',
      };
      onSaveSchedules([...schedules, fresh]);
    }
    setShowScheduleModal(false);
    flashToast('日程已保存');
  };

  const openAddMySchedule = () => {
    if (isPastDate) {
      flashToast('过去的时间只能看，不能添加行程');
      return;
    }
    const defaultStart = isTodayDate
      ? `${String(Math.min(22, clockNow.getHours() + 1)).padStart(2, '0')}:00`
      : '10:00';
    setMyTitle('');
    setMyLocation('');
    setMyStartTime(defaultStart);
    setMyEndTime(addMinutesToHHMM(defaultStart, 60));
    setMyFormError('');
    setShowUserModal(true);
  };

  const handleSaveMySchedule = () => {
    if (isPastDate) {
      setMyFormError('过去的日期无法添加行程');
      return;
    }
    if (!myTitle.trim()) {
      setMyFormError('请填写要做什么');
      return;
    }
    if (!myLocation.trim()) {
      setMyFormError('请填写地点');
      return;
    }
    if (!myStartTime || !myEndTime) {
      setMyFormError('请填写开始时间和结束时间');
      return;
    }
    const startMin = parseMinutes(myStartTime);
    const endMin = parseMinutes(myEndTime);
    if (endMin <= startMin) {
      setMyFormError('结束时间必须晚于开始时间');
      return;
    }
    if (isTodayDate && endMin <= nowMinutes) {
      setMyFormError('过去的时间只能查看，请选择现在或之后的时段');
      return;
    }

    const fresh: UserScheduleItem = {
      id: `usch_${Date.now()}`,
      dateStr: selectedDateKey,
      startTime: myStartTime,
      endTime: myEndTime,
      location: myLocation.trim(),
      title: myTitle.trim(),
      createdAt: Date.now(),
    };
    onSaveUserSchedules?.([...userSchedules, fresh]);
    setShowUserModal(false);
    flashToast('已添加到我的行程');
  };

  const openAddRoutine = () => {
    setEditingRoutineId(null);
    setRtTitle('');
    setRtStartTime('23:00');
    setRtEndTime('07:00');
    setRtKind('sleep');
    setShowRoutineModal(true);
  };

  const openEditRoutine = (r: FixedRoutineItem) => {
    setEditingRoutineId(r.id);
    setRtTitle(r.title);
    setRtStartTime(r.startTime);
    setRtEndTime(r.endTime);
    setRtKind(r.kind);
    setShowRoutineModal(true);
  };

  const handleSaveRoutineModal = () => {
    if (!rtTitle.trim()) return;
    if (editingRoutineId) {
      onSaveFixedRoutines(
        fixedRoutines.map((r) =>
          r.id === editingRoutineId
            ? {
                ...r,
                title: rtTitle.trim(),
                startTime: rtStartTime || '00:00',
                endTime: rtEndTime || '07:00',
                kind: rtKind,
              }
            : r
        )
      );
    } else {
      const fresh: FixedRoutineItem = {
        id: `rt_${Date.now()}`,
        characterId: activeCharacter.id,
        title: rtTitle.trim(),
        startTime: rtStartTime || '00:00',
        endTime: rtEndTime || '07:00',
        kind: rtKind,
      };
      onSaveFixedRoutines([...fixedRoutines, fresh]);
    }
    setShowRoutineModal(false);
    flashToast('固定作息已更新');
  };

  const renderIconGlyph = (item: ScheduleItem) => {
    if (item.iconKind === 'sleep' || item.title.includes('睡') || item.title.includes('休息')) {
      return <Moon className="w-3.5 h-3.5 text-zinc-400" />;
    }
    if (item.iconKind === 'meal' || item.title.includes('餐') || item.title.includes('吃') || item.title.includes('茶')) {
      return <Utensils className="w-3.5 h-3.5 text-zinc-400" />;
    }
    if (item.iconKind === 'study' || item.title.includes('书') || item.title.includes('笔记')) {
      return <BookOpen className="w-3.5 h-3.5 text-zinc-400" />;
    }
    if (item.iconKind === 'leisure' || item.title.includes('散步') || item.title.includes('猫')) {
      return <Coffee className="w-3.5 h-3.5 text-zinc-400" />;
    }
    return <Briefcase className="w-3.5 h-3.5 text-zinc-400" />;
  };

  return (
    <div className="flex-1 flex flex-col bg-black text-zinc-100 overflow-hidden relative">
      {/* Pure Black iOS Calendar Header */}
      <div className="bg-black border-b border-zinc-800/80 shrink-0">
        <PhoneStatusBar timeText={timeText} tone="light" />
        <div className="h-[50px] px-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={viewMode === 'day' ? () => setViewMode('list') : onBack}
              aria-label="返回"
              className="h-9 px-2 flex items-center gap-0.5 text-zinc-200 hover:bg-zinc-900 rounded-full transition-colors shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
              <span className="text-xs font-bold">
                {viewMode === 'day' ? '日期列表' : '桌面'}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 min-w-0">
            <h1 className="text-[16px] font-bold tracking-tight text-white truncate">
              日历日程
            </h1>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-[10px] font-semibold text-zinc-400 shrink-0">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  onlineState.online ? 'bg-emerald-400' : 'bg-zinc-600'
                }`}
              />
              {onlineState.online ? '在线' : '离线'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => selectDateAndOpenDay(todayKey)}
            className="h-8 px-3 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-bold text-rose-400 shrink-0"
          >
            今天
          </button>
        </div>

        {/* Mode Switch Bar (日期列 | 月历 | 当日详情 | 固定作息) */}
        <div className="px-3 pb-2.5 grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`h-8 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition-colors ${
              viewMode === 'list'
                ? 'bg-white text-black border-white'
                : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>日期列</span>
          </button>
          <button
            type="button"
            onClick={openMonthViewSyncedToday}
            className={`h-8 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition-colors ${
              viewMode === 'month'
                ? 'bg-white text-black border-white'
                : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>月历</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('day')}
            className={`h-8 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition-colors ${
              viewMode === 'day'
                ? 'bg-white text-black border-white'
                : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>当日</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('routine')}
            className={`h-8 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition-colors ${
              viewMode === 'routine'
                ? 'bg-white text-black border-white'
                : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>作息</span>
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="mx-4 mt-2.5 px-3.5 py-2 rounded-2xl bg-zinc-900 border border-zinc-700 text-xs font-semibold text-zinc-100 flex items-center gap-1.5 shrink-0 animate-bubble-pop">
          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* ==================== 1. VERTICAL SCROLLING DATE LIST (iPhone 日历列表) ==================== */}
      {viewMode === 'list' && (
        <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2 phone-scroll pb-8">
          <div className="px-1 pb-1 flex items-center justify-between text-[11px] text-zinc-500 font-semibold">
            <span>同步当前与未来日期 · 点击任一天查看双方行程</span>
            <span className="tabular-nums text-zinc-400">{todayKey}</span>
          </div>

          {verticalDateRows.map((row) => {
            const loadCount = (loadSchedulesByDate.get(row.key) || []).length;
            const myCount = (userSchedulesByDate.get(row.key) || []).length;
            const loadItems = loadSchedulesByDate.get(row.key) || [];
            const myItems = userSchedulesByDate.get(row.key) || [];
            const isSelected = row.key === selectedDateKey;

            return (
              <button
                key={row.key}
                ref={row.isToday ? todayRowRef : undefined}
                type="button"
                onClick={() => selectDateAndOpenDay(row.key)}
                className={`w-full rounded-2xl p-3.5 text-left border transition-all active:scale-[0.99] ${
                  row.isToday
                    ? 'bg-zinc-900 border-rose-500/60 ring-1 ring-rose-500/30'
                    : isSelected
                    ? 'bg-zinc-900/90 border-zinc-600'
                    : row.isPast
                    ? 'bg-zinc-950/70 border-zinc-900 opacity-70 hover:opacity-95'
                    : 'bg-zinc-950 border-zinc-800/90 hover:border-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <span
                      className={`text-[17px] font-extrabold tabular-nums tracking-tight ${
                        row.isToday ? 'text-rose-400' : row.isPast ? 'text-zinc-500' : 'text-white'
                      }`}
                    >
                      {row.month}月{row.day}日
                    </span>
                    <span className="text-xs font-semibold text-zinc-400">{row.weekLabel}</span>
                    {row.isToday && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                        今天
                      </span>
                    )}
                    {row.diffDays === 1 && (
                      <span className="px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 text-[10px] font-bold">
                        明天
                      </span>
                    )}
                    {row.isPast && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-zinc-500 font-semibold">
                        <Lock className="w-2.5 h-2.5" />
                        过去 · 仅查看
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 text-[10.5px] font-semibold tabular-nums shrink-0">
                    {loadCount > 0 && (
                      <span className="px-2 py-0.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300">
                        {charDisplayName} {loadCount}
                      </span>
                    )}
                    {myCount > 0 && (
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-950/60 border border-emerald-800/60 text-emerald-300">
                        我 {myCount}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-zinc-600" />
                  </div>
                </div>

                {(loadItems.length > 0 || myItems.length > 0) && (
                  <div className="mt-2 pt-2 border-t border-zinc-800/70 space-y-1">
                    {loadItems.slice(0, 2).map((item) => {
                      const arrived =
                        row.isPast || (row.isToday && nowMinutes >= parseMinutes(item.startTime));
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 text-[11.5px] text-zinc-300"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-zinc-500 tabular-nums shrink-0">
                              {item.startTime}
                            </span>
                            <span className="truncate font-medium">
                              {charDisplayName} · {item.title}
                            </span>
                          </div>
                          {arrived && (
                            <span
                              title="已到时间"
                              className="w-4 h-4 rounded-full bg-emerald-500/20 border border-emerald-500/50 text-emerald-400 flex items-center justify-center shrink-0"
                            >
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                      );
                    })}
                    {myItems.slice(0, 2).map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center gap-1.5 text-[11.5px] text-emerald-300/90"
                      >
                        <span className="text-emerald-500/80 tabular-nums shrink-0">
                          {u.startTime}-{u.endTime}
                        </span>
                        <span className="truncate font-medium">我的行程 · {u.title}</span>
                      </div>
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* ==================== 2. MONTH CALENDAR VIEW (同步当前日期的月历) ==================== */}
      {viewMode === 'month' && (
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 phone-scroll">
          <div className="rounded-3xl bg-zinc-950 border border-zinc-800 p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-zinc-500 tracking-widest">
                  SYNCED CALENDAR
                </div>
                <h2 className="text-xl font-extrabold text-white tracking-tight tabular-nums">
                  {calYear}年 {calMonth + 1}月
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={openMonthViewSyncedToday}
                  className="h-8 px-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-bold text-rose-400"
                >
                  本月
                </button>
                <button
                  type="button"
                  aria-label="上个月"
                  onClick={() => shiftCalMonth(-1)}
                  className="w-8 h-8 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 flex items-center justify-center"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="下个月"
                  onClick={() => shiftCalMonth(1)}
                  className="w-8 h-8 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 flex items-center justify-center"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEK_CHARS.map((w) => (
                <div key={w} className="text-[11px] font-bold text-zinc-500 py-1">
                  {w}
                </div>
              ))}
              {monthCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty_${idx}`} className="h-12" />;
                }
                const isToday = cell.key === todayKey;
                const isSelected = cell.key === selectedDateKey;
                const isPast = cell.key < todayKey;
                const hasLoad = (loadSchedulesByDate.get(cell.key) || []).length > 0;
                const hasUser = (userSchedulesByDate.get(cell.key) || []).length > 0;

                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => selectDateAndOpenDay(cell.key)}
                    className={`h-12 rounded-2xl flex flex-col items-center justify-center gap-1 transition-all ${
                      isToday
                        ? 'bg-rose-500 text-white font-extrabold shadow-md shadow-rose-500/20'
                        : isSelected
                        ? 'bg-white text-black font-extrabold'
                        : isPast
                        ? 'text-zinc-600 hover:bg-zinc-900'
                        : 'text-zinc-200 hover:bg-zinc-900'
                    }`}
                  >
                    <span className="text-[13px] font-bold tabular-nums leading-none">
                      {cell.day}
                    </span>
                    <div className="flex items-center gap-1 h-1.5">
                      {hasLoad && (
                        <span
                          className={`w-1 h-1 rounded-full ${
                            isToday ? 'bg-white' : isSelected ? 'bg-black' : 'bg-zinc-400'
                          }`}
                        />
                      )}
                      {hasUser && (
                        <span
                          className={`w-1 h-1 rounded-full ${
                            isToday ? 'bg-emerald-200' : 'bg-emerald-400'
                          }`}
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl bg-zinc-950 border border-zinc-800 px-4 py-3 text-xs text-zinc-400 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-zinc-400" />
                {charDisplayName} 行程
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                我的行程
              </span>
            </div>
            <span className="text-[11px] text-zinc-500">点击日期查看双方日程</span>
          </div>
        </div>
      )}

      {/* ==================== 3. SELECTED DAY DETAIL (今日 Load 的行程 + 我的行程) ==================== */}
      {viewMode === 'day' && (
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4 phone-scroll pb-8">
          {/* Date Summary Card */}
          <div className="rounded-3xl bg-zinc-950 border border-zinc-800 p-4 flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[22px] font-extrabold text-white tracking-tight tabular-nums">
                  {selectedDateObj.getFullYear()}.{selectedDateObj.getMonth() + 1}.
                  {String(selectedDateObj.getDate()).padStart(2, '0')}
                </span>
                <span className="text-xs font-bold text-zinc-400">
                  星期{WEEK_CHARS[selectedDateObj.getDay()]}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1.5">
                {isTodayDate && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10.5px] font-bold">
                    今日同步 · 当前时间 {timeText}
                  </span>
                )}
                {isPastDate && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-700 text-zinc-400 text-[10.5px] font-bold">
                    <Lock className="w-3 h-3" />
                    过去的时间 · 仅可查看，不可添加行程
                  </span>
                )}
                {!isPastDate && !isTodayDate && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10.5px] font-bold">
                    未来日期 · 可自由规划行程
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="前一天"
                onClick={() => {
                  const d = parseDateKey(selectedDateKey);
                  d.setDate(d.getDate() - 1);
                  setSelectedDateKey(toDateKey(d));
                }}
                className="w-8 h-8 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="后一天"
                onClick={() => {
                  const d = parseDateKey(selectedDateKey);
                  d.setDate(d.getDate() + 1);
                  setSelectedDateKey(toDateKey(d));
                }}
                className="w-8 h-8 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* SECTION A: 今日 Load 的行程 */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-white" />
                <h2 className="text-[14px] font-extrabold text-white">
                  {isTodayDate ? `今日 ${charDisplayName} 的行程` : `${charDisplayName} 的行程`}
                </h2>
              </div>

              {!isPastDate && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={generating}
                    onClick={handleGenerateAiSchedule}
                    className="h-7 px-2.5 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-bold text-zinc-200 flex items-center gap-1 disabled:opacity-50"
                  >
                    {generating ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    <span>{generating ? '生成中' : '生成'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={openAddLoadSchedule}
                    className="h-7 px-2.5 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] font-bold text-zinc-200 flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>新增</span>
                  </button>
                </div>
              )}
            </div>

            {dayLoadSchedules.length === 0 ? (
              <div className="rounded-2xl bg-zinc-950 border border-zinc-800/80 p-5 text-center space-y-1.5">
                <div className="text-xs font-semibold text-zinc-400">
                  {charDisplayName} 这一天暂无日程安排
                </div>
                {!isPastDate && (
                  <p className="text-[11px] text-zinc-500">
                    点击右上角「生成」可自动安排 {charDisplayName} 的这一天
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {dayLoadSchedules.map((item) => {
                  const arrived =
                    isPastDate || (isTodayDate && nowMinutes >= parseMinutes(item.startTime));
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-zinc-950 border border-zinc-800 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {item.importance === 'important' && (
                              <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                            )}
                            <h3 className="text-[13.5px] font-bold text-white leading-snug">
                              {item.title}
                            </h3>
                            {/* 绿色小小打勾：仅当该行程时间已到或已过时显示，未到时间不显示 */}
                            {arrived && (
                              <span
                                title="已到时间"
                                className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-500/20 border border-emerald-500/50 text-emerald-400 shrink-0"
                              >
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                              </span>
                            )}
                          </div>

                          {item.location && (
                            <div className="flex items-center gap-1 text-[11px] text-zinc-400 mt-1">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span className="truncate">{item.location}</span>
                            </div>
                          )}

                          {item.monologue && (
                            <p className="text-[11px] text-zinc-500 italic mt-1 leading-relaxed">
                              “{item.monologue}”
                            </p>
                          )}
                        </div>

                        <div className="w-7 h-7 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0">
                          {renderIconGlyph(item)}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-zinc-900">
                        <div className="text-[11px] text-zinc-400 tabular-nums flex items-center gap-2 font-semibold">
                          <span>
                            {item.startTime} - {addMinutesToHHMM(item.startTime, item.durationMin)}
                          </span>
                          <span className="text-zinc-600">{item.durationMin}min</span>
                        </div>
                        {!isPastDate && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label="编辑日程"
                              onClick={() => openEditLoadSchedule(item)}
                              className="p-1 text-zinc-500 hover:text-white rounded-lg"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="删除日程"
                              onClick={() =>
                                onSaveSchedules(schedules.filter((s) => s.id !== item.id))
                              }
                              className="p-1 text-zinc-500 hover:text-rose-400 rounded-lg"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* SECTION B: 我的行程 (默认严格为空，过去时间不可添加) */}
          <section className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                <h2 className="text-[14px] font-extrabold text-white">我的行程</h2>
              </div>

              {isPastDate ? (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-zinc-500">
                  <Lock className="w-3 h-3" />
                  过去时间只读
                </span>
              ) : (
                <button
                  type="button"
                  onClick={openAddMySchedule}
                  className="h-7 px-3 rounded-full bg-white hover:bg-zinc-200 text-black text-[11px] font-extrabold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>添加我的行程</span>
                </button>
              )}
            </div>

            {dayUserSchedules.length === 0 ? (
              <div className="rounded-2xl bg-zinc-950 border border-dashed border-zinc-800 p-5 text-center space-y-1.5">
                <div className="text-xs font-semibold text-zinc-400">
                  {isPastDate ? '这一天没有记录你的行程（过去时间只能查看）' : '你的行程目前是空的'}
                </div>
                {!isPastDate && (
                  <p className="text-[11px] text-zinc-500">
                    点击「添加我的行程」，填写时间段、地点和要做的事
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {dayUserSchedules.map((u) => (
                  <div
                    key={u.id}
                    className="rounded-2xl bg-zinc-950 border border-emerald-900/50 p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-[13.5px] font-bold text-white leading-snug">
                          {u.title}
                        </div>
                        <div className="flex items-center gap-1 text-[11.5px] text-zinc-400">
                          <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span className="truncate">{u.location}</span>
                        </div>
                      </div>
                      {!isPastDate && (
                        <button
                          type="button"
                          aria-label="删除我的行程"
                          onClick={() =>
                            onSaveUserSchedules?.(userSchedules.filter((x) => x.id !== u.id))
                          }
                          className="p-1 text-zinc-500 hover:text-rose-400 rounded-lg shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="text-[11.5px] font-bold text-emerald-400 tabular-nums pt-1 border-t border-zinc-900">
                      {u.startTime} — {u.endTime}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== 4. FIXED ROUTINES TAB ==================== */}
      {viewMode === 'routine' && (
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-2.5 phone-scroll pb-8">
          {charRoutines.map((rt) => (
            <div
              key={rt.id}
              className="rounded-2xl bg-zinc-950 border border-zinc-800 px-4 py-3.5 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <span className="text-xs font-bold text-zinc-400 tabular-nums shrink-0">
                  {rt.startTime} - {rt.endTime}
                </span>
                <span className="text-[13px] font-bold text-white truncate">{rt.title}</span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-lg bg-zinc-900 border border-zinc-800 text-[10px] font-bold tracking-wider text-zinc-400">
                  {rt.kind === 'sleep' ? 'ZZ' : 'ACT'}
                </span>
                <button
                  type="button"
                  aria-label="编辑作息"
                  onClick={() => openEditRoutine(rt)}
                  className="p-1.5 text-zinc-500 hover:text-white"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="删除作息"
                  onClick={() =>
                    onSaveFixedRoutines(fixedRoutines.filter((x) => x.id !== rt.id))
                  }
                  className="p-1.5 text-zinc-500 hover:text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={openAddRoutine}
            className="w-full h-12 rounded-2xl bg-zinc-950 hover:bg-zinc-900 border border-zinc-800 text-xs font-bold text-zinc-200 flex items-center justify-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>添加固定作息</span>
          </button>

          <div className="rounded-2xl bg-zinc-950 border border-zinc-900 px-4 py-3 text-[11px] leading-relaxed text-zinc-500 space-y-1">
            <div>
              <span className="text-zinc-300 font-bold">优先级 — </span>
              生成日程 &gt; 固定作息 &gt; 人设自由发挥
            </div>
            <div>
              <span className="text-zinc-300 font-bold">状态 — </span>
              固定睡眠时段微信显示灰点离线，其余活动时段显示绿点在线
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: ADD MY SCHEDULE (Required fields) ==================== */}
      {showUserModal && (
        <div
          className="absolute inset-0 z-40 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowUserModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-[28px] bg-zinc-950 p-5 shadow-2xl border border-zinc-800 space-y-3.5 animate-bubble-pop"
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowUserModal(false)}
                className="text-xs font-semibold text-zinc-400 hover:text-white px-1 py-1"
              >
                取消
              </button>
              <div className="text-center">
                <div className="text-[14px] font-extrabold text-white">添加我的行程</div>
                <div className="text-[10.5px] text-zinc-500 tabular-nums">{selectedDateKey}</div>
              </div>
              <button
                type="button"
                onClick={handleSaveMySchedule}
                className="text-xs font-extrabold text-emerald-400 hover:text-emerald-300 px-1 py-1"
              >
                确定
              </button>
            </div>

            {myFormError && (
              <div className="px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-800/70 text-[11px] font-semibold text-rose-300">
                {myFormError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                  要做什么 <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  value={myTitle}
                  onChange={(e) => setMyTitle(e.target.value)}
                  placeholder="例如：去画室写生、和朋友吃饭、整理作业…"
                  className="w-full h-10 px-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                  地点 <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  value={myLocation}
                  onChange={(e) => setMyLocation(e.target.value)}
                  placeholder="例如：校门口咖啡馆 / 美术楼二楼"
                  className="w-full h-10 px-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                    开始时间 <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="time"
                    value={myStartTime}
                    onChange={(e) => setMyStartTime(e.target.value)}
                    className="w-full h-10 px-3 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs text-white tabular-nums focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                    结束时间 <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="time"
                    value={myEndTime}
                    onChange={(e) => setMyEndTime(e.target.value)}
                    className="w-full h-10 px-3 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs text-white tabular-nums focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: ADD/EDIT LOAD SCHEDULE ==================== */}
      {showScheduleModal && (
        <div
          className="absolute inset-0 z-40 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowScheduleModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-[28px] bg-zinc-950 p-5 shadow-2xl border border-zinc-800 space-y-3.5 animate-bubble-pop"
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="text-xs font-semibold text-zinc-400 hover:text-white px-1 py-1"
              >
                取消
              </button>
              <div className="text-center">
                <div className="text-[14px] font-extrabold text-white">
                  {editingScheduleId ? '编辑行程' : `添加 ${charDisplayName} 的行程`}
                </div>
                <div className="text-[10.5px] text-zinc-500 tabular-nums">{selectedDateKey}</div>
              </div>
              <button
                type="button"
                onClick={handleSaveLoadScheduleModal}
                className="text-xs font-extrabold text-white px-1 py-1"
              >
                确定
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-zinc-400 mb-1">在做什么</label>
                <input
                  type="text"
                  value={schTitle}
                  onChange={(e) => setSchTitle(e.target.value)}
                  placeholder="整理资料、泡茶、看书…"
                  className="w-full h-10 px-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder:text-zinc-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">开始时间</label>
                  <input
                    type="time"
                    value={schStartTime}
                    onChange={(e) => setSchStartTime(e.target.value)}
                    className="w-full h-10 px-3 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs text-white tabular-nums focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">时长(分钟)</label>
                  <input
                    type="number"
                    min={10}
                    max={720}
                    value={schDuration}
                    onChange={(e) => setSchDuration(e.target.value)}
                    className="w-full h-10 px-3 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs text-white tabular-nums focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-400 mb-1">地点</label>
                <input
                  type="text"
                  value={schLocation}
                  onChange={(e) => setSchLocation(e.target.value)}
                  placeholder="选填"
                  className="w-full h-10 px-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder:text-zinc-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-400 mb-1">内心独白</label>
                <input
                  type="text"
                  value={schMonologue}
                  onChange={(e) => setSchMonologue(e.target.value)}
                  placeholder="选填，一句角色的心声"
                  className="w-full h-10 px-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder:text-zinc-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSchImportance('normal')}
                  className={`h-8 px-4 rounded-full text-xs font-bold transition-colors ${
                    schImportance === 'normal'
                      ? 'bg-white text-black'
                      : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                  }`}
                >
                  普通
                </button>
                <button
                  type="button"
                  onClick={() => setSchImportance('important')}
                  className={`h-8 px-4 rounded-full text-xs font-bold flex items-center gap-1 transition-colors ${
                    schImportance === 'important'
                      ? 'bg-white text-black'
                      : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                  }`}
                >
                  <Star className="w-3 h-3" />
                  <span>重要</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: ADD/EDIT FIXED ROUTINE ==================== */}
      {showRoutineModal && (
        <div
          className="absolute inset-0 z-40 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowRoutineModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-[28px] bg-zinc-950 p-5 shadow-2xl border border-zinc-800 space-y-4 animate-bubble-pop"
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowRoutineModal(false)}
                className="text-xs font-semibold text-zinc-400 hover:text-white px-1 py-1"
              >
                取消
              </button>
              <div className="text-[14px] font-extrabold text-white">
                {editingRoutineId ? '编辑固定作息' : '添加固定作息'}
              </div>
              <button
                type="button"
                onClick={handleSaveRoutineModal}
                className="text-xs font-extrabold text-white px-1 py-1"
              >
                确定
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-zinc-400 mb-1">事项名称</label>
                <input
                  type="text"
                  value={rtTitle}
                  onChange={(e) => setRtTitle(e.target.value)}
                  placeholder="睡觉、工作、阅读、散步…"
                  className="w-full h-10 px-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs text-white placeholder:text-zinc-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">开始</label>
                  <input
                    type="time"
                    value={rtStartTime}
                    onChange={(e) => setRtStartTime(e.target.value)}
                    className="w-full h-10 px-3 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs text-white tabular-nums focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-zinc-400 mb-1">结束</label>
                  <input
                    type="time"
                    value={rtEndTime}
                    onChange={(e) => setRtEndTime(e.target.value)}
                    className="w-full h-10 px-3 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs text-white tabular-nums focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRtKind('sleep')}
                  className={`h-8 px-4 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    rtKind === 'sleep'
                      ? 'bg-white text-black'
                      : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                  }`}
                >
                  <Moon className="w-3 h-3" />
                  <span>睡觉</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRtKind('activity')}
                  className={`h-8 px-4 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    rtKind === 'activity'
                      ? 'bg-white text-black'
                      : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                  }`}
                >
                  <Calendar className="w-3 h-3" />
                  <span>活动</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
