import React, { useEffect, useRef, useState } from 'react';
import { Lock, Unlock, Send, X, AlertCircle, Sparkles, Clock, Heart, MessageCircle } from 'lucide-react';
import {
  AppLockInfo,
  CharacterCard,
  ChatMessage,
  EngineConfig,
  MemoryItem,
  PhoneAppId,
  UserPersona,
  WorldbookEntry,
} from '../types';
import { buildRoleplayPrompt, cleanDialogueReply } from '../utils/promptBuilder';
import { toCustomApiPayload } from '../utils/apiClient';
import { playWechatSendChime } from '../utils/sound';
import { AvatarImg } from './AvatarImg';

interface AppLockModalProps {
  appId: PhoneAppId;
  appLabel: string;
  lockInfo: AppLockInfo;
  activeCharacter: CharacterCard;
  userPersona: UserPersona;
  worldbook: WorldbookEntry[];
  memories: MemoryItem[];
  engine: EngineConfig;
  messages: ChatMessage[];
  onUnlockApp: (appId: PhoneAppId) => void;
  onConsumeHint?: (appId: PhoneAppId) => void;
  onGoToWechatUnlock?: (appId: PhoneAppId) => void;
  onOpenUnlockedApp: (appId: PhoneAppId) => void;
  onClose: () => void;
}

interface LockTurn {
  id: string;
  sender: 'character' | 'user';
  text: string;
}

const QUICK_COAX_LINES = [
  '好啦别生气了嘛，我最喜欢你了，哄哄你～',
  '刚才确实忽略你啦，Load大人消消气好不好',
  '别锁起来嘛，过来抱抱，今天全都听你的',
  '最想你了，别闷闷不乐啦，给我开开锁嘛',
];

function buildCoaxOpening(appLabel: string, reason: string): string {
  const clean = (reason || '').trim();
  const looksLikeOldQuiz =
    /[？?]/.test(clean) && /(猜猜|答对|答不出|答不上|第几|多少|编号|哪天)/.test(clean);
  if (clean && !looksLikeOldQuiz) {
    return clean;
  }

  const openings = [
    `「${appLabel}」先扣在我这儿啦。谁让你刚才一直在忙别的不理我——不用猜什么问题，老老实实说点好听的话把我哄开心，我就替你解开。`,
    `「${appLabel}」暂时打不开哦。我现在心情有点闷，想要听你撒个娇、好好哄哄我，什么时候把我哄顺毛了，这把锁就什么时候开。`,
    `我替你把「${appLabel}」锁起来了，理由嘛……单纯想让你只看着我一会儿。乖，多夸我两句、认真哄我开心就放行。`,
    `「${appLabel}」先归我管着。不考什么刁难题目，只要你嘴甜一点、顺着毛把我哄开心了，我马上就帮你打开。`,
  ];
  const idx =
    Math.abs(
      appLabel.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) +
        Math.floor(Date.now() / 60000)
    ) % openings.length;
  return openings[idx];
}

function formatSec(totalSec: number): string {
  const clamped = Math.max(0, totalSec);
  const mm = Math.floor(clamped / 60);
  const ss = clamped % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export const AppLockModal: React.FC<AppLockModalProps> = ({
  appId,
  appLabel,
  lockInfo,
  activeCharacter,
  userPersona,
  worldbook,
  memories,
  engine,
  messages,
  onUnlockApp,
  onGoToWechatUnlock,
  onOpenUnlockedApp,
  onClose,
}) => {
  const displayName = activeCharacter.nickname || activeCharacter.name;
  const [turns, setTurns] = useState<LockTurn[]>(() => [
    {
      id: 'lock_reason_0',
      sender: 'character',
      text: buildCoaxOpening(appLabel, lockInfo.reason || lockInfo.question || ''),
    },
  ]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [remainSec, setRemainSec] = useState(() =>
    Math.max(0, Math.ceil((lockInfo.unlockAt - Date.now()) / 1000))
  );
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const update = () => {
      const left = Math.max(0, Math.ceil((lockInfo.unlockAt - Date.now()) / 1000));
      setRemainSec(left);
      if (left <= 0 && !isUnlocked) {
        setIsUnlocked(true);
        onUnlockApp(appId);
      }
    };
    update();
    const tid = window.setInterval(update, 1000);
    return () => window.clearInterval(tid);
  }, [lockInfo.unlockAt, appId, isUnlocked, onUnlockApp]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns.length, isUnlocked]);

  const sendCoax = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isSending || isUnlocked) return;

    playWechatSendChime();
    setErrorMsg('');
    const userTurn: LockTurn = {
      id: `coax_u_${Date.now()}`,
      sender: 'user',
      text: trimmed,
    };
    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    setInput('');
    setIsSending(true);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 25000);

    try {
      const assembled = buildRoleplayPrompt(
        activeCharacter,
        userPersona,
        worldbook,
        memories,
        messages,
        engine,
        trimmed,
        { strictDialogueOnly: true, disableBilingualFormat: true }
      );

      const lockInstruction = [
        assembled.systemInstruction,
        `【当前特殊情境 · 哄开心就解锁】`,
        `你把「${userPersona.name}」手机里的「${appLabel}」锁住了（锁定时长 ${lockInfo.durationMin} 分钟，原因：“${lockInfo.reason}”）。`,
        lockInfo.hardCoax
          ? `【重要惩罚状态】对方刚才惹你生气还不肯哄你，你现在有点别扭难哄（有约80%概率不会第一句就放行），先傲娇地端着架子让他多哄两三句，绝不要第一轮随便敷衍就给 [解锁]。`
          : `【纯粹哄人模式（严禁出题或提问考他）】这里没有任何需要回答的问题或暗号！你只是有点吃醋、粘人或者闷闷不乐，故意锁住他的软件想听他好好哄你开心、对你说贴心甜言蜜语。`,
        `判断规则（务必严格执行）：`,
        `1. 严禁反问任何猜谜、密码或考题！哪怕你还要他再哄一次，也只能傲娇/委屈地表示“这点诚意还不够，再多夸我一句 / 再认真哄哄我”，【绝对不要】出题考对方。`,
        lockInfo.hardCoax
          ? `2. 当对方连续温柔撒娇哄你超过 2~3 轮、态度真的诚恳乖顺把你哄开心了，才顺势原谅他并在末尾加上 [解锁]。`
          : `2. 只要对方态度认真温柔、说了甜言蜜语、撒娇服软把你哄开心了（或已经诚恳哄了你 1~2 轮），你就嘴角压不住笑意顺势消气原谅他——用 1~2 句带着宠溺与小傲娇的中文短话答应放行，并在末尾加上隐藏标记 [解锁]。如果对方只是敷衍顶嘴，就继续小脾气拒绝并让他好好哄你，不要加 [解锁]。`,
        `3. 严禁输出任何括号或星号动作描写，只说纯中文台词。`,
      ].join('\n');

      const lockHistory = [
        ...assembled.historyPayload.slice(-6),
        ...nextTurns.map((t) => ({
          role: t.sender === 'character' ? ('model' as const) : ('user' as const),
          text: t.text,
        })),
      ];

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: lockInstruction,
          history: lockHistory,
          thinkingLevel: engine.thinkingLevel,
          customConfig: toCustomApiPayload(engine),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '刚才走神了，再哄我一次试试');
      }

      const raw = String(data.reply || '').replace(/\|\|\|/g, ' ').trim();
      const userTurnCount = nextTurns.filter((t) => t.sender === 'user').length;
      const blockedByHardCoax =
        Boolean(lockInfo.hardCoax) && userTurnCount < 3 && Math.random() < 0.8;
      const shouldUnlock = /\[解锁\]/.test(raw) && !blockedByHardCoax;
      const cleaned = blockedByHardCoax
        ? '才哄这么两句就想让我给你解锁？刚才不哄我的时候可挺硬气的，再说点甜的哄哄我。'
        : cleanDialogueReply(raw.replace(/\[解锁\]/g, '').trim());

      if (!cleaned) {
        throw new Error('没有听清，再哄一次试试');
      }

      setTurns((prev) => [
        ...prev,
        { id: `coax_c_${Date.now()}`, sender: 'character', text: cleaned },
      ]);

      if (shouldUnlock) {
        setIsUnlocked(true);
        onUnlockApp(appId);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.name === 'AbortError'
          ? '请求超时了，再试一次吧'
          : err instanceof Error
          ? err.message
          : '发送失败，请重试'
      );
    } finally {
      window.clearTimeout(timeoutId);
      setIsSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${appLabel}已被${displayName}锁住`}
      className="absolute inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[344px] max-h-[86%] rounded-[30px] bg-zinc-950 text-zinc-100 border border-zinc-800 shadow-[0_20px_54px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden animate-bubble-pop">
        {/* Header */}
        <div className="px-4 py-3 border-b border-zinc-800 bg-zinc-950 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                isUnlocked ? 'bg-emerald-950/70 text-emerald-400 border border-emerald-800' : 'bg-rose-950/70 text-rose-400 border border-rose-800'
              }`}
            >
              {isUnlocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div
                className={`text-sm font-extrabold truncate ${
                  isUnlocked ? 'text-white' : 'text-rose-400'
                }`}
              >
                {isUnlocked ? `「${appLabel}」已解锁` : `「${appLabel}」已被锁住`}
              </div>
              <div className="text-[11px] text-zinc-400 truncate flex items-center gap-1.5">
                <span>{isUnlocked ? `${displayName} 消气同意放行了` : `锁定人：${lockInfo.lockedByName || displayName}`}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="暂不哄他"
            title="暂不哄他，等到时间结束自动解除"
            className="min-w-[38px] min-h-[38px] -mr-1 flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-900"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Countdown & WeChat Coax Strip */}
        <div className="px-4 py-2 flex items-center justify-between gap-2 bg-zinc-900 border-b border-zinc-800 shrink-0">
          <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 tabular-nums">
            <Clock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            <span>
              {isUnlocked
                ? '锁定已解除'
                : `锁定时长 ${Math.min(30, lockInfo.durationMin)} 分 · 剩 ${formatSec(remainSec)}`}
            </span>
          </div>

          {!isUnlocked && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-950/60 text-rose-300 border border-rose-800/70 text-[10px] font-bold">
                <Heart className="w-2.5 h-2.5 fill-current" />
                <span>哄他开心即开锁</span>
              </span>
              {onGoToWechatUnlock && (
                <button
                  type="button"
                  onClick={() => onGoToWechatUnlock(appId)}
                  className="px-2 py-1 rounded-lg bg-white hover:bg-zinc-200 text-[10.5px] font-extrabold text-black flex items-center gap-1"
                >
                  <MessageCircle className="w-3 h-3" />
                  <span>去微信哄</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Character Badge */}
        <div className="px-4 pt-2.5 pb-2 flex items-center gap-2.5 bg-zinc-950 border-b border-zinc-900 shrink-0">
          <AvatarImg
            src={activeCharacter.avatar}
            name={displayName}
            sizeClass="w-9 h-9"
            roundedClass="rounded-xl"
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-extrabold text-white">{displayName}</div>
            <div className="text-[11px] text-zinc-400 truncate">
              {isUnlocked
                ? '这次算被你哄好了，下不为例。'
                : `把 ${displayName} 哄开心就解锁，也可等倒计时结束。`}
            </div>
          </div>
        </div>

        {/* Coax Conversation */}
        <div className="flex-1 min-h-[150px] max-h-[250px] overflow-y-auto px-3.5 py-3 space-y-2.5 phone-scroll bg-black">
          {turns.map((turn) => {
            const isChar = turn.sender === 'character';
            return (
              <div
                key={turn.id}
                className={`flex ${isChar ? 'justify-start' : 'justify-end'} animate-bubble-pop`}
              >
                <div
                  className={`max-w-[84%] px-3.5 py-2 rounded-2xl text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                    isChar
                      ? 'bg-zinc-900 text-zinc-100 border border-zinc-800 rounded-tl-sm'
                      : 'bg-white text-black font-semibold rounded-tr-sm'
                  }`}
                >
                  {turn.text}
                </div>
              </div>
            );
          })}
          <div ref={endRef} />
        </div>

        {errorMsg && (
          <div className="mx-3.5 mb-2 px-3 py-1.5 rounded-xl bg-rose-950/70 border border-rose-800 text-rose-300 text-xs flex items-center gap-1.5 shrink-0">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{errorMsg}</span>
          </div>
        )}

        {/* Footer: Unlocked CTA OR Coax Composer */}
        {isUnlocked ? (
          <div className="p-3.5 border-t border-zinc-800 bg-zinc-950 space-y-2 shrink-0">
            <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-emerald-400">
              <Sparkles className="w-3.5 h-3.5" />
              <span>哄好啦 · 权限已恢复</span>
            </div>
            <button
              type="button"
              onClick={() => onOpenUnlockedApp(appId)}
              className="w-full min-h-[42px] rounded-[18px] bg-white hover:bg-zinc-200 text-black text-sm font-extrabold transition-colors"
            >
              立即进入 {appLabel}
            </button>
          </div>
        ) : (
          <div className="p-3 border-t border-zinc-800 bg-zinc-950 space-y-2 shrink-0">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 phone-scroll">
              {QUICK_COAX_LINES.map((line) => (
                <button
                  key={line}
                  type="button"
                  disabled={isSending}
                  onClick={() => sendCoax(line)}
                  className="px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-45 border border-zinc-800 text-[11px] text-zinc-300 whitespace-nowrap shrink-0 transition-colors"
                >
                  {line}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendCoax(input);
                  }
                }}
                placeholder={`说点甜言蜜语哄 ${displayName} 开心…`}
                className="flex-1 min-h-[42px] px-3.5 py-2 rounded-[16px] bg-zinc-900 border border-zinc-800 text-[13px] text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-600"
              />
              <button
                type="button"
                disabled={!input.trim() || isSending}
                onClick={() => void sendCoax(input)}
                aria-label="发送哄人话语"
                className="min-w-[42px] min-h-[42px] px-3 rounded-[16px] bg-white hover:bg-zinc-200 disabled:opacity-40 text-black flex items-center justify-center shrink-0 transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
