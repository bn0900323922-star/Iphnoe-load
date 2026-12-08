import React, { useRef, useState } from 'react';
import {
  Camera,
  Heart,
  Image as ImageIcon,
  Loader2,
  MapPin,
  MessageCircle,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CharacterCard,
  ChatMessage,
  CompanionOutfit,
  EngineConfig,
  MemoryItem,
  MomentsComment,
  MomentsPost,
  UserLocationSnapshot,
  UserPersona,
  WeatherSnapshot,
  WishItem,
} from '../../types';
import { compressImageFile } from '../../utils/imageCompress';
import {
  generateMomentCommentReply,
  generateRealtimeMomentPost,
} from '../../utils/momentsGenerator';
import { AvatarImg } from '../AvatarImg';

interface MomentsPanelProps {
  activeCharacter: CharacterCard;
  userPersona: UserPersona;
  moments: MomentsPost[];
  coverImage?: string;
  weatherSnapshot?: WeatherSnapshot;
  gpsLocation?: UserLocationSnapshot;
  outfit: CompanionOutfit;
  recentMessages: ChatMessage[];
  memories: MemoryItem[];
  wishes: WishItem[];
  engine: EngineConfig;
  sentCheckinPhotoKeys?: string[];
  usedMomentPhotoKeys?: string[];
  onMarkMomentPhotoUsed?: (photoKey: string) => void;
  onUpdateMoments: (next: MomentsPost[]) => void;
  onUpdateCoverImage?: (nextCover: string) => void;
}

function formatMomentTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}分钟前`;
  const d = new Date(ts);
  const now = new Date();
  const isToday =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (isToday) return `今天 ${hh}:${mm}`;
  return `${d.getMonth() + 1}月${d.getDate()}日 ${hh}:${mm}`;
}

export const MomentsPanel: React.FC<MomentsPanelProps> = ({
  activeCharacter,
  userPersona,
  moments,
  coverImage,
  weatherSnapshot,
  gpsLocation,
  outfit,
  recentMessages,
  memories,
  wishes,
  engine,
  sentCheckinPhotoKeys = [],
  usedMomentPhotoKeys = [],
  onMarkMomentPhotoUsed,
  onUpdateMoments,
  onUpdateCoverImage,
}) => {
  const charDisplayName =
    activeCharacter.remark || activeCharacter.nickname || activeCharacter.name;
  const charMoments = moments.filter((m) => m.characterId === activeCharacter.id);

  const [genMode, setGenMode] = useState<'auto' | 'text' | 'photo'>('auto');
  const [topicFocus, setTopicFocus] = useState<'auto' | 'daily' | 'about_user'>('auto');
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState('');

  const [showUserCompose, setShowUserCompose] = useState(false);
  const [userDraftText, setUserDraftText] = useState('');
  const [userDraftImage, setUserDraftImage] = useState('');
  const [userDraftTopic, setUserDraftTopic] = useState<'daily' | 'about_user'>('daily');
  const userPhotoInputRef = useRef<HTMLInputElement>(null);
  const coverFileInputRef = useRef<HTMLInputElement>(null);

  const [commentTargetId, setCommentTargetId] = useState<string | null>(null);
  const [commentInput, setCommentInput] = useState('');
  const [replyingPostId, setReplyingPostId] = useState<string | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  const handleGenerateCharMoment = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    setGenError('');
    try {
      const post = await generateRealtimeMomentPost({
        character: activeCharacter,
        userPersona,
        weather: weatherSnapshot,
        gpsLocation,
        outfit,
        recentMessages,
        memories,
        wishes,
        recentMoments: charMoments,
        engine,
        mode: genMode,
        topicFocus,
        excludeCheckinKeys: sentCheckinPhotoKeys,
        usedMomentKeys: usedMomentPhotoKeys,
      });
      if (post.photoKey) {
        onMarkMomentPhotoUsed?.(post.photoKey);
      }
      onUpdateMoments([post, ...moments]);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : '生成朋友圈失败，请重试');
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePublishUserMoment = async () => {
    const cleanText = userDraftText.trim();
    if (!cleanText && !userDraftImage) return;

    const newPost: MomentsPost = {
      id: `mom_u_${Date.now()}`,
      characterId: activeCharacter.id,
      authorType: 'user',
      authorName: userPersona.name || '我',
      authorAvatar: userPersona.avatar,
      text: cleanText || '分享一张刚拍的照片。',
      imageUrl: userDraftImage || undefined,
      topicKind: userDraftTopic,
      location: gpsLocation?.district || gpsLocation?.city || undefined,
      likedByUser: false,
      likedByChar: false,
      comments: [],
      createdAt: Date.now(),
    };

    const withUserPost = [newPost, ...moments];
    onUpdateMoments(withUserPost);
    setShowUserCompose(false);
    setUserDraftText('');
    setUserDraftImage('');

    // Load promptly notices, likes, and leaves a comment
    setReplyingPostId(newPost.id);
    try {
      const replyText = await generateMomentCommentReply({
        character: activeCharacter,
        userPersona,
        post: newPost,
        engine,
      });
      const charComment: MomentsComment = {
        id: `mc_${Date.now()}`,
        authorType: 'character',
        authorName: charDisplayName,
        text: replyText,
        createdAt: Date.now(),
      };
      onUpdateMoments(
        withUserPost.map((p) =>
          p.id === newPost.id
            ? { ...p, likedByChar: true, comments: [...p.comments, charComment] }
            : p
        )
      );
    } catch {
      onUpdateMoments(
        withUserPost.map((p) => (p.id === newPost.id ? { ...p, likedByChar: true } : p))
      );
    } finally {
      setReplyingPostId(null);
    }
  };

  const handleToggleLike = (postId: string) => {
    onUpdateMoments(
      moments.map((p) => (p.id === postId ? { ...p, likedByUser: !p.likedByUser } : p))
    );
  };

  const handleDeletePost = (postId: string) => {
    onUpdateMoments(moments.filter((p) => p.id !== postId));
  };

  const handleSendComment = async (post: MomentsPost) => {
    const clean = commentInput.trim();
    if (!clean) return;
    setCommentInput('');
    setCommentTargetId(null);

    const userComment: MomentsComment = {
      id: `mc_u_${Date.now()}`,
      authorType: 'user',
      authorName: userPersona.name || '我',
      text: clean,
      replyToName: post.authorType === 'character' ? charDisplayName : undefined,
      createdAt: Date.now(),
    };

    const updatedPost: MomentsPost = {
      ...post,
      comments: [...post.comments, userComment],
    };
    const nextList = moments.map((p) => (p.id === post.id ? updatedPost : p));
    onUpdateMoments(nextList);

    setReplyingPostId(post.id);
    try {
      const reply = await generateMomentCommentReply({
        character: activeCharacter,
        userPersona,
        post: updatedPost,
        engine,
      });
      const charReply: MomentsComment = {
        id: `mc_c_${Date.now()}`,
        authorType: 'character',
        authorName: charDisplayName,
        text: reply,
        replyToName: userPersona.name || '我',
        createdAt: Date.now(),
      };
      onUpdateMoments(
        nextList.map((p) =>
          p.id === post.id ? { ...p, comments: [...p.comments, charReply] } : p
        )
      );
    } catch {
      // keep user's comment gracefully
    } finally {
      setReplyingPostId(null);
    }
  };

  const resolvedCover = coverImage || '/src/assets/images/emptybox_home_kt1_1796621336561.jpg';

  return (
    <div className="flex-1 flex flex-col bg-black text-zinc-100 overflow-hidden relative">
      <div className="flex-1 overflow-y-auto phone-scroll pb-6">
        {/* Moments Cover Banner */}
        <div className="relative h-48 bg-zinc-950 select-none">
          <img
            src={resolvedCover}
            alt="朋友圈封面"
            className="w-full h-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/25 to-transparent" />

          <input
            ref={coverFileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file || !onUpdateCoverImage) return;
              const dataUrl = await compressImageFile(file, 840, 0.85);
              if (dataUrl) onUpdateCoverImage(dataUrl);
            }}
          />

          {onUpdateCoverImage && (
            <button
              type="button"
              onClick={() => coverFileInputRef.current?.click()}
              className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/60 hover:bg-black/80 border border-white/15 text-zinc-100 text-[10.5px] font-semibold backdrop-blur-xs"
            >
              换封面
            </button>
          )}

          <div className="absolute -bottom-5 right-4 flex items-end gap-3 z-10">
            <div className="text-right pb-6">
              <div className="text-[15px] font-bold text-white drop-shadow-xs">
                {charDisplayName}
              </div>
              <div className="text-[11px] text-zinc-300 max-w-[190px] truncate drop-shadow-xs">
                {activeCharacter.statusText || '只把动态发给你看。'}
              </div>
            </div>
            <div className="rounded-2xl p-0.5 bg-zinc-900 border border-zinc-800 shadow-lg">
              <AvatarImg
                src={activeCharacter.avatar}
                name={charDisplayName}
                sizeClass="w-16 h-16"
                roundedClass="rounded-[14px]"
              />
            </div>
          </div>
        </div>

        {/* Control Bar: Let Load Post Moments + User Post */}
        <div className="mt-7 mx-3.5 rounded-2xl bg-zinc-950 border border-zinc-800 p-3.5 shadow-md space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-100">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>{charDisplayName} 发朋友圈</span>
            </div>
            <button
              type="button"
              onClick={() => setShowUserCompose(true)}
              className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-[11px] font-semibold flex items-center gap-1"
            >
              <Camera className="w-3 h-3" />
              <span>我也发一条</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'auto', label: '图文随机' },
                { id: 'photo', label: '实时配图' },
                { id: 'text', label: '仅纯文字' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setGenMode(m.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                  genMode === m.id
                    ? 'bg-zinc-100 text-black border-zinc-100'
                    : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
                }`}
              >
                {m.label}
              </button>
            ))}
            <span className="text-zinc-700 text-xs">|</span>
            {(
              [
                { id: 'auto', label: '主题不限' },
                { id: 'about_user', label: '关于我' },
                { id: 'daily', label: '发日常' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTopicFocus(t.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                  topicFocus === t.id
                    ? 'bg-emerald-500 text-black border-emerald-500'
                    : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => void handleGenerateCharMoment()}
            className="w-full h-9 rounded-xl bg-zinc-100 hover:bg-white disabled:opacity-50 text-black text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>正在实时构图并撰写适配文案…</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>让 {charDisplayName} 立刻发一条新朋友圈</span>
              </>
            )}
          </button>

          {genError && (
            <div className="text-[11px] text-rose-300 bg-rose-950/60 border border-rose-800/60 rounded-xl px-2.5 py-1.5">
              {genError}
            </div>
          )}
        </div>

        {/* Moments Feed List */}
        <div className="mt-3 px-3.5 space-y-3">
          {charMoments.length === 0 ? (
            <div className="rounded-2xl bg-zinc-950 border border-zinc-800 p-6 text-center space-y-2">
              <p className="text-xs font-medium text-zinc-400">
                朋友圈里还空空的，点上方按钮让 {charDisplayName} 实时拍张照或发条动态吧。
              </p>
            </div>
          ) : (
            charMoments.map((post) => {
              const isCharPost = post.authorType === 'character';
              const likeNames: string[] = [];
              if (post.likedByChar) likeNames.push(charDisplayName);
              if (post.likedByUser) likeNames.push(userPersona.name || '我');

              return (
                <div
                  key={post.id}
                  className="rounded-2xl bg-zinc-950 border border-zinc-800 p-3.5 space-y-2.5 shadow-sm"
                >
                  <div className="flex items-start gap-2.5">
                    <AvatarImg
                      src={isCharPost ? activeCharacter.avatar : userPersona.avatar}
                      name={post.authorName}
                      sizeClass="w-10 h-10"
                      roundedClass="rounded-xl"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[13.5px] font-bold text-zinc-100 truncate">
                            {isCharPost ? charDisplayName : userPersona.name || post.authorName}
                          </span>
                          {isCharPost && (
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold shrink-0 ${
                                post.topicKind === 'about_user'
                                  ? 'bg-rose-950/80 text-rose-300 border border-rose-800/50'
                                  : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                              }`}
                            >
                              {post.topicKind === 'about_user' ? '关于你' : '日常'}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          aria-label="删除动态"
                          onClick={() => handleDeletePost(post.id)}
                          className="p-1 text-zinc-600 hover:text-rose-400 rounded-lg shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="text-[13px] text-zinc-200 leading-[1.58] whitespace-pre-wrap break-words select-text">
                        {post.text}
                      </p>

                      {post.imageUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewImageUrl(post.imageUrl!)}
                          className="block w-full max-w-[240px] rounded-xl overflow-hidden border border-zinc-800 shadow-sm text-left"
                        >
                          <img
                            src={post.imageUrl}
                            alt="朋友圈配图"
                            className="w-full max-h-[260px] object-cover"
                          />
                        </button>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <div className="flex items-center gap-2 text-[11px] text-zinc-500 min-w-0">
                          <span className="shrink-0">{formatMomentTime(post.createdAt)}</span>
                          {post.location && (
                            <span className="inline-flex items-center gap-0.5 truncate">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span className="truncate">{post.location}</span>
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleLike(post.id)}
                            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors border ${
                              post.likedByUser
                                ? 'bg-rose-950/80 text-rose-300 border-rose-800/60'
                                : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:bg-zinc-800 hover:text-zinc-200'
                            }`}
                          >
                            <Heart
                              className={`w-3 h-3 ${post.likedByUser ? 'fill-rose-400 text-rose-400' : ''}`}
                            />
                            <span>{post.likedByUser ? '已赞' : '赞'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCommentTargetId(commentTargetId === post.id ? null : post.id);
                              setCommentInput('');
                            }}
                            className="px-2 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 hover:text-zinc-200 text-[11px] font-semibold flex items-center gap-1 transition-colors"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>评论</span>
                          </button>
                        </div>
                      </div>

                      {(likeNames.length > 0 || post.comments.length > 0 || replyingPostId === post.id) && (
                        <div className="mt-1.5 rounded-xl bg-zinc-900/90 border border-zinc-800 px-2.5 py-2 space-y-1.5 text-[11.5px]">
                          {likeNames.length > 0 && (
                            <div className="flex items-center gap-1.5 text-zinc-300 font-semibold">
                              <Heart className="w-3 h-3 text-rose-400 fill-rose-400 shrink-0" />
                              <span className="truncate">{likeNames.join('、')}</span>
                            </div>
                          )}
                          {likeNames.length > 0 && post.comments.length > 0 && (
                            <div className="border-t border-zinc-800" />
                          )}
                          {post.comments.map((c) => (
                            <div key={c.id} className="leading-snug break-words text-zinc-300">
                              <span className="font-bold text-zinc-100">{c.authorName}</span>
                              {c.replyToName ? (
                                <>
                                  <span className="text-zinc-500"> 回复 </span>
                                  <span className="font-bold text-zinc-100">
                                    {c.replyToName}
                                  </span>
                                </>
                              ) : null}
                              <span className="text-zinc-500">：</span>
                              <span>{c.text}</span>
                            </div>
                          ))}
                          {replyingPostId === post.id && (
                            <div className="text-[11px] text-zinc-400 flex items-center gap-1">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              <span>{charDisplayName} 正在回复…</span>
                            </div>
                          )}
                        </div>
                      )}

                      {commentTargetId === post.id && (
                        <div className="flex items-center gap-1.5 pt-1">
                          <input
                            type="text"
                            autoFocus
                            value={commentInput}
                            onChange={(e) => setCommentInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleSendComment(post);
                              }
                            }}
                            placeholder={`评论 ${isCharPost ? charDisplayName : '这条动态'}…`}
                            className="flex-1 h-8 px-2.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-600"
                          />
                          <button
                            type="button"
                            disabled={!commentInput.trim()}
                            onClick={() => void handleSendComment(post)}
                            className="h-8 px-2.5 rounded-lg bg-zinc-100 disabled:opacity-40 text-black text-xs font-bold flex items-center justify-center shrink-0"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* User Compose Moment Modal */}
      {showUserCompose && (
        <div
          onClick={() => setShowUserCompose(false)}
          className="absolute inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[325px] rounded-[26px] bg-zinc-950 border border-zinc-800 p-4 shadow-2xl space-y-3 animate-bubble-pop"
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-white">发一条我的朋友圈</div>
              <button
                type="button"
                onClick={() => setShowUserCompose(false)}
                className="p-1 text-zinc-500 hover:text-zinc-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <textarea
              rows={3}
              value={userDraftText}
              onChange={(e) => setUserDraftText(e.target.value)}
              placeholder="这一刻的想法…"
              className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-100 placeholder:text-zinc-500 resize-none focus:outline-none focus:border-zinc-600"
            />

            <div className="flex items-center gap-2">
              <input
                ref={userPhotoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const dataUrl = await compressImageFile(file, 720, 0.85);
                  if (dataUrl) setUserDraftImage(dataUrl);
                }}
              />
              <button
                type="button"
                onClick={() => userPhotoInputRef.current?.click()}
                className="px-2.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>{userDraftImage ? '更换图片' : '配一张图'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setUserDraftTopic((t) => (t === 'daily' ? 'about_user' : 'daily'))
                }
                className="px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 text-[11px] font-semibold"
              >
                {userDraftTopic === 'daily' ? '日常记录' : `与${charDisplayName}有关`}
              </button>
            </div>

            {userDraftImage && (
              <div className="relative w-24 h-24 rounded-xl overflow-hidden border border-zinc-800">
                <img src={userDraftImage} alt="预览" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => setUserDraftImage('')}
                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={!userDraftText.trim() && !userDraftImage}
              onClick={() => void handlePublishUserMoment()}
              className="w-full h-10 rounded-xl bg-zinc-100 hover:bg-white disabled:opacity-40 text-black text-xs font-bold"
            >
              发表（{charDisplayName} 会第一时间看到）
            </button>
          </div>
        </div>
      )}

      {/* Photo Lightbox */}
      {previewImageUrl && (
        <div
          onClick={() => setPreviewImageUrl(null)}
          className="absolute inset-0 z-50 bg-black/92 flex items-center justify-center p-4"
        >
          <img
            src={previewImageUrl}
            alt="朋友圈大图"
            className="max-w-full max-h-full rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
};
