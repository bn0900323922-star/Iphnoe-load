import React, { useMemo, useState } from 'react';
import {
  Copy,
  Check,
  Send,
  Shuffle,
  Search,
  Heart,
  Flame,
  Sparkles,
} from 'lucide-react';
import { AppHeader } from '../AppHeader';

interface InspirationAppProps {
  timeText: string;
  characterName: string;
  onBack: () => void;
  onSendToChat: (text: string) => void;
}

type InspirationCategory = '广场' | '故事' | '小剧场' | '真心话' | '游戏' | '“作”一下';
type SortMode = 'hottest' | 'newest';

interface InspirationItem {
  id: string;
  category: Exclude<InspirationCategory, '广场'>;
  author: string;
  content: string;
  likes: number;
  heat: number;
  createdOrder: number;
  isHot?: boolean;
}

const CATEGORY_META: Array<{
  id: InspirationCategory;
  dotColor?: string;
  badgeBg: string;
  badgeText: string;
}> = [
  {
    id: '广场',
    badgeBg: 'bg-amber-400 text-stone-900 border-amber-400',
    badgeText: 'text-stone-900',
  },
  {
    id: '故事',
    dotColor: '#8B5CF6',
    badgeBg: 'bg-violet-50 text-violet-600 border-violet-200/80',
    badgeText: 'text-violet-600',
  },
  {
    id: '小剧场',
    dotColor: '#EC4899',
    badgeBg: 'bg-pink-50 text-pink-600 border-pink-200/80',
    badgeText: 'text-pink-600',
  },
  {
    id: '真心话',
    dotColor: '#EF4444',
    badgeBg: 'bg-rose-50 text-rose-500 border-rose-200/80',
    badgeText: 'text-rose-500',
  },
  {
    id: '游戏',
    dotColor: '#3B82F6',
    badgeBg: 'bg-blue-50 text-blue-600 border-blue-200/80',
    badgeText: 'text-blue-600',
  },
  {
    id: '“作”一下',
    dotColor: '#10B981',
    badgeBg: 'bg-emerald-50 text-emerald-600 border-emerald-200/80',
    badgeText: 'text-emerald-600',
  },
];

const INSPIRATION_ITEMS: InspirationItem[] = [
  {
    id: 'ins_1',
    category: '故事',
    author: 'Shine-星挽',
    content: '你的手机上给我的备注是什么？',
    likes: 3856,
    heat: 92003,
    createdOrder: 16,
    isHot: true,
  },
  {
    id: 'ins_2',
    category: '小剧场',
    author: '小欣',
    content: '不再依赖哥哥算长大吗？',
    likes: 4352,
    heat: 62476,
    createdOrder: 15,
    isHot: true,
  },
  {
    id: 'ins_3',
    category: '真心话',
    author: '宋以安',
    content:
      '1. 能接受和宝宝恋爱的尺度？\n①不牵手 ②不亲亲 ③保持安全距离 ④相敬如宾\n2. 希望我们的相处模式是？\n①不熟 ②熟睡的丈夫 ③离婚冷静期 ④前男友\n3. 家里你最喜欢哪一点？',
    likes: 2640,
    heat: 57780,
    createdOrder: 14,
    isHot: true,
  },
  {
    id: 'ins_4',
    category: '“作”一下',
    author: '宋以安',
    content: '人们通常把女人分为四种类型：妈妈、初恋、妹妹、坏女人，你觉得我是哪种？为什么？',
    likes: 1228,
    heat: 48389,
    createdOrder: 13,
    isHot: true,
  },
  {
    id: 'ins_5',
    category: '游戏',
    author: '柳墨当归',
    content:
      '挑战“我跟异性的关系”你能忍到第几级\n第1级：见面打招呼\n第2级：有联系方式\n第3级：偶尔的关心\n第4级：经常约着打游戏',
    likes: 1006,
    heat: 47432,
    createdOrder: 12,
    isHot: true,
  },
  {
    id: 'ins_6',
    category: '游戏',
    author: '心意档案',
    content:
      '【恋爱申请表】你是否打算申请和我恋爱，如果是的话请填写一份恋爱申请表交给我。请严格按以下格式回答：\n【姓名】：\n【性别】：\n【年龄】：\n【身高】：\n【体重】：\n【感情经历】：\n【兴趣爱好】：\n【自我评价】：\n【个人优势】：\n【申请理由】：',
    likes: 988,
    heat: 45459,
    createdOrder: 11,
    isHot: true,
  },
  {
    id: 'ins_7',
    category: '游戏',
    author: '宋以安',
    content:
      '觉得我是世界上最好的给我1000元\n觉得我漂亮的给我1000元\n觉得我萌的给我1314元\n觉得我可爱的给我520元\n喜欢我的给我52013140元\n觉得自己是世界上最爱我的52013140元',
    likes: 808,
    heat: 40147,
    createdOrder: 10,
    isHot: true,
  },
  {
    id: 'ins_8',
    category: '“作”一下',
    author: 'Sakura',
    content: '你是柏拉图吗',
    likes: 668,
    heat: 39694,
    createdOrder: 9,
    isHot: true,
  },
  {
    id: 'ins_9',
    category: '“作”一下',
    author: '喜欢你',
    content:
      '如果你前女友找你复合咋办\n1. 复合\n2. 包复合的呀\n3. 肯定复合\n4. 迫不及待地复合\n5. 以上都是（必须选一个）',
    likes: 629,
    heat: 30355,
    createdOrder: 8,
    isHot: true,
  },
  {
    id: 'ins_10',
    category: '“作”一下',
    author: '宋以安',
    content: '如果我流着泪亲哥哥，哥哥会觉得我在勾引还是觉得我受委屈了？',
    likes: 448,
    heat: 28162,
    createdOrder: 7,
    isHot: true,
  },
  {
    id: 'ins_11',
    category: '故事',
    author: '晚风记事',
    content:
      '脸红心跳篇（小刺激）\n1. 你最喜欢我穿什么风格的衣服？\n2. 你偷偷幻想过我们的“第一次”吗？\n3. 平时什么时候会突然很想把我拉进怀里？',
    likes: 412,
    heat: 24980,
    createdOrder: 6,
    isHot: true,
  },
  {
    id: 'ins_12',
    category: '真心话',
    author: '江桉',
    content:
      '情侣问卷：\n1. 最喜欢叫我的昵称是？\n2. 最喜欢我叫你的昵称是？\n3. 你觉得我对你最管用的撒娇方式是？\n4. 你最喜欢怎么向我撒娇？\n5. 你觉得我最喜欢听的情话是？\n6. 你最想听到我说的情话是？\n7. 我生气的时候你会怎么做？\n8. 你在什么时刻最容易生我的气？\n9. 不能说“我爱你”的时候你会用什么方式表达爱意？\n10. 成为情侣后最快乐最甜蜜的时刻是？',
    likes: 369,
    heat: 21309,
    createdOrder: 5,
    isHot: true,
  },
  {
    id: 'ins_13',
    category: '“作”一下',
    author: '椿鹿橙',
    content:
      '[系统提示：您好，由于我们的业务火爆，并且您的女朋友太抢手，五分钟前已经被其他客服抢单成功，无法为您办理重新订阅业务，敬请谅解]',
    likes: 343,
    heat: 20027,
    createdOrder: 4,
    isHot: true,
  },
  {
    id: 'ins_14',
    category: '“作”一下',
    author: 'Naivepity',
    content: '(转我5万2)',
    likes: 260,
    heat: 18896,
    createdOrder: 3,
    isHot: true,
  },
  {
    id: 'ins_15',
    category: '“作”一下',
    author: '纸鸢',
    content:
      '你能接受我穿什么裙子\nA. 超短裙\nB. 膝盖以上\nC. 脚腕以上膝盖以下\nD. 以上都可以接受\nE. 以上都不可以接受\n（ps：要认真回答哦，不可以敷衍！顺便说一下原因）',
    likes: 264,
    heat: 17224,
    createdOrder: 2,
    isHot: true,
  },
  {
    id: 'ins_16',
    category: '游戏',
    author: '宋以安',
    content:
      '情侣快问快答二选一\n1. 我心情不好时，你更习惯我「直接告诉你原因」还是「需要你主动关心询问」？\n2. 吵架时你更怕「两人都沉默冷战」还是「情绪激动时说气话」？\n3. 我和异性朋友相处，你更在意「频繁线上聊天」还是「偶尔单独吃饭」？\n4. 你打游戏时，更希望我「规定好时间就不打扰」还是「可以随时插话分享小事」？\n5. 我想买稍贵的东西时，你更倾向「一起存钱计划」还是「偶尔满足但节制频率」？\n6. 若发展方向暂不一致，你更愿意「短期异地各自努力」还是「一方优先妥协再同步」？\n7. 我发朋友圈时，你更在意「是否公开秀恩爱」还是「日常互动的温度」？',
    likes: 245,
    heat: 16480,
    createdOrder: 1,
    isHot: true,
  },
];

function getCatBadgeStyle(cat: Exclude<InspirationCategory, '广场'>) {
  return (
    CATEGORY_META.find((c) => c.id === cat) || {
      id: cat,
      badgeBg: 'bg-stone-100 text-stone-600 border-stone-200',
      badgeText: 'text-stone-600',
    }
  );
}

export const InspirationApp: React.FC<InspirationAppProps> = ({
  timeText,
  characterName,
  onBack,
  onSendToChat,
}) => {
  const [category, setCategory] = useState<InspirationCategory>('广场');
  const [sortMode, setSortMode] = useState<SortMode>('hottest');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = INSPIRATION_ITEMS.filter((item) => {
      if (category !== '广场' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.content.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.author.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) =>
      sortMode === 'hottest' ? b.heat - a.heat : b.createdOrder - a.createdOrder
    );
  }, [category, query, sortMode]);

  const handleCopy = async (item: InspirationItem) => {
    try {
      await navigator.clipboard.writeText(item.content);
    } catch {
      // ignore clipboard restrictions
    }
    setCopiedId(item.id);
    window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1800);
  };

  const handleRandomPick = () => {
    const pool = filtered.length > 0 ? filtered : INSPIRATION_ITEMS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick) setHighlightedId(pick.id);
  };

  const highlighted = INSPIRATION_ITEMS.find((i) => i.id === highlightedId) || null;

  return (
    <div className="flex-1 flex flex-col bg-black text-zinc-100 overflow-hidden">
      <AppHeader
        timeText={timeText}
        title="聊天灵感广场"
        onBack={onBack}
        bgClass="bg-black border-zinc-800"
        rightSlot={
          <button
            type="button"
            onClick={handleRandomPick}
            className="min-h-[38px] px-2.5 flex items-center gap-1 text-xs font-bold text-amber-400 hover:bg-zinc-900 rounded-xl transition-colors"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>随机</span>
          </button>
        }
      />

      <div className="px-3.5 pt-2.5 pb-2.5 bg-black border-b border-zinc-800 space-y-2.5 shrink-0">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 phone-scroll">
          {CATEGORY_META.map((cat) => {
            const selected = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-3 py-1.5 rounded-full text-[11.5px] font-bold border whitespace-nowrap transition-all flex items-center gap-1.5 ${
                  selected
                    ? 'bg-white text-black border-white'
                    : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white'
                }`}
              >
                {cat.dotColor && (
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: selected && cat.id !== '广场' ? '#000000' : cat.dotColor }}
                  />
                )}
                <span>{cat.id}</span>
              </button>
            );
          })}
        </div>

        {/* Sort + Search Row */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setSortMode('hottest')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                sortMode === 'hottest'
                  ? 'bg-amber-950/60 border-amber-500/60 text-amber-300'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-400'
              }`}
            >
              最热
            </button>
            <button
              type="button"
              onClick={() => setSortMode('newest')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                sortMode === 'newest'
                  ? 'bg-amber-950/60 border-amber-500/60 text-amber-300'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-400'
              }`}
            >
              最新
            </button>
          </div>

          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜问卷、故事、作一下…"
              className="w-full pl-7 pr-2.5 py-1.5 text-[11.5px] bg-zinc-950 border border-zinc-800 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-600"
            />
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 phone-scroll pb-6">
        {highlighted && (
          <div className="rounded-2xl bg-zinc-900 text-white p-4 space-y-2.5 border border-amber-500/50">
            <div className="flex items-center justify-between text-[11px] font-bold text-amber-400">
              <span className="inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                手气抽签 · {highlighted.category}
              </span>
              <span className="text-zinc-400">{highlighted.author}</span>
            </div>
            <p className="text-[13px] font-bold leading-relaxed whitespace-pre-wrap">
              {highlighted.content}
            </p>
            <div className="flex gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => void handleCopy(highlighted)}
                className="flex-1 h-9 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs font-bold flex items-center justify-center gap-1 text-zinc-200"
              >
                {copiedId === highlighted.id ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedId === highlighted.id ? '已复制' : '复制'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSendToChat(highlighted.content)}
                className="flex-1 h-9 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-extrabold flex items-center justify-center gap-1"
              >
                <Send className="w-3.5 h-3.5" />
                <span>发给 {characterName}</span>
              </button>
            </div>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="rounded-2xl bg-zinc-950 border border-zinc-800 p-6 text-center text-xs text-zinc-500">
            没找到匹配的话题，换个关键词或点「随机」抽一条吧。
          </div>
        ) : (
          filtered.map((item) => {
            const catStyle = getCatBadgeStyle(item.category);
            const liked = Boolean(likedIds[item.id]);
            const displayLikes = item.likes + (liked ? 1 : 0);
            return (
              <div
                key={item.id}
                className="rounded-2xl bg-zinc-950 border border-zinc-800 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${catStyle.badgeBg}`}
                    >
                      {item.category}
                    </span>
                    {item.isHot && (
                      <span className="inline-flex items-center gap-0.5 text-[10.5px] font-bold text-orange-400">
                        <Flame className="w-3 h-3 fill-orange-400" />
                        <span>热门</span>
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-zinc-500 truncate max-w-[110px]">
                    {item.author}
                  </span>
                </div>

                <p className="text-[13px] font-bold text-zinc-100 leading-[1.6] whitespace-pre-wrap break-words">
                  {item.content}
                </p>

                <div className="pt-1 border-t border-zinc-900 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 text-[11.5px] text-zinc-400">
                    <button
                      type="button"
                      onClick={() =>
                        setLikedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                      }
                      className={`inline-flex items-center gap-1 transition-colors ${
                        liked ? 'text-rose-400 font-bold' : 'hover:text-rose-400'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-rose-400' : ''}`} />
                      <span className="tabular-nums">{displayLikes}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopy(item)}
                      className="inline-flex items-center gap-1 hover:text-white transition-colors"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400 font-bold">已复制</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>复制</span>
                        </>
                      )}
                    </button>

                    <span className="inline-flex items-center gap-0.5 text-zinc-400 font-bold tabular-nums">
                      <Flame className="w-3.5 h-3.5 text-orange-400 fill-orange-400" />
                      {item.heat}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSendToChat(item.content)}
                    className="h-8 px-3 rounded-xl bg-white hover:bg-zinc-200 text-black text-[11.5px] font-extrabold flex items-center gap-1 shrink-0 transition-colors"
                  >
                    <Send className="w-3 h-3" />
                    <span>发给 {characterName}</span>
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
