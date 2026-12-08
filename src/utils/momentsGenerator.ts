import {
  CharacterCard,
  ChatMessage,
  CompanionOutfit,
  EngineConfig,
  MemoryItem,
  MomentsPost,
  UserLocationSnapshot,
  UserPersona,
  WeatherSnapshot,
  WishItem,
} from '../types';
import { toCustomApiPayload } from './apiClient';

interface PhotoPlanPayload {
  visualMode: 'load_scene' | 'still_life';
  sceneTitle: string;
  scenePromptEn: string;
  sceneDetailsZh: string;
  backdropKey: string;
  cameraAngle: string;
  timeMood: 'morning' | 'day' | 'dusk' | 'night' | 'rain';
  props: string[];
  stickyNoteText?: string;
}

const BACKDROP_MAP: Record<string, string> = {
  home_kt1: '/src/assets/images/emptybox_home_kt1_1796621336561.jpg',
  bedroom_quiet: '/src/assets/images/emptybox_bedroom_quiet_1796621336088.jpg',
  street_dusk: '/src/assets/images/emptybox_street_dusk_1796621336324.jpg',
  rooftop_corridor: '/src/assets/images/emptybox_rooftop_corridor_1796621337009.jpg',
  twilight_study: '/src/assets/images/ghibli_room_twilight_study_1796549276678.jpg',
  window_tea: '/src/assets/images/ghibli_room_window_tea_1796549275481.jpg',
};

const POV_STILL_LIFE_MAP: Record<string, string> = {
  rain: '/src/assets/images/emptybox_pov_rain_street_1796632756135.jpg',
  night: '/src/assets/images/emptybox_pov_night_tea_1796632757297.jpg',
  dusk: '/src/assets/images/emptybox_pov_corridor_1796632757726.jpg',
  morning: '/src/assets/images/emptybox_pov_desk_1796632754904.jpg',
  day: '/src/assets/images/emptybox_pov_apples_1796632754363.jpg',
};

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCoffeeCup(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1, isIced = false) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Saucer / shadow
  ctx.fillStyle = 'rgba(12, 14, 20, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 32, 30, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isIced) {
    // Clear iced coffee cup
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, -20, -28, 40, 56, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(72, 44, 28, 0.85)';
    drawRoundedRect(ctx, -17, -14, 34, 40, 5);
    ctx.fill();
    // Straw
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(4, -10);
    ctx.lineTo(14, -46);
    ctx.stroke();
  } else {
    // Warm ceramic mug
    ctx.strokeStyle = '#E8E4DC';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(23, 4, 11, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();

    ctx.fillStyle = '#F5F2EB';
    drawRoundedRect(ctx, -22, -20, 44, 48, 9);
    ctx.fill();

    ctx.fillStyle = '#4A3123';
    ctx.beginPath();
    ctx.ellipse(0, -18, 20, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Steam wisps
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 9, -28);
      ctx.quadraticCurveTo(i * 9 - 5, -40, i * 9 + 4, -52);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawStickyNote(ctx: CanvasRenderingContext2D, x: number, y: number, text: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.06);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = '#FDF6D8';
  drawRoundedRect(ctx, -64, -42, 128, 84, 6);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.06);
  // Subtle tape
  ctx.fillStyle = 'rgba(220, 224, 232, 0.65)';
  ctx.fillRect(-18, -48, 36, 12);

  ctx.fillStyle = '#333640';
  ctx.font = '600 13px "PingFang SC", system-ui, sans-serif';
  ctx.textAlign = 'center';
  const clean = text.slice(0, 14);
  ctx.fillText(clean, 0, 4);
  ctx.fillStyle = '#8C919B';
  ctx.font = '500 10px monospace';
  const now = new Date();
  ctx.fillText(
    `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    0,
    24
  );
  ctx.restore();
}

export async function renderRealtimeMomentPhotoCanvas(opts: {
  photoPlan: PhotoPlanPayload;
  outfit: CompanionOutfit;
  weather?: WeatherSnapshot;
  userName: string;
}): Promise<string> {
  const { photoPlan, outfit, weather, userName } = opts;
  const W = 720;
  const H = 860;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const isStillLife = photoPlan.visualMode === 'still_life';
  let baseSrc =
    BACKDROP_MAP[photoPlan.backdropKey] || '/src/assets/images/ghibli_room_window_tea_1796549275481.jpg';
  if (isStillLife) {
    baseSrc = POV_STILL_LIFE_MAP[photoPlan.timeMood] || baseSrc;
  }

  let bgImg: HTMLImageElement;
  try {
    bgImg = await loadImg(baseSrc);
  } catch {
    bgImg = await loadImg('/src/assets/images/emptybox_home_kt1_1796621336561.jpg');
  }

  // Dynamic zoom/crop per moment so every shot has fresh framing
  const jitterX = (Math.random() - 0.5) * 34;
  const jitterY = (Math.random() - 0.5) * 24;
  const zoom = 1.04 + Math.random() * 0.08;
  const bgAspect = bgImg.width / Math.max(1, bgImg.height);
  const canvasAspect = W / H;
  let drawW = W * zoom;
  let drawH = H * zoom;
  if (bgAspect > canvasAspect) {
    drawH = H * zoom;
    drawW = drawH * bgAspect;
  } else {
    drawW = W * zoom;
    drawH = drawW / bgAspect;
  }
  const drawX = (W - drawW) / 2 + jitterX;
  const drawY = (H - drawH) / 2 + jitterY;
  ctx.drawImage(bgImg, drawX, drawY, drawW, drawH);

  // Atmospheric time-of-day grading
  if (photoPlan.timeMood === 'night') {
    const nightGrad = ctx.createRadialGradient(W * 0.5, H * 0.35, 80, W * 0.5, H * 0.5, W * 0.9);
    nightGrad.addColorStop(0, 'rgba(24, 28, 48, 0.16)');
    nightGrad.addColorStop(1, 'rgba(8, 10, 18, 0.56)');
    ctx.fillStyle = nightGrad;
    ctx.fillRect(0, 0, W, H);
  } else if (photoPlan.timeMood === 'dusk') {
    const duskGrad = ctx.createLinearGradient(0, 0, W, H);
    duskGrad.addColorStop(0, 'rgba(245, 148, 86, 0.22)');
    duskGrad.addColorStop(1, 'rgba(54, 42, 74, 0.26)');
    ctx.fillStyle = duskGrad;
    ctx.fillRect(0, 0, W, H);
  } else if (photoPlan.timeMood === 'morning') {
    const sunGrad = ctx.createLinearGradient(0, 0, W * 0.8, H * 0.8);
    sunGrad.addColorStop(0, 'rgba(255, 248, 224, 0.22)');
    sunGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, W, H);
  } else if (photoPlan.timeMood === 'rain' || weather?.isRainy) {
    ctx.fillStyle = 'rgba(18, 26, 40, 0.28)';
    ctx.fillRect(0, 0, W, H);
  }

  // Load sprite rendering for load_scene
  if (!isStillLife) {
    const safeOutfit = outfit === 'uniform' || outfit === 'outing' ? outfit : 'casual';
    const spriteSrc = `/assets/sprites/load_${safeOutfit}.png`;
    try {
      const spriteImg = await loadImg(spriteSrc);
      let spriteScale = 1.02;
      let offX = 0;
      let offY = 76;
      if (photoPlan.cameraAngle === 'selfie') {
        spriteScale = 1.28;
        offX = 24;
        offY = 48;
      } else if (photoPlan.cameraAngle === 'window_side') {
        spriteScale = 1.06;
        offX = -38;
        offY = 66;
      }
      const spAspect = spriteImg.width / Math.max(1, spriteImg.height);
      const spH = H * spriteScale;
      const spW = spH * spAspect;
      const spX = (W - spW) / 2 + offX;
      const spY = offY;

      ctx.save();
      ctx.shadowColor = 'rgba(10, 12, 22, 0.26)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 8;
      ctx.drawImage(spriteImg, spX, spY, spW, spH);
      ctx.restore();
    } catch {
      // ignore if sprite unavailable
    }
  }

  // Foreground dynamic props rendered in real time based on Gemini's photoPlan.props
  const propSet = new Set(photoPlan.props.map((p) => p.toLowerCase()));
  const bottomY = H - 115;

  if (propSet.has('two_cups')) {
    drawCoffeeCup(ctx, W * 0.34, bottomY + 12, 1.15, false);
    drawCoffeeCup(ctx, W * 0.56, bottomY + 24, 1.1, true);
  } else if (propSet.has('coffee_cup') || propSet.has('tea_cup')) {
    drawCoffeeCup(ctx, W * 0.76, bottomY + 14, 1.2, photoPlan.timeMood === 'day');
  }

  if (photoPlan.stickyNoteText || propSet.has('sticky_note')) {
    drawStickyNote(
      ctx,
      W * 0.25,
      bottomY - 12,
      photoPlan.stickyNoteText || `${userName}，今天过得好吗`
    );
  }

  // Weather raindrops & bokeh
  if (photoPlan.timeMood === 'rain' || weather?.isRainy || propSet.has('rain_drops')) {
    ctx.save();
    ctx.strokeStyle = 'rgba(225, 238, 255, 0.35)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 42; i++) {
      const rx = (i * 89 + Math.random() * 45) % W;
      const ry = (i * 137 + Math.random() * 60) % H;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 10, ry + 34);
      ctx.stroke();
    }
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.08 + Math.random() * 0.14).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(Math.random() * W, Math.random() * H * 0.65, 3 + Math.random() * 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Subtle film grain & vignette
  const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.35, W / 2, H / 2, W * 0.82);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  // Authentic film camera timestamp at bottom right
  const now = new Date();
  const stamp = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(
    now.getDate()
  ).padStart(2, '0')}  ${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  ctx.save();
  ctx.font = '600 16px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255, 224, 178, 0.88)';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 4;
  ctx.fillText(stamp, W - 24, H - 22);
  ctx.restore();

  return canvas.toDataURL('image/jpeg', 0.88);
}

export async function generateRealtimeMomentPost(opts: {
  character: CharacterCard;
  userPersona: UserPersona;
  weather?: WeatherSnapshot;
  gpsLocation?: UserLocationSnapshot;
  outfit: CompanionOutfit;
  recentMessages: ChatMessage[];
  memories: MemoryItem[];
  wishes: WishItem[];
  recentMoments: MomentsPost[];
  engine: EngineConfig;
  mode?: 'auto' | 'text' | 'photo';
  topicFocus?: 'auto' | 'daily' | 'about_user';
  excludeCheckinKeys?: string[];
  usedMomentKeys?: string[];
}): Promise<MomentsPost & { photoKey?: string }> {
  const {
    character,
    userPersona,
    weather,
    gpsLocation,
    outfit,
    recentMessages,
    memories,
    wishes,
    recentMoments,
    engine,
    mode = 'auto',
    topicFocus = 'auto',
    excludeCheckinKeys = [],
    usedMomentKeys = [],
  } = opts;

  const customConfig = toCustomApiPayload(engine);
  const recentChatSummary = recentMessages
    .filter((m) => m.characterId === character.id && m.sender !== 'system_event')
    .slice(-8)
    .map((m) => `${m.sender === 'user' ? userPersona.name : character.name}: ${m.text.slice(0, 80)}`)
    .join('\n');

  const recentMomentsSummaries = recentMoments
    .slice(0, 5)
    .map((p) => `- ${p.text.slice(0, 48)}`)
    .join('\n');

  const planRes = await fetch('/api/moments/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      characterName: character.name,
      characterPersona: character.persona,
      userName: userPersona.name,
      userDesc: userPersona.description,
      weatherText: weather ? `${weather.conditionText} ${weather.tempC}°C` : undefined,
      locationLabel: gpsLocation?.district || gpsLocation?.city || undefined,
      outfit,
      recentChatSummary,
      recentMemories: memories
        .filter((m) => m.enabled && m.characterId === character.id)
        .slice(0, 5)
        .map((m) => `${m.title}: ${m.content.slice(0, 60)}`)
        .join('\n'),
      recentWishes: wishes
        .slice(0, 3)
        .map((w) => w.text)
        .join('；'),
      recentMomentsSummaries,
      excludedScenes: [...excludeCheckinKeys, ...usedMomentKeys].slice(-12),
      mode,
      topicFocus,
      customConfig,
    }),
  });

  const planData = await planRes.json();
  if (!planRes.ok) {
    throw new Error(planData?.error || '生成朋友圈内容失败');
  }

  const topicKind: 'daily' | 'about_user' =
    planData.topicKind === 'about_user' ? 'about_user' : 'daily';
  const location = String(planData.location || '').trim() || undefined;

  if (!planData.hasPhoto) {
    return {
      id: `mom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      characterId: character.id,
      authorType: 'character',
      authorName: character.remark || character.nickname || character.name,
      authorAvatar: character.avatar,
      text: String(planData.text || '').trim() || '今天也安安静静地记着你。',
      topicKind,
      location,
      likedByUser: false,
      likedByChar: false,
      comments: [],
      createdAt: Date.now(),
    };
  }

  let imageUrl = planData.customImageUrl ? String(planData.customImageUrl) : '';
  const photoPlan: PhotoPlanPayload = planData.photoPlan;

  // Strictly prevent Moments photo from matching any Check-in photo backdrop or previous Moments
  const checkinUsedSet = new Set(excludeCheckinKeys);
  const momentUsedSet = new Set(usedMomentKeys);
  if (photoPlan) {
    const candidateBgKey = `checkin_bg_${photoPlan.backdropKey}`;
    const wasUsedInCheckin = Array.from(checkinUsedSet).some((k) => k.startsWith(candidateBgKey));
    if (wasUsedInCheckin || momentUsedSet.has(`moment_bg_${photoPlan.backdropKey}`)) {
      // Switch to POV still life or unused backdrop with props so photos never match check-in reports
      if (Math.random() < 0.65 || photoPlan.visualMode === 'still_life') {
        photoPlan.visualMode = 'still_life';
        if (!photoPlan.props || photoPlan.props.length === 0) {
          photoPlan.props = ['coffee_cup', 'sticky_note'];
        }
      } else {
        const distinctKeys = ['twilight_study', 'window_tea', 'rooftop_corridor', 'street_dusk'];
        const nextBg =
          distinctKeys.find(
            (dk) =>
              !Array.from(checkinUsedSet).some((k) => k.startsWith(`checkin_bg_${dk}`)) &&
              !momentUsedSet.has(`moment_bg_${dk}`)
          ) || 'window_tea';
        photoPlan.backdropKey = nextBg;
        if (!photoPlan.props.includes('sticky_note')) {
          photoPlan.props = [...photoPlan.props, 'sticky_note'];
        }
      }
    }
  }

  const resolvedPhotoKey = photoPlan
    ? `moment_bg_${photoPlan.visualMode === 'still_life' ? `pov_${photoPlan.timeMood}` : photoPlan.backdropKey}`
    : `moment_rt_${Date.now()}`;

  if (!imageUrl && photoPlan) {
    imageUrl = await renderRealtimeMomentPhotoCanvas({
      photoPlan,
      outfit,
      weather,
      userName: userPersona.name,
    });
  }

  // Ask multimodal Gemini to inspect the actual generated image and write an adapted caption
  let finalText = String(planData.textDraft || '').trim();
  const base64Idx = imageUrl.indexOf(',');
  const imageBase64 = imageUrl.startsWith('data:image/') && base64Idx > 0 ? imageUrl.slice(base64Idx + 1) : '';
  const imageMimeType = imageUrl.startsWith('data:image/png') ? 'image/png' : 'image/jpeg';

  try {
    const capRes = await fetch('/api/moments/caption', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        characterName: character.name,
        characterPersona: character.persona,
        userName: userPersona.name,
        topicKind,
        location,
        weatherText: weather ? `${weather.conditionText} ${weather.tempC}°C` : undefined,
        sceneDetailsZh: photoPlan?.sceneDetailsZh || photoPlan?.sceneTitle || '',
        imageBase64: imageBase64 || undefined,
        imageMimeType,
        customConfig,
      }),
    });
    const capData = await capRes.json();
    if (capRes.ok && capData?.text) {
      finalText = String(capData.text).trim();
    }
  } catch {
    // Keep textDraft if caption refinement fails
  }

  return {
    id: `mom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    characterId: character.id,
    authorType: 'character',
    authorName: character.remark || character.nickname || character.name,
    authorAvatar: character.avatar,
    text: finalText || photoPlan?.sceneDetailsZh || '顺手拍下一张。',
    imageUrl: imageUrl || undefined,
    imageDescription: photoPlan?.sceneDetailsZh || photoPlan?.sceneTitle,
    topicKind,
    location,
    likedByUser: false,
    likedByChar: false,
    comments: [],
    createdAt: Date.now(),
    photoKey: resolvedPhotoKey,
  };
}

export async function generateMomentCommentReply(opts: {
  character: CharacterCard;
  userPersona: UserPersona;
  post: MomentsPost;
  engine: EngineConfig;
}): Promise<string> {
  const res = await fetch('/api/moments/comment-reply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      characterName: opts.character.name,
      characterPersona: opts.character.persona,
      userName: opts.userPersona.name,
      postAuthorType: opts.post.authorType,
      postText: opts.post.text,
      postImageDescription: opts.post.imageDescription,
      comments: opts.post.comments.map((c) => ({ authorName: c.authorName, text: c.text })),
      customConfig: toCustomApiPayload(opts.engine),
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || '回复评论失败');
  }
  return String(data?.reply || '').trim() || '看见你的评论了。';
}
