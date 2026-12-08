import React, { useEffect, useState } from 'react';
import { Lock, Clock, User, MessageCircle, ShieldCheck, ArrowRight } from 'lucide-react';
import { AppLockInfo, CharacterCard, PhoneAppId } from '../../types';
import { AppHeader } from '../AppHeader';

interface LockedAppsAppProps {
  timeText: string;
  lockedApps: Partial<Record<PhoneAppId, AppLockInfo>>;
  appLabels: Partial<Record<PhoneAppId, string>>;
  activeCharacter: CharacterCard;
  onBack: () => void;
  onGoWechatUnlock: (appId: PhoneAppId) => void;
  onAttemptDirectUnlock: (appId: PhoneAppId) => void;
}

function formatClockTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatRemaining(unlockAt: number, nowMs: number): string {
  const diff = Math.max(0, unlockAt - nowMs);
  const totalSec = Math.ceil(diff / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const LockedAppsApp: React.FC<LockedAppsAppProps> = ({
  timeText,
  lockedApps,
  appLabels,
  activeCharacter,
  onBack,
  onGoWechatUnlock,
  onAttemptDirectUnlock,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const entries = (Object.entries(lockedApps) as Array<[PhoneAppId, AppLockInfo | undefined]>).filter(
    (pair): pair is [PhoneAppId, AppLockInfo] => Boolean(pair[1] && pair[1].unlockAt > nowMs)
  );

  return (
    <div className="flex-1 flex flex-col bg-black text-zinc-100 overflow-hidden">
      <AppHeader timeText={timeText} title="应用锁记录" onBack={onBack} />

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 phone-scroll pb-6">
        <div className="rounded-2xl bg-zinc-950 border border-zinc-800 p-3.5 text-xs text-zinc-400 leading-relaxed">
          查看当前被暂时锁住的应用。你可以等倒计时自然解除（最长不超过 30 分钟），或者直接开口把{' '}
          <span className="font-bold text-white">{activeCharacter.name}</span>{' '}
          哄开心，他心情好了就会主动帮你解开。
        </div>

        {entries.length === 0 ? (
          <div className="rounded-2xl bg-zinc-950 border border-zinc-800 py-12 px-5 flex flex-col items-center justify-center text-center space-y-2.5">
            <div className="w-12 h-12 rounded-2xl bg-zinc-900 text-zinc-400 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="text-sm font-extrabold text-white">当前没有被锁住的软件</div>
            <p className="text-xs text-zinc-500">
              所有日常软件均处于可访问状态。人设卡、世界书、设定永远不会被锁定。
            </p>
          </div>
        ) : (
          entries.map(([appId, info]) => {
            const label =
              appLabels[appId] ||
              (appId === 'forum' ? '秘密基地' : appId === 'location' ? '位置' : appId);
            const lockerName = info.lockedByName || activeCharacter.name;
            const remainStr = formatRemaining(info.unlockAt, nowMs);
            const unlockTimeStr = formatClockTime(info.unlockAt);
            const lockedTimeStr = formatClockTime(info.lockedAt);

            return (
              <div
                key={appId}
                className="rounded-2xl bg-zinc-950 border border-zinc-800 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-rose-950/70 text-rose-400 border border-rose-800 flex items-center justify-center shrink-0">
                      <Lock className="w-4.5 h-4.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-rose-400 truncate">
                        「{label}」已上锁
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-zinc-400 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3 h-3" />
                          锁定人：{lockerName}
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-xl bg-rose-950/70 text-rose-300 border border-rose-800 text-[11px] font-bold tabular-nums shrink-0">
                    剩 {remainStr}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl bg-zinc-900 border border-zinc-800 p-2.5 text-[11px]">
                  <div className="space-y-0.5">
                    <div className="text-zinc-500">上锁时长</div>
                    <div className="font-bold text-white flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3 text-zinc-400" />
                      <span>{info.durationMin} 分钟（{lockedTimeStr} 起）</span>
                    </div>
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-zinc-500">预计自动解除</div>
                    <div className="font-bold text-white tabular-nums">
                      今日 {unlockTimeStr}
                    </div>
                  </div>
                </div>

                {info.reason && (
                  <p className="text-xs text-zinc-300 bg-zinc-900 rounded-xl px-3 py-2 border border-zinc-800 leading-relaxed">
                    “{info.reason}”
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onAttemptDirectUnlock(appId)}
                    className="h-10 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-bold text-zinc-200"
                  >
                    直接哄他开锁
                  </button>
                  <button
                    type="button"
                    onClick={() => onGoWechatUnlock(appId)}
                    className="h-10 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-extrabold flex items-center justify-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>去微信哄 {lockerName}</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
