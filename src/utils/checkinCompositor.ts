import {
  CompanionDecor,
  CompanionOutfit,
  EngineConfig,
  UserLocationSnapshot,
  WeatherSnapshot,
} from '../types';
import { toCustomApiPayload } from './apiClient';
import { resolveLoadCheckinPhoto } from '../data/loadCheckinPhotos';

export interface RealtimeCheckinResult {
  imageUrl: string;
  captionZh: string;
  captionJa?: string;
  locationTag: string;
  photoKey: string;
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

const CHECKIN_BACKDROP_OPTIONS = [
  { key: 'home_kt1', src: '/src/assets/images/emptybox_home_kt1_1796621336561.jpg' },
  { key: 'street_dusk', src: '/src/assets/images/emptybox_street_dusk_1796621336324.jpg' },
  { key: 'bedroom_quiet', src: '/src/assets/images/emptybox_bedroom_quiet_1796621336088.jpg' },
  { key: 'rooftop_corridor', src: '/src/assets/images/emptybox_rooftop_corridor_1796621337009.jpg' },
];

function pickEmptyBoxBackdrop(
  sceneQuery: string,
  decor?: CompanionDecor,
  weather?: WeatherSnapshot,
  excludeKeys: string[] = []
): { key: string; src: string } {
  const q = sceneQuery.toLowerCase();
  const excluded = new Set(excludeKeys);
  let preferredKey = 'home_kt1';
  if (q.includes('雨') || q.includes('街') || q.includes('买') || q.includes('伞') || weather?.isRainy) {
    preferredKey = 'street_dusk';
  } else if (q.includes('睡') || q.includes('夜') || q.includes('床') || q.includes('书桌') || q.includes('房间')) {
    preferredKey = 'bedroom_quiet';
  } else if (q.includes('天台') || q.includes('走廊') || q.includes('学校') || q.includes('风')) {
    preferredKey = 'rooftop_corridor';
  } else if (decor === 'street_dusk') {
    preferredKey = 'street_dusk';
  } else if (decor === 'bedroom_quiet') {
    preferredKey = 'bedroom_quiet';
  } else if (decor === 'rooftop_corridor') {
    preferredKey = 'rooftop_corridor';
  }

  const preferred = CHECKIN_BACKDROP_OPTIONS.find((o) => o.key === preferredKey)!;
  if (!excluded.has(`moment_bg_${preferred.key}`)) {
    return preferred;
  }
  const unused = CHECKIN_BACKDROP_OPTIONS.find((o) => !excluded.has(`moment_bg_${o.key}`));
  return unused || preferred;
}

function pickOutfitSprite(outfit: CompanionOutfit): string {
  if (outfit === 'uniform') return '/assets/sprites/load_uniform.png';
  if (outfit === 'outing') return '/assets/sprites/load_outing.png';
  return '/assets/sprites/load_casual.png';
}

/**
 * Composes a real-time Empty Box style snapshot on HTML5 Canvas using the exact
 * original Empty Box background and Load sprite without altering Load's hair, eyes, or clothing colors.
 */
async function composeEmptyBoxPhotoCanvas(opts: {
  backdropSrc: string;
  spriteSrc: string;
  cameraAngle?: string;
  moodBadge?: string;
  locationTag?: string;
  weather?: WeatherSnapshot;
}): Promise<string> {
  const W = 540;
  const H = 720;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const [bgImg, spriteImg] = await Promise.all([
    loadImg(opts.backdropSrc),
    loadImg(opts.spriteSrc),
  ]);

  // Cover-fit original Empty Box backdrop (preserving original palette)
  const bgAspect = bgImg.width / Math.max(1, bgImg.height);
  const canvasAspect = W / H;
  let drawW = W;
  let drawH = H;
  let drawX = 0;
  let drawY = 0;
  if (bgAspect > canvasAspect) {
    drawH = H;
    drawW = H * bgAspect;
    drawX = (W - drawW) / 2;
  } else {
    drawW = W;
    drawH = W / bgAspect;
    drawY = (H - drawH) / 2;
  }
  ctx.drawImage(bgImg, drawX, drawY, drawW, drawH);

  // Subtle ambient time-of-day atmospheric tint without shifting character colors
  const hour = new Date().getHours();
  if (hour >= 21 || hour < 5) {
    ctx.fillStyle = 'rgba(18, 22, 38, 0.22)';
    ctx.fillRect(0, 0, W, H);
  } else if (hour >= 17 && hour < 20) {
    ctx.fillStyle = 'rgba(218, 138, 92, 0.10)';
    ctx.fillRect(0, 0, W, H);
  }

  // Framing variations while keeping Load crisp & centered
  const angle = opts.cameraAngle || 'half_body';
  let spriteScale = 1.04;
  let offsetX = 0;
  let offsetY = 58;
  if (angle === 'close_selfie') {
    spriteScale = 1.32;
    offsetX = 18;
    offsetY = 34;
  } else if (angle === 'window_side') {
    spriteScale = 1.08;
    offsetX = -32;
    offsetY = 48;
  } else if (angle === 'street_walk') {
    spriteScale = 0.96;
    offsetX = 10;
    offsetY = 72;
  }

  const spAspect = spriteImg.width / Math.max(1, spriteImg.height);
  const spH = H * spriteScale;
  const spW = spH * spAspect;
  const spX = (W - spW) / 2 + offsetX;
  const spY = offsetY;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 16, 28, 0.22)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.drawImage(spriteImg, spX, spY, spW, spH);
  ctx.restore();

  // Rain streaks overlay if current weather is rainy
  if (opts.weather?.isRainy) {
    ctx.save();
    ctx.strokeStyle = 'rgba(220, 234, 255, 0.34)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 28; i++) {
      const rx = ((i * 73 + Date.now()) % W);
      const ry = ((i * 119 + 41) % H);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 8, ry + 26);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Subtle camera viewfinder corner marks & live timestamp
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2;
  const pad = 18;
  const len = 18;
  // TL
  ctx.beginPath();
  ctx.moveTo(pad, pad + len);
  ctx.lineTo(pad, pad);
  ctx.lineTo(pad + len, pad);
  // TR
  ctx.moveTo(W - pad - len, pad);
  ctx.lineTo(W - pad, pad);
  ctx.lineTo(W - pad, pad + len);
  // BL
  ctx.moveTo(pad, H - pad - len);
  ctx.lineTo(pad, H - pad);
  ctx.lineTo(pad + len, H - pad);
  // BR
  ctx.moveTo(W - pad - len, H - pad);
  ctx.lineTo(W - pad, H - pad);
  ctx.lineTo(W - pad, H - pad - len);
  ctx.stroke();

  const now = new Date();
  const stamp = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} · ${
    opts.moodBadge || '空盒子日常'
  }`;
  ctx.font = '600 13px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 4;
  ctx.fillText(stamp, pad + 6, pad + 20);
  ctx.restore();

  return canvas.toDataURL('image/jpeg', 0.88);
}

/**
 * Generates a real-time check-in photo preserving Empty Box original art palette & backdrops.
 */
export async function generateRealtimeCheckinPhoto(opts: {
  sceneQuery: string;
  outfit: CompanionOutfit;
  decor?: CompanionDecor;
  weather?: WeatherSnapshot;
  gpsLocation?: UserLocationSnapshot;
  engine: EngineConfig;
  sentKeys?: string[];
  excludeMomentKeys?: string[];
}): Promise<RealtimeCheckinResult> {
  const {
    sceneQuery,
    outfit,
    decor,
    weather,
    gpsLocation,
    engine,
    sentKeys = [],
    excludeMomentKeys = [],
  } = opts;
  const combinedExcluded = [...sentKeys, ...excludeMomentKeys];
  const fallbackMeta = resolveLoadCheckinPhoto(sceneQuery, combinedExcluded);
  const backdrop = pickEmptyBoxBackdrop(sceneQuery, decor, weather, combinedExcluded);
  const spriteSrc = pickOutfitSprite(outfit);
  const uniquePhotoKey = `checkin_bg_${backdrop.key}_${outfit}_${Date.now()}`;

  try {
    const res = await fetch('/api/checkin-photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sceneQuery,
        outfit,
        decor,
        weather,
        gpsLocation,
        excludedScenes: combinedExcluded.slice(-12),
        customConfig: toCustomApiPayload(engine),
      }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data.imageUrl) {
        return {
          imageUrl: String(data.imageUrl),
          captionZh: String(data.captionZh || fallbackMeta.defaultCaption),
          captionJa: data.captionJa ? String(data.captionJa) : undefined,
          locationTag: String(data.locationTag || fallbackMeta.locationTag),
          photoKey: uniquePhotoKey,
        };
      }

      const spec = data.sceneSpec || {};
      const resolvedAngle = spec.cameraAngle || 'close_selfie';
      const composedUrl = await composeEmptyBoxPhotoCanvas({
        backdropSrc: spec.backdropSrc || backdrop.src,
        spriteSrc: spec.spriteSrc || spriteSrc,
        cameraAngle: resolvedAngle,
        moodBadge: spec.moodBadge || '实时报备',
        locationTag: spec.locationTag,
        weather,
      });

      return {
        imageUrl: composedUrl,
        captionZh: String(spec.captionZh || fallbackMeta.defaultCaption),
        captionJa: spec.captionJa ? String(spec.captionJa) : undefined,
        locationTag: String(spec.locationTag || gpsLocation?.district || fallbackMeta.locationTag),
        photoKey: `checkin_bg_${backdrop.key}_${resolvedAngle}_${Date.now()}`,
      };
    }
  } catch {
    // compose locally below
  }

  try {
    const composedUrl = await composeEmptyBoxPhotoCanvas({
      backdropSrc: backdrop.src,
      spriteSrc,
      cameraAngle: sceneQuery.includes('自拍') ? 'close_selfie' : 'window_side',
      moodBadge: fallbackMeta.label,
      locationTag: fallbackMeta.locationTag,
      weather,
    });
    return {
      imageUrl: composedUrl,
      captionZh: fallbackMeta.defaultCaption,
      locationTag: fallbackMeta.locationTag,
      photoKey: uniquePhotoKey,
    };
  } catch {
    return {
      imageUrl: fallbackMeta.imageUrl,
      captionZh: fallbackMeta.defaultCaption,
      locationTag: fallbackMeta.locationTag,
      photoKey: fallbackMeta.key,
    };
  }
}
