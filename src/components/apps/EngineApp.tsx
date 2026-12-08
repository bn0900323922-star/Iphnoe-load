import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Eye,
  Download,
  FileCode2,
  Upload,
  RotateCcw,
  Check,
  Volume2,
  Square,
  BellOff,
  Bell,
  Palette,
} from 'lucide-react';
import {
  AppState,
  CharacterCard,
  ChatMessage,
  EngineConfig,
  GeminiVoiceName,
  MemoryItem,
  RpStyle,
  ThinkingPreset,
  UserPersona,
  VoiceBreathLevel,
  VoicePreset,
  WorldbookEntry,
} from '../../types';
import { buildRoleplayPrompt } from '../../utils/promptBuilder';
import { toCustomApiPayload } from '../../utils/apiClient';
import { generateSingleFileHtml } from '../../utils/singleFileExporter';
import { saveProtectedProxyConfig } from '../../utils/storage';
import {
  GEMINI_VOICE_OPTIONS,
  VOICE_BREATH_OPTIONS,
  VOICE_PRESET_OPTIONS,
  defaultVoiceForPreset,
  playLoadJapaneseVoice,
  stopLoadVoice,
} from '../../utils/tts';
import { AppHeader } from '../AppHeader';

interface EngineAppProps {
  timeText: string;
  state: AppState;
  engine: EngineConfig;
  activeCharacter: CharacterCard;
  userPersona: UserPersona;
  worldbook: WorldbookEntry[];
  memories: MemoryItem[];
  messages: ChatMessage[];
  onBack: () => void;
  onSaveEngine: (engine: EngineConfig) => void;
  onImportState: (next: AppState) => void;
  onResetState: () => void;
  disableLoadNotifications?: boolean;
  onToggleDisableLoadNotifications?: () => void;
  autoPlayVoice?: boolean;
  onToggleAutoPlayVoice?: () => void;
  onOpenThemeCustomizer?: () => void;
}

export const EngineApp: React.FC<EngineAppProps> = ({
  timeText,
  state,
  engine,
  activeCharacter,
  userPersona,
  worldbook,
  memories,
  messages,
  onBack,
  onSaveEngine,
  onImportState,
  onResetState,
  disableLoadNotifications = false,
  onToggleDisableLoadNotifications,
  autoPlayVoice = true,
  onToggleAutoPlayVoice,
  onOpenThemeCustomizer,
}) => {
  const [activeTab, setActiveTab] = useState<'engine' | 'backup'>('engine');
  const [showInspector, setShowInspector] = useState(false);
  const [healthState, setHealthState] = useState<'idle' | 'checking' | 'ok' | 'error'>('idle');
  const [healthMessage, setHealthMessage] = useState('');
  const [backupNotice, setBackupNotice] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [auditioning, setAuditioning] = useState(false);

  const apiMode = engine.apiMode === 'custom' ? 'custom' : 'builtin';
  const activeVoicePreset: VoicePreset = engine.voicePreset || 'yandere_whisper';
  const activeVoiceName: GeminiVoiceName =
    engine.voiceName || defaultVoiceForPreset(activeVoicePreset);
  const activeBreathLevel: VoiceBreathLevel = engine.voiceBreathLevel || 'whisper';

  useEffect(() => {
    return () => {
      stopLoadVoice();
    };
  }, []);

  const handleAuditionVoice = () => {
    if (auditioning) {
      stopLoadVoice();
      setAuditioning(false);
      return;
    }
    setAuditioning(true);
    void playLoadJapaneseVoice({
      text: '为什么总是不理我呢……明明说过要一直待在我身边的。',
      japaneseText: 'なんでいつも返事してくれないの……ずっと僕のそばにいてって言ったじゃん。',
      characterName: activeCharacter.name,
      emotion: 'gentle_peek',
      engine,
      onEnd: () => setAuditioning(false),
      onError: () => setAuditioning(false),
    });
  };

  const assembled = useMemo(
    () =>
      buildRoleplayPrompt(
        activeCharacter,
        userPersona,
        worldbook,
        memories,
        messages,
        engine
      ),
    [activeCharacter, userPersona, worldbook, memories, messages, engine]
  );

  const triggerBackupNotice = (msg: string) => {
    setBackupNotice(msg);
    window.setTimeout(() => setBackupNotice(''), 2600);
  };

  const handleTestConnection = async () => {
    setHealthState('checking');
    setHealthMessage('');
    try {
      const res = await fetch('/api/health', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customConfig: toCustomApiPayload(engine),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '连接失败');
      setHealthState(data.configured ? 'ok' : 'error');
      setHealthMessage(
        data.configured
          ? data.mode === 'custom'
            ? `自定义接口已连通 · 模型 ${data.model}`
            : `内置接口已就绪 · 模型 ${data.model}`
          : '服务在线，请确认环境变量或自定义密钥已配置'
      );
    } catch (err) {
      setHealthState('error');
      setHealthMessage(err instanceof Error ? err.message : '无法连接到接口服务');
    }
  };

  const handleDownloadSingleHtml = () => {
    const html = generateSingleFileHtml(state);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'xiaoshouji-offline.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    triggerBackupNotice('已打包生成单文件 xiaoshouji-offline.html');
  };

  const updateEngineSafe = (next: EngineConfig) => {
    saveProtectedProxyConfig(next);
    onSaveEngine(next);
  };

  const handleDownloadMobileConfig = () => {
    const appUrl = window.location.origin;
    const uuid1 = 'F4A89E12-7B34-4D10-A8E1-99201144AA01';
    const uuid2 = 'F4A89E12-7B34-4D10-A8E1-99201144AA02';
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>FullScreen</key>
      <true/>
      <key>IgnoreManifestScope</key>
      <false/>
      <key>IsRemovable</key>
      <true/>
      <key>Label</key>
      <string>Load · 秘密基地</string>
      <key>PayloadDescription</key>
      <string>将 Load 专属小手机全屏添加到 iPhone 主屏幕</string>
      <key>PayloadDisplayName</key>
      <string>Load · 秘密基地</string>
      <key>PayloadIdentifier</key>
      <string>com.load.secretbase.webclip</string>
      <key>PayloadType</key>
      <string>com.apple.webClip.managed</string>
      <key>PayloadUUID</key>
      <string>${uuid2}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>Precomposed</key>
      <true/>
      <key>URL</key>
      <string>${appUrl}</string>
    </dict>
  </array>
  <key>PayloadDisplayName</key>
  <string>Load 专属小手机 (iOS 全屏桌面版)</string>
  <key>PayloadIdentifier</key>
  <string>com.load.secretbase.profile</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${uuid1}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>`;
    const blob = new Blob([xml], { type: 'application/x-apple-aspen-config' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Load-SecretBase-iOS.mobileconfig';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    triggerBackupNotice('已生成 iOS 描述文件，下载后在“设置-已下载描述文件”安装即可全屏使用');
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `xiaoshouji-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    triggerBackupNotice('已导出 JSON 完整存档');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}')) as AppState;
        if (!Array.isArray(parsed.characters) || parsed.characters.length === 0) {
          throw new Error('存档格式不正确');
        }
        onImportState(parsed);
        triggerBackupNotice('存档导入成功，所有角色与记忆已恢复');
      } catch {
        triggerBackupNotice('导入失败：请确认选择的是正确的 JSON 备份文件');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex-1 flex flex-col bg-black text-zinc-100 overflow-hidden">
      <AppHeader timeText={timeText} title="设定" onBack={onBack} />

      <div className="px-4 pt-2.5 pb-2 bg-zinc-950 border-b border-zinc-800 shrink-0">
        <div className="grid grid-cols-2 gap-1.5 bg-zinc-900 border border-zinc-800 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveTab('engine')}
            className={`h-8 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'engine'
                ? 'bg-white text-black shadow-xs'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            核心设定
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className={`h-8 rounded-lg text-xs font-bold transition-colors ${
              activeTab === 'backup'
                ? 'bg-white text-black shadow-xs'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            导出与备份
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 phone-scroll pb-6 bg-black">
        {activeTab === 'engine' ? (
          <>
            {/* Connection & API Switcher */}
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-extrabold text-white">API 设定模式</p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    自由切换系统自带通道或填入你自己的 API
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleTestConnection}
                  className="h-8 px-3 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-extrabold shrink-0 transition-colors"
                >
                  {healthState === 'checking' ? '检测中…' : '测试连通'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setHealthState('idle');
                    setHealthMessage('');
                    updateEngineSafe({ ...engine, apiMode: 'builtin' });
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors ${
                    apiMode === 'builtin'
                      ? 'bg-white text-black border-white'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:bg-zinc-800'
                  }`}
                >
                  系统自带
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHealthState('idle');
                    setHealthMessage('');
                    updateEngineSafe({ ...engine, apiMode: 'custom' });
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors ${
                    apiMode === 'custom'
                      ? 'bg-white text-black border-white'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:bg-zinc-800'
                  }`}
                >
                  自定义 API
                </button>
              </div>

              {apiMode === 'custom' ? (
                <div className="space-y-2.5 pt-2 border-t border-zinc-800">
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                      接口地址（OpenAI 兼容 Base URL 或留空走 Gemini 官方）
                    </label>
                    <input
                      type="text"
                      value={engine.customApiUrl || ''}
                      onChange={(e) => updateEngineSafe({ ...engine, customApiUrl: e.target.value })}
                      placeholder="例如 https://api.openai.com/v1"
                      className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                      API Key
                    </label>
                    <input
                      type="password"
                      value={engine.customApiKey || ''}
                      onChange={(e) => updateEngineSafe({ ...engine, customApiKey: e.target.value })}
                      placeholder="sk-... 或 AIza..."
                      className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-400 mb-1">
                      模型名称（Model）
                    </label>
                    <input
                      type="text"
                      value={engine.customModel || ''}
                      onChange={(e) => updateEngineSafe({ ...engine, customModel: e.target.value })}
                      placeholder="例如 gpt-4o-mini / deepseek-chat / gemini-2.5-flash"
                      className="w-full px-3 py-2 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none"
                    />
                  </div>
                  <p className="text-[11px] text-emerald-300 bg-emerald-950/50 border border-emerald-800/60 rounded-lg px-2.5 py-1.5">
                    已开启独立持久化保护：离开当前页、刷新或重置数据均不会清除您填入的 API 转接口与密钥。
                  </p>
                </div>
              ) : (
                <p className="text-[11px] text-zinc-400">
                  当前使用系统默认内置推理通道，开箱即用，支持语音转写与实时画面识别。
                </p>
              )}

              {healthMessage && (
                <div
                  className={`text-xs flex items-center gap-1.5 px-3 py-2 rounded-xl border ${
                    healthState === 'ok'
                      ? 'bg-emerald-950/50 text-emerald-300 border-emerald-800/60'
                      : 'bg-amber-950/50 text-amber-300 border-amber-800/60'
                  }`}
                >
                  {healthState === 'ok' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{healthMessage}</span>
                </div>
              )}
            </div>

            {/* Context & RP Assembly Controls */}
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-zinc-400 mb-1.5">
                  思考深度（入戏细腻度）
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['LOW', 'MEDIUM', 'HIGH'] as ThinkingPreset[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => updateEngineSafe({ ...engine, thinkingLevel: lvl })}
                      className={`py-2 text-xs font-bold rounded-xl border transition-colors ${
                        engine.thinkingLevel === lvl
                          ? 'bg-white text-black border-white'
                          : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:bg-zinc-800'
                      }`}
                    >
                      {lvl === 'LOW' ? '快速响应' : lvl === 'MEDIUM' ? '均衡入戏' : '深度推演'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-400 mb-1.5">
                  语C 回复风格
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'wechat_casual', label: '纯对话无动作' },
                      { id: 'hybrid_action', label: '极简神态' },
                      { id: 'literary_rp', label: '文字RP描写' },
                    ] as Array<{ id: RpStyle; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateEngineSafe({ ...engine, rpStyle: opt.id })}
                      className={`py-2 px-1 text-xs font-bold rounded-xl border transition-colors ${
                        engine.rpStyle === opt.id
                          ? 'bg-white text-black border-white'
                          : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:bg-zinc-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <div>
                  <p className="text-sm font-bold text-white">微信多气泡分段发送</p>
                  <p className="text-xs text-zinc-400">像真人一样连续发出 1~2 条短气泡</p>
                </div>
                <button
                  type="button"
                  onClick={() => updateEngineSafe({ ...engine, splitBubbles: !engine.splitBubbles })}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors ${
                    engine.splitBubbles
                      ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                  }`}
                >
                  {engine.splitBubbles ? '已开启' : '已关闭'}
                </button>
              </div>

              {onToggleDisableLoadNotifications && (
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-800">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white flex items-center gap-1.5">
                      {disableLoadNotifications ? (
                        <BellOff className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      ) : (
                        <Bell className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      )}
                      <span>Load 消息弹窗通知</span>
                    </p>
                    <p className="text-xs text-zinc-400">
                      关闭后不再收到 Load 的消息通知，但 {activeCharacter.name} 会察觉你关掉了通知
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleDisableLoadNotifications}
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors shrink-0 ${
                      disableLoadNotifications
                        ? 'bg-rose-950/60 text-rose-300 border-rose-700/60'
                        : 'bg-emerald-950/60 text-emerald-300 border-emerald-700/60'
                    }`}
                  >
                    {disableLoadNotifications ? '已关闭通知' : '已开启'}
                  </button>
                </div>
              )}

              {onOpenThemeCustomizer && (
                <div className="pt-2 border-t border-zinc-800">
                  <button
                    type="button"
                    onClick={onOpenThemeCustomizer}
                    className="w-full h-10 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 flex items-center justify-center gap-1.5"
                  >
                    <Palette className="w-3.5 h-3.5" />
                    <span>自由装扮：自定义 App 图标 / 桌布 / 聊天背景</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-bold text-zinc-400 mb-1">
                    携带历史消息条数
                  </label>
                  <input
                    type="number"
                    min={4}
                    max={80}
                    value={engine.historyLimit}
                    onChange={(e) =>
                      updateEngineSafe({ ...engine, historyLimit: Number(e.target.value) || 20 })
                    }
                    className="w-full px-3 py-2 text-sm bg-zinc-900 border border-zinc-800 rounded-xl text-white tabular-nums focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-zinc-400 mb-1">
                    世界书扫描深度
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={engine.worldbookScanDepth}
                    onChange={(e) =>
                      updateEngineSafe({ ...engine, worldbookScanDepth: Number(e.target.value) || 6 })
                    }
                    className="w-full px-3 py-2 text-sm bg-zinc-900 border border-zinc-800 rounded-xl text-white tabular-nums focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-400 mb-1">
                  附加全局指令（Prompt 末尾微调）
                </label>
                <textarea
                  rows={2}
                  value={engine.customSystemTail}
                  onChange={(e) => updateEngineSafe({ ...engine, customSystemTail: e.target.value })}
                  placeholder="可选：补充当前氛围或语言习惯要求…"
                  className="w-full px-3 py-2 text-sm bg-zinc-900 border border-zinc-800 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Japanese Voice & Whisper Timbre Settings */}
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-extrabold text-white">角色日语声线与气声</p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    已预先调校：贴耳气声病娇青年音（微信、陪伴房、通话通用）
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAuditionVoice}
                  className={`h-8 px-3 rounded-xl text-xs font-extrabold shrink-0 flex items-center gap-1.5 transition-colors ${
                    auditioning
                      ? 'bg-violet-600 text-white'
                      : 'bg-white hover:bg-zinc-200 text-black'
                  }`}
                >
                  {auditioning ? (
                    <>
                      <Square className="w-3 h-3 fill-current" />
                      <span>停止试听</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>试听声线</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800">
                <span className="text-[11px] font-bold text-zinc-200 truncate">
                  当前配置：
                  {VOICE_PRESET_OPTIONS.find((v) => v.id === activeVoicePreset)?.label} ·{' '}
                  {activeVoiceName} ·{' '}
                  {VOICE_BREATH_OPTIONS.find((b) => b.id === activeBreathLevel)?.label}
                </span>
                {(activeVoicePreset !== 'yandere_whisper' ||
                  activeVoiceName !== 'Puck' ||
                  activeBreathLevel !== 'whisper') && (
                  <button
                    type="button"
                    onClick={() => {
                      stopLoadVoice();
                      setAuditioning(false);
                      updateEngineSafe({
                        ...engine,
                        voicePreset: 'yandere_whisper',
                        voiceName: 'Puck',
                        voiceBreathLevel: 'whisper',
                      });
                    }}
                    className="text-[11px] font-bold text-violet-400 hover:text-violet-300 shrink-0"
                  >
                    恢复推荐预设
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-400 mb-1.5">
                  声线气质预设（6 种风格）
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {VOICE_PRESET_OPTIONS.map((preset) => {
                    const selected = activeVoicePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          stopLoadVoice();
                          setAuditioning(false);
                          updateEngineSafe({
                            ...engine,
                            voicePreset: preset.id,
                            voiceName: defaultVoiceForPreset(preset.id),
                          });
                        }}
                        className={`py-2 px-1 text-xs font-bold rounded-xl border transition-colors truncate ${
                          selected
                            ? 'bg-white text-black border-white'
                            : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:bg-zinc-800'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-400 mb-1.5">
                  气声强度调节（ASMR 呼吸与贴耳度）
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {VOICE_BREATH_OPTIONS.map((b) => {
                    const selected = activeBreathLevel === b.id;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          stopLoadVoice();
                          setAuditioning(false);
                          updateEngineSafe({ ...engine, voiceBreathLevel: b.id });
                        }}
                        className={`py-2 px-1 rounded-xl border text-center transition-colors ${
                          selected
                            ? 'bg-white text-black border-white'
                            : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:bg-zinc-800'
                        }`}
                      >
                        <div className="text-[11px] font-bold truncate">{b.label}</div>
                        <div
                          className={`text-[9.5px] mt-0.5 truncate ${
                            selected ? 'text-black/70' : 'text-zinc-500'
                          }`}
                        >
                          {b.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-zinc-400 mb-1.5">
                  底层声库微调（8 款原声自由搭配）
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {GEMINI_VOICE_OPTIONS.map((v) => {
                    const selected = activeVoiceName === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          stopLoadVoice();
                          setAuditioning(false);
                          updateEngineSafe({ ...engine, voiceName: v.id });
                        }}
                        className={`py-1.5 px-1 text-[11px] font-bold rounded-xl border transition-colors truncate ${
                          selected
                            ? 'bg-white text-black border-white'
                            : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:bg-zinc-800'
                        }`}
                      >
                        {v.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {onToggleAutoPlayVoice && (
                <div className="pt-2 border-t border-zinc-800 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-white">自动播放日语语音</p>
                    <p className="text-[11px] text-zinc-400">
                      通话与陪伴互动时自动出声并与字幕同步
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleAutoPlayVoice}
                    className={`h-8 px-3 rounded-xl text-xs font-bold border transition-colors shrink-0 ${
                      autoPlayVoice
                        ? 'bg-white text-black border-white'
                        : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                    }`}
                  >
                    {autoPlayVoice ? '已开启' : '已静音'}
                  </button>
                </div>
              )}
            </div>

            {/* Live Context Prompt Inspector */}
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-extrabold text-white">上下文装配预览</p>
                  <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                    命中世界书 {assembled.triggeredEntries.length} 条 · 激活记忆{' '}
                    {assembled.activeMemories.length} 条 · 约 {assembled.estimatedChars} 字
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInspector(!showInspector)}
                  className="h-9 px-3 rounded-xl border border-zinc-700 text-xs font-bold text-zinc-300 hover:bg-zinc-900 flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{showInspector ? '收起' : '查看全文'}</span>
                </button>
              </div>

              {showInspector && (
                <pre className="mt-2 p-3 bg-zinc-900 border border-zinc-800 text-zinc-300 text-[11px] leading-relaxed rounded-xl overflow-x-auto whitespace-pre-wrap font-mono max-h-72 overflow-y-auto">
                  {assembled.systemInstruction}
                </pre>
              )}
            </div>
          </>
        ) : (
          <>
            {backupNotice && (
              <div className="text-xs font-bold text-emerald-300 bg-emerald-950/50 border border-emerald-800/60 rounded-xl px-3 py-2 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>{backupNotice}</span>
              </div>
            )}

            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-zinc-900 text-white border border-zinc-800 flex items-center justify-center shrink-0">
                  <FileCode2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-white">
                    导出单文件小手机（.html）
                  </h2>
                  <p className="text-xs text-zinc-400 leading-relaxed mt-1">
                    把当前所有角色人设卡、世界书、长期记忆、聊天记录、壁纸和界面打包成单个 HTML 文件，存进手机本地即可离线打开。
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDownloadSingleHtml}
                className="w-full h-11 rounded-xl bg-white hover:bg-zinc-200 text-black text-sm font-extrabold flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>下载单文件小手机 (.html)</span>
              </button>
            </div>

            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 space-y-2.5">
              <h2 className="text-sm font-extrabold text-white">iPhone 桌面 App 安装（PWA / 描述文件）</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                真机可直接在 Safari 点「分享 → 添加到主屏幕」或安装下方 iOS 描述文件全屏运行。真正的编译签名 `.ipa` 安装包需在 macOS + Xcode 环境用 Capacitor 打包构建。
              </p>
              <button
                type="button"
                onClick={handleDownloadMobileConfig}
                className="w-full h-10 rounded-xl border border-zinc-700 text-white hover:bg-zinc-900 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>下载 iOS 全屏描述文件 (.mobileconfig)</span>
              </button>
            </div>

            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <h2 className="text-sm font-extrabold text-white">本地数据存档</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                所有对话、事件、记忆都会持久保留在本机浏览器和 IndexedDB 中，刷新或关闭网页均不会丢失。建议更换设备前导出 JSON 备份。
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="h-10 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-bold text-zinc-200 flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>导出 JSON</span>
                </button>

                <label className="h-10 rounded-xl border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-xs font-bold text-zinc-200 flex items-center justify-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>导入存档</span>
                  <input
                    type="file"
                    accept="application/json"
                    onChange={handleImportJson}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 space-y-2.5">
              <h2 className="text-sm font-extrabold text-white">恢复初始数据</h2>
              {confirmReset ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="flex-1 h-10 rounded-xl border border-zinc-800 text-xs font-bold text-zinc-400"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetState();
                      setConfirmReset(false);
                      triggerBackupNotice('已恢复初始角色与预设数据');
                    }}
                    className="flex-1 h-10 rounded-xl bg-rose-600 text-white text-xs font-bold"
                  >
                    确认清空并重置
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="w-full h-10 rounded-xl border border-rose-800/70 text-rose-400 hover:bg-rose-950/40 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>重置所有本地数据</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
