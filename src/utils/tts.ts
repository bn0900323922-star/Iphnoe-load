import {
  EngineConfig,
  GeminiVoiceName,
  LoadEmotion,
  VoiceBreathLevel,
  VoicePreset,
} from '../types';
import { toCustomApiPayload } from './apiClient';

export type VoiceProfile = 'call' | 'companion' | 'desk_pet' | 'wechat';

export const VOICE_PRESET_OPTIONS: Array<{
  id: VoicePreset;
  label: string;
  defaultVoice: GeminiVoiceName;
}> = [
  { id: 'yandere_whisper', label: '贴耳病娇青年', defaultVoice: 'Puck' },
  { id: 'soft_youth', label: '清冷温柔少年', defaultVoice: 'Zephyr' },
  { id: 'husky_low', label: '低沉微哑偏执', defaultVoice: 'Fenrir' },
  { id: 'lazy_teasing', label: '慵懒坏笑学长', defaultVoice: 'Orus' },
  { id: 'fragile_clingy', label: '脆弱委屈粘人', defaultVoice: 'Aoede' },
  { id: 'cold_commanding', label: '冷冽强势压迫', defaultVoice: 'Charon' },
];

export const GEMINI_VOICE_OPTIONS: Array<{ id: GeminiVoiceName; label: string }> = [
  { id: 'Puck', label: 'Puck·青年' },
  { id: 'Fenrir', label: 'Fenrir·微哑' },
  { id: 'Charon', label: 'Charon·深沉' },
  { id: 'Orus', label: 'Orus·沉稳' },
  { id: 'Zephyr', label: 'Zephyr·轻柔' },
  { id: 'Kore', label: 'Kore·偏清' },
  { id: 'Aoede', label: 'Aoede·温润' },
  { id: 'Leda', label: 'Leda·清亮' },
];

export const VOICE_BREATH_OPTIONS: Array<{
  id: VoiceBreathLevel;
  label: string;
  desc: string;
}> = [
  { id: 'off', label: '清晰无气声', desc: '干净吐字' },
  { id: 'soft', label: '轻柔气声', desc: '微弱换气' },
  { id: 'medium', label: '标准气声', desc: '自然低语' },
  { id: 'whisper', label: '浓密贴耳气声', desc: 'ASMR 贴耳感' },
];

export function defaultVoiceForPreset(preset: VoicePreset): GeminiVoiceName {
  return VOICE_PRESET_OPTIONS.find((v) => v.id === preset)?.defaultVoice || 'Puck';
}

interface CachedTtsAudio {
  audioBase64?: string;
  mimeType?: string;
  audioUnavailable?: boolean;
  japaneseText: string;
}

const ttsMemoryCache = new Map<string, CachedTtsAudio>();
let activeAudioEl: HTMLAudioElement | null = null;
let activeRafId = 0;
let activePlayToken = 0;

function cancelProgressRaf() {
  if (activeRafId) {
    cancelAnimationFrame(activeRafId);
    activeRafId = 0;
  }
}

function pickMaleJapaneseVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const jaVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('ja'));
  if (jaVoices.length === 0) return null;

  const preferredMale = jaVoices.find(
    (v) =>
      /(keita|takumi|daichi|otoya|ichiro|hattori|kenji|male|男)/i.test(v.name) &&
      !/(kyoko|nanami|haruka|ayumi|sayaka|female|女)/i.test(v.name)
  );
  if (preferredMale) return preferredMale;

  const nonFemale = jaVoices.find(
    (v) => !/(kyoko|o-ren|nanami|haruka|ayumi|sayaka|female|女)/i.test(v.name)
  );
  return nonFemale || jaVoices[0] || null;
}

function speakViaJapaneseFallback(params: {
  jaText: string;
  voiceMode?: 'speech' | 'singing' | 'recording';
  voiceProfile?: VoiceProfile;
  voicePreset?: VoicePreset;
  voiceBreathLevel?: VoiceBreathLevel;
  token: number;
  onStart?: (ja: string, durationSec?: number) => void;
  onProgress?: (ratio: number) => void;
  onEnd?: () => void;
}): Promise<boolean> {
  return new Promise((resolve) => {
    const estDurationSec = Math.max(1.2, params.jaText.length * 0.16);
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      params.onStart?.(params.jaText, estDurationSec);
      params.onProgress?.(1);
      params.onEnd?.();
      resolve(false);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(params.jaText);
      utter.lang = 'ja-JP';
      const chosenVoice = pickMaleJapaneseVoice();
      if (chosenVoice) utter.voice = chosenVoice;
      const profilePitchDelta = params.voiceProfile === 'desk_pet' ? 0.14 : 0;
      const basePitch =
        (params.voicePreset === 'husky_low' || params.voicePreset === 'cold_commanding'
          ? 0.84
          : params.voicePreset === 'fragile_clingy'
          ? 1.02
          : params.voicePreset === 'lazy_teasing'
          ? 0.91
          : 0.96) + profilePitchDelta;
      utter.pitch = Math.min(
        1.25,
        Math.max(0.75, params.voiceMode === 'singing' ? basePitch + 0.04 : basePitch)
      );
      const breathRateAdj =
        params.voiceBreathLevel === 'whisper'
          ? -0.05
          : params.voiceBreathLevel === 'medium'
          ? -0.02
          : 0;
      const profileRateDelta = params.voiceProfile === 'desk_pet' ? 0.11 : 0;
      utter.rate = Math.min(
        1.15,
        Math.max(
          0.74,
          (params.voiceMode === 'singing'
            ? 0.85
            : params.voicePreset === 'lazy_teasing'
            ? 0.86
            : params.voicePreset === 'cold_commanding'
            ? 0.92
            : 0.9) +
            breathRateAdj +
            profileRateDelta
        )
      );
      utter.volume = params.voiceBreathLevel === 'whisper' ? 0.86 : 0.95;

      let started = false;
      let finished = false;
      let startAtMs = 0;

      const tickProgress = () => {
        if (finished || params.token !== activePlayToken) return;
        const elapsed = (performance.now() - startAtMs) / 1000;
        const ratio = Math.min(0.96, Math.max(0.08, elapsed / estDurationSec));
        params.onProgress?.(ratio);
        activeRafId = requestAnimationFrame(tickProgress);
      };

      const finish = () => {
        if (finished) return;
        finished = true;
        cancelProgressRaf();
        if (params.token === activePlayToken) {
          params.onProgress?.(1);
          params.onEnd?.();
        }
      };

      const notifyStart = () => {
        if (started) return;
        started = true;
        startAtMs = performance.now();
        if (params.token === activePlayToken) {
          params.onStart?.(params.jaText, estDurationSec);
          params.onProgress?.(0.08);
          cancelProgressRaf();
          activeRafId = requestAnimationFrame(tickProgress);
        }
        resolve(true);
      };

      const guardTimer = window.setTimeout(() => {
        notifyStart();
      }, 420);

      utter.onstart = () => {
        window.clearTimeout(guardTimer);
        notifyStart();
      };
      utter.onboundary = (ev) => {
        if (!started || finished || params.token !== activePlayToken) return;
        if (typeof ev.charIndex === 'number' && params.jaText.length > 0) {
          const r = Math.min(0.98, Math.max(0.08, (ev.charIndex + 2) / params.jaText.length));
          params.onProgress?.(r);
        }
      };
      utter.onend = () => {
        window.clearTimeout(guardTimer);
        notifyStart();
        finish();
      };
      utter.onerror = () => {
        window.clearTimeout(guardTimer);
        notifyStart();
        finish();
      };

      window.speechSynthesis.speak(utter);
    } catch {
      params.onStart?.(params.jaText, estDurationSec);
      params.onProgress?.(1);
      params.onEnd?.();
      resolve(false);
    }
  });
}

export function stopLoadVoice(): void {
  activePlayToken += 1;
  cancelProgressRaf();
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // ignore pause errors
    }
    activeAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export async function playLoadJapaneseVoice(params: {
  text: string;
  japaneseText?: string;
  voiceMode?: 'speech' | 'singing' | 'recording';
  voiceProfile?: VoiceProfile;
  characterName?: string;
  emotion?: LoadEmotion | string;
  engine?: EngineConfig;
  onStart?: (japaneseText: string, durationSec?: number) => void;
  onProgress?: (ratio: number) => void;
  onEnd?: () => void;
  onError?: (msg: string) => void;
}): Promise<{ played: boolean; japaneseText: string }> {
  const cleanText = String(params.text || params.japaneseText || '').trim();
  if (!cleanText) {
    return { played: false, japaneseText: '' };
  }

  const token = ++activePlayToken;
  cancelProgressRaf();
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.src = '';
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  const modeKey = params.voiceMode || 'speech';
  const profile: VoiceProfile = params.voiceProfile || 'call';
  const configuredPreset: VoicePreset = params.engine?.voicePreset || 'yandere_whisper';
  const configuredVoice = params.engine?.voiceName || defaultVoiceForPreset(configuredPreset);
  const configuredBreath: VoiceBreathLevel = params.engine?.voiceBreathLevel || 'whisper';

  // Desk pet uses a lighter chibi timbre; Call, Companion, and WeChat share the unified configured voice
  let voicePreset: VoicePreset = configuredPreset;
  let voiceName: GeminiVoiceName = configuredVoice;
  let voiceBreathLevel: VoiceBreathLevel = configuredBreath;

  if (profile === 'desk_pet') {
    voicePreset = 'soft_youth';
    voiceName = configuredVoice === 'Zephyr' ? 'Aoede' : 'Zephyr';
    voiceBreathLevel = 'off';
  }

  const cacheKey = `${profile}::${voicePreset}::${voiceName}::${voiceBreathLevel}::${modeKey}::${params.emotion || 'gentle_peek'}::${params.japaneseText || cleanText}`;

  let resolvedJa = String(params.japaneseText || '').trim();

  try {
    let cached = ttsMemoryCache.get(cacheKey);
    if (!cached) {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanText,
          japaneseText: params.japaneseText || undefined,
          voiceMode: modeKey,
          voiceProfile: profile,
          voicePreset,
          voiceName,
          voiceBreathLevel,
          emotion: params.emotion || 'gentle_peek',
          characterName: params.characterName || 'Load',
          customConfig: params.engine ? toCustomApiPayload(params.engine) : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.japaneseText) {
        resolvedJa = String(data.japaneseText).trim();
      }
      if (!res.ok) {
        throw new Error(data?.error || '语音合成暂不可用');
      }
      cached = {
        audioBase64: data?.audioBase64 ? String(data.audioBase64) : undefined,
        mimeType: data?.mimeType ? String(data.mimeType) : 'audio/wav',
        audioUnavailable: Boolean(data?.audioUnavailable || !data?.audioBase64),
        japaneseText: resolvedJa || cleanText,
      };
      if (ttsMemoryCache.size > 40) {
        const firstKey = ttsMemoryCache.keys().next().value;
        if (firstKey) ttsMemoryCache.delete(firstKey);
      }
      ttsMemoryCache.set(cacheKey, cached);
    }

    if (token !== activePlayToken) {
      return { played: false, japaneseText: cached.japaneseText };
    }
    resolvedJa = cached.japaneseText || resolvedJa || cleanText;

    if (cached.audioBase64 && !cached.audioUnavailable) {
      const audio = new Audio(`data:${cached.mimeType || 'audio/wav'};base64,${cached.audioBase64}`);
      if (modeKey !== 'singing') {
        audio.playbackRate =
          profile === 'desk_pet'
            ? 1.08
            : voicePreset === 'yandere_whisper'
            ? 0.96
            : 0.98;
      }
      activeAudioEl = audio;

      let startNotified = false;
      let playbackStartedAt = 0;

      const pumpAudioProgress = () => {
        if (token !== activePlayToken || activeAudioEl !== audio || audio.paused || audio.ended) {
          return;
        }
        const dur =
          Number.isFinite(audio.duration) && audio.duration > 0.2
            ? audio.duration / (audio.playbackRate || 1)
            : Math.max(1.5, resolvedJa.length * 0.16);
        const cur =
          Number.isFinite(audio.currentTime) && audio.currentTime > 0
            ? audio.currentTime / (audio.playbackRate || 1)
            : (performance.now() - playbackStartedAt) / 1000;
        const ratio = Math.min(0.99, Math.max(0.06, cur / Math.max(0.4, dur)));
        params.onProgress?.(ratio);
        activeRafId = requestAnimationFrame(pumpAudioProgress);
      };

      const fireStart = () => {
        if (startNotified) return;
        startNotified = true;
        playbackStartedAt = performance.now();
        if (token === activePlayToken) {
          const dur =
            Number.isFinite(audio.duration) && audio.duration > 0.2
              ? audio.duration / (audio.playbackRate || 1)
              : undefined;
          params.onStart?.(resolvedJa, dur);
          params.onProgress?.(0.06);
          cancelProgressRaf();
          activeRafId = requestAnimationFrame(pumpAudioProgress);
        }
      };

      audio.onplaying = () => {
        fireStart();
      };
      audio.onended = () => {
        cancelProgressRaf();
        if (activeAudioEl === audio) activeAudioEl = null;
        if (token === activePlayToken) {
          params.onProgress?.(1);
          params.onEnd?.();
        }
      };
      audio.onerror = () => {
        cancelProgressRaf();
        if (activeAudioEl === audio) activeAudioEl = null;
        if (token === activePlayToken) {
          void speakViaJapaneseFallback({
            jaText: resolvedJa,
            voiceMode: modeKey,
            voiceProfile: profile,
            voicePreset,
            voiceBreathLevel,
            token,
            onStart: params.onStart,
            onProgress: params.onProgress,
            onEnd: params.onEnd,
          });
        }
      };

      try {
        await audio.play();
        if (!audio.paused) {
          fireStart();
        }
        return { played: true, japaneseText: resolvedJa };
      } catch {
        cancelProgressRaf();
        if (activeAudioEl === audio) activeAudioEl = null;
      }
    }

    const ok = await speakViaJapaneseFallback({
      jaText: resolvedJa,
      voiceMode: modeKey,
      voiceProfile: profile,
      voicePreset,
      voiceBreathLevel,
      token,
      onStart: params.onStart,
      onProgress: params.onProgress,
      onEnd: params.onEnd,
    });
    return { played: ok, japaneseText: resolvedJa };
  } catch (err) {
    if (token !== activePlayToken) {
      return { played: false, japaneseText: resolvedJa };
    }
    const fallbackJa = resolvedJa || cleanText;
    const ok = await speakViaJapaneseFallback({
      jaText: fallbackJa,
      voiceMode: modeKey,
      voiceProfile: profile,
      voicePreset,
      voiceBreathLevel,
      token,
      onStart: params.onStart,
      onProgress: params.onProgress,
      onEnd: params.onEnd,
    });
    if (!ok) {
      params.onError?.(err instanceof Error ? err.message : '语音播放失败');
    }
    return { played: ok, japaneseText: fallbackJa };
  }
}
