import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CompanionDecor, CompanionOutfit, LoadAction, LoadEmotion } from '../../types';

export type TouchInteractionZone = 'pet_head' | 'poke_cheek' | 'caught_peek' | 'touch_outfit';
type SelfActivity = 'attentive' | 'reading' | 'window_gaze';

interface OutfitCalibration {
  id: CompanionOutfit;
  label: string;
  src: string;
  aspectRatio: number;
  leftEye: { x: number; y: number };
  rightEye: { x: number; y: number };
  mouth: { x: number; y: number; w: number; angle: number };
  skinLipHex: string;
  hasNativeSmile: boolean;
}

export const OUTFIT_CONFIG: Record<CompanionOutfit, OutfitCalibration> = {
  casual: {
    id: 'casual',
    label: '宽松服',
    src: '/assets/sprites/load_casual.png',
    aspectRatio: 1170 / 2102,
    leftEye: { x: 44.23, y: 15.7 },
    rightEye: { x: 54.66, y: 14.77 },
    mouth: { x: 50.45, y: 20.54, w: 3.45, angle: -4.5 },
    skinLipHex: '#F1EDE5',
    hasNativeSmile: false,
  },
  uniform: {
    id: 'uniform',
    label: '校服',
    src: '/assets/sprites/load_uniform.png',
    aspectRatio: 1174 / 2148,
    leftEye: { x: 44.21, y: 16.9 },
    rightEye: { x: 54.73, y: 16.01 },
    mouth: { x: 50.55, y: 21.56, w: 3.55, angle: -4.5 },
    skinLipHex: '#EFECE3',
    hasNativeSmile: false,
  },
  outing: {
    id: 'outing',
    label: '出门服',
    src: '/assets/sprites/load_outing.png',
    aspectRatio: 1180 / 2133,
    leftEye: { x: 44.07, y: 16.13 },
    rightEye: { x: 54.53, y: 15.24 },
    mouth: { x: 50.3, y: 20.6, w: 4.3, angle: -5.2 },
    skinLipHex: '#EFEBE3',
    hasNativeSmile: true,
  },
};

export const DECOR_OPTIONS: Array<{ id: CompanionDecor; label: string }> = [
  { id: 'home_kt1', label: '空盒子 · 客厅' },
  { id: 'street_dusk', label: '空盒子 · 雨后街道' },
  { id: 'bedroom_quiet', label: '空盒子 · 暮色卧室' },
  { id: 'rooftop_corridor', label: '空盒子 · 学园走廊' },
];

export function normalizeCompanionDecor(decor?: CompanionDecor): CompanionDecor {
  switch (decor) {
    case 'street_dusk':
    case 'night_kt1':
      return 'street_dusk';
    case 'bedroom_quiet':
    case 'student_desk':
      return 'bedroom_quiet';
    case 'rooftop_corridor':
    case 'minimal':
      return 'rooftop_corridor';
    case 'home_kt1':
    case 'window_tea':
    default:
      return 'home_kt1';
  }
}

const DECOR_IMAGE_MAP: Record<'home_kt1' | 'street_dusk' | 'bedroom_quiet' | 'rooftop_corridor', string> = {
  home_kt1: '/src/assets/images/emptybox_home_kt1_1796621336561.jpg',
  street_dusk: '/src/assets/images/emptybox_street_dusk_1796621336324.jpg',
  bedroom_quiet: '/src/assets/images/emptybox_bedroom_quiet_1796621336088.jpg',
  rooftop_corridor: '/src/assets/images/emptybox_rooftop_corridor_1796621337009.jpg',
};

interface LoadLive2DStageProps {
  outfit: CompanionOutfit;
  decor: CompanionDecor;
  emotion: LoadEmotion;
  action: LoadAction;
  actionSeq: number;
  isTypingByUser: boolean;
  isCharacterSpeaking: boolean;
  characterName: string;
  cameraMonitorEnabled?: boolean;
  onCameraSnapshot?: (base64Jpeg: string) => void;
  onInteract: (zone: TouchInteractionZone) => void;
}

const DecoratedBackdrop: React.FC<{ decor: CompanionDecor }> = ({ decor }) => {
  const normalized = normalizeCompanionDecor(decor) as
    | 'home_kt1'
    | 'street_dusk'
    | 'bedroom_quiet'
    | 'rooftop_corridor';
  const imgSrc = DECOR_IMAGE_MAP[normalized] || DECOR_IMAGE_MAP.home_kt1;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden bg-[#ECEEF2]">
      <img
        src={imgSrc}
        alt=""
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover object-center scale-[1.02]"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/25" />
    </div>
  );
};

export const LoadLive2DStage: React.FC<LoadLive2DStageProps> = ({
  outfit,
  decor,
  emotion,
  action,
  actionSeq,
  isTypingByUser,
  isCharacterSpeaking,
  characterName,
  cameraMonitorEnabled = false,
  onCameraSnapshot,
  onInteract,
}) => {
  const cal = OUTFIT_CONFIG[outfit];

  const bodyRigRef = useRef<HTMLDivElement>(null);
  const headAnchorRef = useRef<HTMLDivElement>(null);

  const [localEmotionOverride, setLocalEmotionOverride] = useState<LoadEmotion | null>(null);
  const [selfActivity, setSelfActivity] = useState<SelfActivity>('attentive');
  const [showPatWarmth, setShowPatWarmth] = useState(false);
  const [touchWave, setTouchWave] = useState<{ x: number; y: number; id: number } | null>(null);

  useLayoutEffect(() => {
    if (bodyRigRef.current) {
      bodyRigRef.current.style.transform = 'translate3d(-12px, 0px, 0) rotate(0deg) scale(1)';
    }
  }, []);

  // Preload 3 clean reference sprites
  useEffect(() => {
    (Object.values(OUTFIT_CONFIG) as OutfitCalibration[]).forEach((item) => {
      const img = new Image();
      img.src = item.src;
    });
  }, []);

  const phys = useRef({
    pointerX: 0,
    pointerY: 0,
    camGazeX: 0,
    camGazeY: 0,
    camActive: false,
    glanceDownOffset: 0,
    smoothGazeX: 0,
    smoothGazeY: 0,
    smoothX: 0,
    smoothY: 0,
    curX: -12,
    curY: 0,
    curTilt: 0,
    curScale: 1,
    prevTimeMs: 0,
    targetDipY: 0,
    targetTilt: 0,
    targetPushX: 0,
    lastUserActivityAt: Date.now(),
    isPetting: false,
    petZone: null as TouchInteractionZone | null,
    currentAction: 'none' as LoadAction,
    actionStartMs: 0,
    isSpeaking: false,
    activeEmotion: 'gentle_peek' as LoadEmotion,
    selfActivity: 'attentive' as SelfActivity,
    isTyping: false,
  });

  const activeEmotion: LoadEmotion = localEmotionOverride || emotion;
  phys.current.activeEmotion = activeEmotion;
  phys.current.selfActivity = selfActivity;
  phys.current.isTyping = isTypingByUser;

  const onSnapshotRef = useRef(onCameraSnapshot);
  onSnapshotRef.current = onCameraSnapshot;

  // Live Camera Sight Tracking & Optional Monitoring (ONLY active when cameraMonitorEnabled is true)
  useEffect(() => {
    if (!cameraMonitorEnabled) {
      phys.current.camActive = false;
      phys.current.camGazeX = 0;
      phys.current.camGazeY = 0;
      return;
    }

    let cancelled = false;
    let activeStream: MediaStream | null = null;
    let pollTimer: number | null = null;
    let lastSnapAt = 0;

    const startCameraTracking = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 320, height: 240, facingMode: 'user' },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        activeStream = stream;
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.srcObject = stream;
        await video.play().catch(() => {});

        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 24;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        const snapCanvas = document.createElement('canvas');
        snapCanvas.width = 320;
        snapCanvas.height = 240;
        const snapCtx = snapCanvas.getContext('2d');

        phys.current.camActive = true;
        pollTimer = window.setInterval(() => {
          if (cancelled || video.readyState < 2) return;
          ctx.drawImage(video, 0, 0, 32, 24);
          const data = ctx.getImageData(0, 0, 32, 24).data;
          let sumX = 0;
          let sumY = 0;
          let totalW = 0;
          for (let y = 0; y < 24; y++) {
            for (let x = 0; x < 32; x++) {
              const i = (y * 32 + x) * 4;
              const r = data[i];
              const g = data[i + 1];
              const b = data[i + 2];
              const lum = 0.299 * r + 0.587 * g + 0.114 * b;
              const skinScore = r > g && g > b * 0.85 ? 1.5 : 1.0;
              const w = lum > 65 ? (lum / 255) * skinScore : 0;
              if (w > 0) {
                sumX += x * w;
                sumY += y * w;
                totalW += w;
              }
            }
          }
          if (totalW > 10) {
            const cx = sumX / totalW;
            const cy = sumY / totalW;
            const nx = Math.max(-1, Math.min(1, (16 - cx) / 10));
            const ny = Math.max(-1, Math.min(1, (cy - 12) / 8));
            phys.current.camGazeX = nx;
            phys.current.camGazeY = ny;
          }

          if (onSnapshotRef.current && snapCtx && Date.now() - lastSnapAt > 18000) {
            lastSnapAt = Date.now();
            snapCtx.drawImage(video, 0, 0, 320, 240);
            const dataUrl = snapCanvas.toDataURL('image/jpeg', 0.65);
            const b64 = dataUrl.split(',')[1] || '';
            if (b64) onSnapshotRef.current(b64);
          }
        }, 120);
      } catch {
        phys.current.camActive = false;
      }
    };

    void startCameraTracking();
    return () => {
      cancelled = true;
      phys.current.camActive = false;
      if (pollTimer) window.clearInterval(pollTimer);
      if (activeStream) activeStream.getTracks().forEach((t) => t.stop());
    };
  }, [cameraMonitorEnabled]);

  // Periodic mischievous downward glance ("偶尔还会小调皮的把视线往下瞄")
  useEffect(() => {
    let glanceOffTimer: number | null = null;
    let nextTimer: number | null = null;

    const scheduleGlance = () => {
      const waitMs = 7500 + Math.random() * 6500;
      nextTimer = window.setTimeout(() => {
        phys.current.glanceDownOffset = 1.25;
        glanceOffTimer = window.setTimeout(() => {
          phys.current.glanceDownOffset = 0;
          scheduleGlance();
        }, 1350);
      }, waitMs);
    };

    scheduleGlance();
    return () => {
      if (glanceOffTimer) clearTimeout(glanceOffTimer);
      if (nextTimer) clearTimeout(nextTimer);
    };
  }, []);

  useEffect(() => {
    if (isTypingByUser || isCharacterSpeaking) {
      phys.current.lastUserActivityAt = Date.now();
      setSelfActivity('attentive');
    }
  }, [isTypingByUser, isCharacterSpeaking]);

  useEffect(() => {
    phys.current.isSpeaking = isCharacterSpeaking;
  }, [isCharacterSpeaking]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const p = phys.current;
      if (p.isSpeaking || p.isTyping || p.isPetting || p.currentAction !== 'none') return;
      const idleSec = (Date.now() - p.lastUserActivityAt) / 1000;
      if (idleSec < 7) {
        setSelfActivity('attentive');
        return;
      }
      const pool: SelfActivity[] = ['reading', 'window_gaze', 'attentive'];
      setSelfActivity((prev) => {
        const candidates = pool.filter((item) => item !== prev);
        return candidates[Math.floor(Math.random() * candidates.length)];
      });
    }, 7600);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!action || action === 'none') return;
    phys.current.currentAction = action;
    phys.current.actionStartMs = performance.now();
    if (action === 'read_notes') setSelfActivity('reading');
    else if (action === 'window_gaze') setSelfActivity('window_gaze');
    else setSelfActivity('attentive');

    if (action === 'pat_head') {
      setShowPatWarmth(true);
    }
    const duration =
      action === 'stretch' ? 3200 : action === 'pat_head' ? 2600 : action === 'read_notes' ? 3000 : 2400;
    const t = window.setTimeout(() => {
      if (phys.current.currentAction === action) {
        phys.current.currentAction = 'none';
      }
      setShowPatWarmth(false);
    }, duration);
    return () => clearTimeout(t);
  }, [action, actionSeq]);

  // Smooth 60fps damped Live2D body sway + camera/pointer pupil gaze (ZERO blinking & ZERO mouth-flapping)
  useEffect(() => {
    let rafId = 0;
    const startTime = performance.now();
    phys.current.prevTimeMs = startTime;

    const tick = (now: number) => {
      const p = phys.current;
      const frameDt = Math.max(0.004, Math.min(0.045, (now - p.prevTimeMs) / 1000));
      p.prevTimeMs = now;
      const t = (now - startTime) / 1000;

      const pointerLerp = 1 - Math.exp(-5.0 * frameDt);
      p.smoothX += (p.pointerX - p.smoothX) * pointerLerp;
      p.smoothY += (p.pointerY - p.smoothY) * pointerLerp;

      const rawGazeX = p.camActive ? p.camGazeX * 0.72 + p.smoothX * 0.28 : p.smoothX;
      const rawGazeY = p.camActive ? p.camGazeY * 0.72 + p.smoothY * 0.28 : p.smoothY;
      const gazeLerp = 1 - Math.exp(-7.5 * frameDt);
      p.smoothGazeX += (rawGazeX - p.smoothGazeX) * gazeLerp;
      p.smoothGazeY += (rawGazeY - p.smoothGazeY) * gazeLerp;

      const emo = p.activeEmotion;
      const actSelf = p.selfActivity;

      let targetX = -12 + p.targetPushX;
      let targetY = p.targetDipY;
      let targetTilt = p.targetTilt;
      let targetScale = 1;

      if (p.currentAction !== 'none') {
        const dt = (now - p.actionStartMs) / 1000;
        if (p.currentAction === 'stretch') {
          const env = Math.sin(Math.min(1, dt / 3.2) * Math.PI);
          targetY += -4.5 * env;
          targetScale += 0.01 * env;
        } else if (p.currentAction === 'pat_head') {
          const env = Math.sin(Math.min(1, dt / 2.6) * Math.PI);
          targetScale += 0.02 * env;
          targetY += -2.0 * env;
          targetX += 2.4 * env;
        } else if (p.currentAction === 'lean_in') {
          const env = Math.sin(Math.min(1, dt / 2.4) * Math.PI);
          targetScale += 0.025 * env;
          targetY += -3.0 * env;
          targetX += 2.0 * env;
        } else if (p.currentAction === 'head_tilt') {
          const env = Math.sin(Math.min(1, dt / 2.4) * Math.PI);
          targetTilt += 2.0 * env;
        }
      } else if (p.isTyping) {
        targetScale += 0.008;
      } else if (actSelf === 'reading') {
        targetY += 1.5;
      } else if (actSelf === 'window_gaze') {
        targetX -= 2.0;
      } else if (emo === 'sad') {
        targetY += 1.5;
      }

      const bodyEase = 1 - Math.exp(-7.5 * frameDt);
      p.curX += (targetX - p.curX) * bodyEase;
      p.curY += (targetY - p.curY) * bodyEase;
      p.curTilt += (targetTilt - p.curTilt) * bodyEase;
      p.curScale += (targetScale - p.curScale) * bodyEase;

      if (bodyRigRef.current) {
        bodyRigRef.current.style.transform = `translate3d(${p.curX.toFixed(2)}px, ${p.curY.toFixed(
          2
        )}px, 0) rotate(${p.curTilt.toFixed(3)}deg) scale(${p.curScale.toFixed(4)})`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const classifyTouchZone = (clientY: number): TouchInteractionZone => {
    const rect = headAnchorRef.current?.getBoundingClientRect();
    if (!rect) return 'touch_outfit';
    const relY = (clientY - rect.top) / rect.height;
    if (relY < 0.16) return 'pet_head';
    if (relY < 0.265) {
      return activeEmotion === 'gentle_peek' || activeEmotion === 'peek'
        ? 'caught_peek'
        : 'poke_cheek';
    }
    return 'touch_outfit';
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = headAnchorRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;

    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const hitHead = relX >= 0.3 && relX <= 0.7 && relY >= 0.02 && relY <= 0.28;
    const hitTorso = relX >= 0.22 && relX <= 0.78 && relY > 0.28 && relY <= 0.74;
    if (!hitHead && !hitTorso) {
      return;
    }

    const p = phys.current;
    p.lastUserActivityAt = Date.now();
    setSelfActivity('attentive');
    p.isPetting = true;

    const stageRect = e.currentTarget.getBoundingClientRect();
    setTouchWave({
      x: e.clientX - stageRect.left,
      y: e.clientY - stageRect.top,
      id: Date.now(),
    });

    const zone = classifyTouchZone(e.clientY);
    p.petZone = zone;

    if (zone === 'pet_head') {
      p.targetDipY = 3.2;
      p.targetPushX = 2.4;
      p.targetTilt = 2.6;
      setLocalEmotionOverride('blush');
      setShowPatWarmth(true);
    } else if (zone === 'caught_peek') {
      p.targetDipY = -1.8;
      p.targetPushX = -4.2;
      p.targetTilt = -1.8;
      setLocalEmotionOverride('peek');
    } else if (zone === 'poke_cheek') {
      p.targetPushX = -4.0;
      p.targetDipY = 1.0;
      p.targetTilt = 1.8;
      setLocalEmotionOverride('blush');
    } else {
      p.targetDipY = -1.0;
      p.targetPushX = -3.4;
      p.targetTilt = -1.2;
      setLocalEmotionOverride('neutral');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    const p = phys.current;
    p.pointerX = Math.max(-1, Math.min(1, nx));
    p.pointerY = Math.max(-1, Math.min(1, ny));
  };

  const handlePointerUp = () => {
    const p = phys.current;
    if (!p.isPetting) return;
    const zone = p.petZone || 'pet_head';
    p.isPetting = false;
    p.petZone = null;
    p.lastUserActivityAt = Date.now();

    p.targetDipY = 0;
    p.targetTilt = 0;
    p.targetPushX = 0;

    if (zone === 'pet_head') {
      window.setTimeout(() => setShowPatWarmth(false), 1600);
    }

    window.setTimeout(() => {
      setLocalEmotionOverride(null);
    }, 2000);

    onInteract(zone);
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={() => {
        phys.current.pointerX = 0;
        phys.current.pointerY = 0;
        if (phys.current.isPetting) handlePointerUp();
      }}
      className="relative w-full h-full flex items-start justify-center overflow-hidden touch-none cursor-grab active:cursor-grabbing"
    >
      <DecoratedBackdrop decor={decor} />

      {showPatWarmth && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[6%] left-[24%] right-[24%] z-20 flex justify-center"
        >
          <div
            className="w-28 h-12 rounded-full blur-xl opacity-85 animate-pulse"
            style={{
              background:
                'radial-gradient(circle, rgba(245,194,142,0.6) 0%, rgba(244,174,146,0.26) 60%, transparent 100%)',
            }}
          />
        </div>
      )}

      {/* Full Half-Body VN Sprite Stage (Direct Facial Expression Projections, Camera Eye Tracking) */}
      <div className="relative h-[160%] pt-[3%] flex items-start justify-center pointer-events-none">
        <div
          ref={bodyRigRef}
          style={{ aspectRatio: String(cal.aspectRatio) }}
          className="relative h-full max-w-none origin-top will-change-transform pointer-events-auto"
        >
          <div ref={headAnchorRef} className="relative w-full h-full">
            <img
              src={cal.src}
              alt={characterName}
              draggable={false}
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain select-none"
            />
          </div>
        </div>
      </div>

      {touchWave && (
        <span
          key={touchWave.id}
          style={{ left: touchWave.x - 14, top: touchWave.y - 14 }}
          className="pointer-events-none absolute z-30 w-7 h-7 rounded-full border border-white/65 animate-ping"
        />
      )}
    </div>
  );
};
