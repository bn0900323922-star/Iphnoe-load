import React, { useState } from 'react';
import {
  Disc3,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Plus,
  Trash2,
  Music,
  Upload,
} from 'lucide-react';
import { MusicTrackItem } from '../../types';
import { AppHeader } from '../AppHeader';

interface MusicAppProps {
  timeText: string;
  tracks: MusicTrackItem[];
  activeTrackId: string;
  isPlaying: boolean;
  onBack: () => void;
  onSelectTrack: (trackId: string) => void;
  onTogglePlay: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onAddTrack: (track: MusicTrackItem) => void;
  onDeleteTrack: (trackId: string) => void;
}

const ACCENT_PALETTES = [
  { from: '#2E1065', to: '#5B21B6' },
  { from: '#1E293B', to: '#475569' },
  { from: '#3B0764', to: '#701A75' },
  { from: '#18181B', to: '#3F3F46' },
  { from: '#0F172A', to: '#334155' },
];

export const MusicApp: React.FC<MusicAppProps> = ({
  timeText,
  tracks,
  activeTrackId,
  isPlaying,
  onBack,
  onSelectTrack,
  onTogglePlay,
  onPrevTrack,
  onNextTrack,
  onAddTrack,
  onDeleteTrack,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [durationLabel, setDurationLabel] = useState('03:30');
  const [uploadNotice, setUploadNotice] = useState('');

  const activeTrack = tracks.find((t) => t.id === activeTrackId) || tracks[0];

  const handleAudioFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^/.]+$/, ''));
    }
    if (file.size <= 1.8 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setAudioUrl(reader.result);
          setUploadNotice('本地音频已载入（可持久保存）');
        }
      };
      reader.readAsDataURL(file);
    } else {
      const objUrl = URL.createObjectURL(file);
      setAudioUrl(objUrl);
      setUploadNotice('大音频已载入（本次游玩有效）');
    }
  };

  const handleCreateTrack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const palette = ACCENT_PALETTES[tracks.length % ACCENT_PALETTES.length];
    const fresh: MusicTrackItem = {
      id: `trk_custom_${Date.now()}`,
      title: title.trim(),
      artist: artist.trim() || '我的私藏曲库',
      durationLabel: durationLabel.trim() || '03:30',
      accentFrom: palette.from,
      accentTo: palette.to,
      audioUrl: audioUrl.trim() || undefined,
      isCustom: true,
    };
    onAddTrack(fresh);
    setTitle('');
    setArtist('');
    setAudioUrl('');
    setUploadNotice('');
    setShowAdd(false);
  };

  return (
    <div className="flex-1 flex flex-col bg-black text-white overflow-hidden">
      <AppHeader
        timeText={timeText}
        title="黑胶播放器"
        onBack={onBack}
        tone="dark"
        rightSlot={
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="min-h-[38px] px-2.5 flex items-center gap-1 text-xs font-bold text-zinc-200 hover:bg-zinc-900 rounded-xl transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>加歌</span>
          </button>
        }
      />

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 phone-scroll pb-6">
        {/* Vinyl Deck Hero Card */}
        {activeTrack && (
          <div
            className="rounded-3xl border border-white/12 p-5 flex flex-col items-center text-center space-y-4 shadow-lg"
            style={{
              background: `linear-gradient(145deg, ${activeTrack.accentFrom}, ${activeTrack.accentTo})`,
            }}
          >
            <div className="relative w-32 h-32 rounded-full bg-[#0E1015] border-[4px] border-white/15 flex items-center justify-center shadow-2xl">
              <div
                className="w-24 h-24 rounded-full border border-white/15 flex items-center justify-center"
                style={{
                  animation: isPlaying ? 'spin 5s linear infinite' : 'none',
                }}
              >
                <Disc3 className="w-16 h-16 text-white/25" />
                <div className="absolute w-7 h-7 rounded-full bg-violet-400/90 border-2 border-[#0E1015]" />
              </div>
            </div>

            <div className="space-y-1 max-w-full">
              <div className="text-[16px] font-bold tracking-tight truncate px-2">
                {activeTrack.title}
              </div>
              <div className="text-xs text-white/70 truncate">
                {activeTrack.artist} · {activeTrack.durationLabel}
              </div>
              {activeTrack.audioUrl ? (
                <div className="text-[10.5px] text-emerald-300">已绑定音源 · 支持直接播放</div>
              ) : (
                <div className="text-[10.5px] text-white/55">内置白噪音 / 环境音轨</div>
              )}
            </div>

            <div className="flex items-center justify-center gap-4 pt-1">
              <button
                type="button"
                aria-label="上一首"
                onClick={onPrevTrack}
                className="w-11 h-11 rounded-full bg-white/12 hover:bg-white/22 flex items-center justify-center transition-colors"
              >
                <SkipBack className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label={isPlaying ? '暂停' : '播放'}
                onClick={onTogglePlay}
                className="w-14 h-14 rounded-full bg-white text-[#14161D] hover:bg-violet-100 flex items-center justify-center shadow-md transition-colors"
              >
                {isPlaying ? (
                  <Pause className="w-6 h-6 fill-current" />
                ) : (
                  <Play className="w-6 h-6 fill-current ml-0.5" />
                )}
              </button>
              <button
                type="button"
                aria-label="下一首"
                onClick={onNextTrack}
                className="w-11 h-11 rounded-full bg-white/12 hover:bg-white/22 flex items-center justify-center transition-colors"
              >
                <SkipForward className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {/* Add Custom Track Form */}
        {showAdd && (
          <form
            onSubmit={handleCreateTrack}
            className="rounded-2xl bg-white/8 border border-white/15 p-4 space-y-3"
          >
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Music className="w-3.5 h-3.5 text-violet-300" />
              <span>自由添加歌曲到歌单</span>
            </div>

            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="歌曲名称（必填）"
              className="w-full px-3 py-2 text-xs rounded-xl bg-white/10 border border-white/15 text-white placeholder:text-white/45 focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                placeholder="歌手 / 备注"
                className="w-full px-3 py-2 text-xs rounded-xl bg-white/10 border border-white/15 text-white placeholder:text-white/45 focus:outline-none"
              />
              <input
                type="text"
                value={durationLabel}
                onChange={(e) => setDurationLabel(e.target.value)}
                placeholder="时长如 03:45"
                className="w-full px-3 py-2 text-xs rounded-xl bg-white/10 border border-white/15 text-white placeholder:text-white/45 focus:outline-none tabular-nums"
              />
            </div>

            <input
              type="text"
              value={audioUrl}
              onChange={(e) => setAudioUrl(e.target.value)}
              placeholder="可选：粘贴音频直链 URL，或点下方上传本地音频"
              className="w-full px-3 py-2 text-xs rounded-xl bg-white/10 border border-white/15 text-white placeholder:text-white/45 focus:outline-none"
            />

            <label className="w-full h-9 rounded-xl bg-white/10 hover:bg-white/16 border border-dashed border-white/25 text-xs text-white/85 flex items-center justify-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploadNotice || '从手机 / 电脑选取本地音频文件 (.mp3/.wav)'}</span>
              <input
                type="file"
                accept="audio/*"
                onChange={handleAudioFile}
                className="hidden"
              />
            </label>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="flex-1 h-9 rounded-xl border border-white/15 text-xs text-white/75"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={!title.trim()}
                className="flex-1 h-9 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-45 text-white text-xs font-semibold"
              >
                加入播放列表
              </button>
            </div>
          </form>
        )}

        {/* Playlist */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-white/55 px-1">
            全部曲目（{tracks.length}）
          </div>
          {tracks.map((trk, idx) => {
            const isCurrent = trk.id === activeTrack?.id;
            return (
              <div
                key={trk.id}
                className={`rounded-2xl border px-3.5 py-2.5 flex items-center gap-3 transition-colors ${
                  isCurrent
                    ? 'bg-violet-500/20 border-violet-400/50'
                    : 'bg-white/6 border-white/10 hover:bg-white/10'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTrack(trk.id)}
                  className="flex-1 min-w-0 flex items-center gap-3 text-left"
                >
                  <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center text-xs font-bold tabular-nums shrink-0">
                    {isCurrent && isPlaying ? '▶' : idx + 1}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-white truncate">{trk.title}</div>
                    <div className="text-[11px] text-white/60 truncate">
                      {trk.artist} · {trk.durationLabel}
                    </div>
                  </div>
                </button>
                {tracks.length > 1 && (
                  <button
                    type="button"
                    aria-label="删除曲目"
                    onClick={() => onDeleteTrack(trk.id)}
                    className="min-w-[34px] min-h-[34px] flex items-center justify-center text-white/40 hover:text-rose-400 rounded-lg shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
