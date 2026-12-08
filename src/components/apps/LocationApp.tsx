import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  MapCameraChangedEvent,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
} from '@vis.gl/react-google-maps';
import {
  MapPin,
  RefreshCw,
  Utensils,
  Store,
  Coffee,
  Trees,
  ShoppingBag,
  Navigation,
  CloudRain,
  Sun,
  Check,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';
import { NearbyPlaceItem, UserLocationSnapshot, WeatherSnapshot } from '../../types';
import { AppHeader } from '../AppHeader';

interface LocationAppProps {
  timeText: string;
  characterName: string;
  gpsLocation?: UserLocationSnapshot;
  weatherSnapshot?: WeatherSnapshot;
  isRefreshing?: boolean;
  onBack: () => void;
  onRefreshLocation: () => Promise<void>;
  onSyncShopAddress: (loc: UserLocationSnapshot) => void;
}

type FilterCategory = 'all' | NearbyPlaceItem['category'];

const GMP_ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];
const GOOGLE_MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

const CATEGORY_META: Record<
  NearbyPlaceItem['category'],
  { label: string; badgeClass: string; pinBg: string; pinBorder: string }
> = {
  restaurant: {
    label: '餐厅',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    pinBg: '#F59E0B',
    pinBorder: '#B45309',
  },
  convenience: {
    label: '便利店',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    pinBg: '#059669',
    pinBorder: '#047857',
  },
  cafe: {
    label: '咖啡馆',
    badgeClass: 'bg-stone-100 text-stone-700 border-stone-300',
    pinBg: '#57534E',
    pinBorder: '#292524',
  },
  park: {
    label: '公园',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    pinBg: '#0D9488',
    pinBorder: '#0F766E',
  },
};

function CategoryIcon({
  category,
  className = 'w-3.5 h-3.5',
}: {
  category: NearbyPlaceItem['category'];
  className?: string;
}) {
  switch (category) {
    case 'restaurant':
      return <Utensils className={className} />;
    case 'convenience':
      return <Store className={className} />;
    case 'cafe':
      return <Coffee className={className} />;
    case 'park':
      return <Trees className={className} />;
  }
}

interface PlacePinMarkerProps {
  place: NearbyPlaceItem;
  isSelected: boolean;
  onSelect: (place: NearbyPlaceItem) => void;
  onCloseInfo: () => void;
}

const PlacePinMarker: React.FC<PlacePinMarkerProps> = ({
  place,
  isSelected,
  onSelect,
  onCloseInfo,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const meta = CATEGORY_META[place.category];

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: place.lat, lng: place.lon }}
        title={place.name}
        zIndex={isSelected ? 30 : 10}
        onClick={() => onSelect(place)}
      >
        <Pin
          background={meta.pinBg}
          borderColor={isSelected ? '#1E2024' : meta.pinBorder}
          glyphColor="#FFFFFF"
          scale={isSelected ? 1.15 : 0.92}
        />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={220} onCloseClick={onCloseInfo}>
          <div className="text-[11.5px] leading-snug text-[#2F333B] space-y-1 pr-1">
            <div className="font-bold text-[12.5px]">{place.name}</div>
            <div className="text-[10.5px] text-[#6E737D]">
              {meta.label} · 约 {place.distanceM} 米
            </div>
            {(place.formattedAddress || place.street) && (
              <div className="text-[10.5px] text-[#7D828C]">
                {place.formattedAddress || place.street}
              </div>
            )}
            {place.googleMapsUri && (
              <a
                href={place.googleMapsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-sky-700 hover:underline pt-0.5"
              >
                <span>在 Google Maps 查看</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface GoogleMapViewportProps {
  gpsLocation: UserLocationSnapshot;
  characterName: string;
  places: NearbyPlaceItem[];
  selectedPlace: NearbyPlaceItem | null;
  onSelectPlace: (place: NearbyPlaceItem) => void;
  onClearSelection: () => void;
}

const GoogleMapViewport: React.FC<GoogleMapViewportProps> = ({
  gpsLocation,
  characterName,
  places,
  selectedPlace,
  onSelectPlace,
  onClearSelection,
}) => {
  const apiStatus = useApiLoadingStatus();
  const [cameraCenter, setCameraCenter] = useState<{ lat: number; lng: number }>({
    lat: gpsLocation.lat,
    lng: gpsLocation.lon,
  });
  const [cameraZoom, setCameraZoom] = useState<number>(15);

  useEffect(() => {
    setCameraCenter({ lat: gpsLocation.lat, lng: gpsLocation.lon });
    setCameraZoom(15);
  }, [gpsLocation.lat, gpsLocation.lon]);

  useEffect(() => {
    if (selectedPlace) {
      setCameraCenter({ lat: selectedPlace.lat, lng: selectedPlace.lon });
      setCameraZoom((z) => Math.max(z, 16));
    }
  }, [selectedPlace]);

  const handleCameraChanged = useCallback((ev: MapCameraChangedEvent) => {
    if (ev.detail.center) setCameraCenter(ev.detail.center);
    if (typeof ev.detail.zoom === 'number') setCameraZoom(ev.detail.zoom);
  }, []);

  if (apiStatus === APILoadingStatus.FAILED || apiStatus === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="h-[270px] w-full bg-[#F3F5F8] flex flex-col items-center justify-center p-4 text-center gap-2">
        <AlertTriangle className="w-6 h-6 text-amber-500" />
        <div className="text-xs font-semibold text-[#464952]">
          Google Maps 地图图层暂时无法加载
        </div>
        <div className="text-[11px] text-[#7A7F89] max-w-[260px]">
          请检查网络连接或 API Key 配额后重试，下方仍显示已同步的地点列表。
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[270px] w-full bg-[#ECEFF4]">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        center={cameraCenter}
        zoom={cameraZoom}
        onCameraChanged={handleCameraChanged}
        gestureHandling="greedy"
        disableDefaultUI={false}
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={false}
        internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
        style={{ width: '100%', height: '100%' }}
      >
        {/* User current GPS location */}
        <AdvancedMarker
          position={{ lat: gpsLocation.lat, lng: gpsLocation.lon }}
          title={`我在这（${characterName} 实时同步中）`}
          zIndex={40}
        >
          <Pin background="#2E3138" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={1.1} />
        </AdvancedMarker>

        {/* Google Places nearby markers */}
        {places.map((p) => (
          <PlacePinMarker
            key={p.id}
            place={p}
            isSelected={selectedPlace?.id === p.id}
            onSelect={onSelectPlace}
            onCloseInfo={onClearSelection}
          />
        ))}
      </GoogleMap>
    </div>
  );
};

export const LocationApp: React.FC<LocationAppProps> = ({
  timeText,
  characterName,
  gpsLocation,
  weatherSnapshot,
  isRefreshing = false,
  onBack,
  onRefreshLocation,
  onSyncShopAddress,
}) => {
  const [filterCat, setFilterCat] = useState<FilterCategory>('all');
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [syncedNotice, setSyncedNotice] = useState(false);

  const places = gpsLocation?.nearbyPlaces || [];
  const filteredPlaces = useMemo(
    () => (filterCat === 'all' ? places : places.filter((p) => p.category === filterCat)),
    [places, filterCat]
  );

  const selectedPlace =
    places.find((p) => p.id === selectedPlaceId) || null;

  return (
    <div className="flex-1 flex flex-col bg-black text-zinc-100 overflow-hidden">
      <AppHeader
        timeText={timeText}
        title="位置与 Google Maps"
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            disabled={isRefreshing}
            onClick={() => void onRefreshLocation()}
            aria-label="刷新实时定位"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-zinc-300 hover:bg-zinc-900 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        }
      />

      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3 phone-scroll pb-6">
        {/* Live Location & Load Tracking Card */}
        <div className="rounded-2xl bg-zinc-950 border border-zinc-800 p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>
                  {gpsLocation?.source === 'gps' ? '实时 GPS 已与 Google Maps 同步' : '定位同步待开启'} ·{' '}
                  {characterName} 可见你的行踪
                </span>
              </div>
              <div className="text-[14px] font-extrabold text-white mt-0.5 truncate">
                {gpsLocation ? gpsLocation.addressLabel : '尚未获取定位，请点击刷新开启定位权限'}
              </div>
              {gpsLocation && (
                <div className="text-[11px] text-zinc-400 tabular-nums mt-0.5">
                  坐标 {gpsLocation.lat.toFixed(5)}, {gpsLocation.lon.toFixed(5)}
                  {weatherSnapshot
                    ? ` · ${weatherSnapshot.conditionText} ${weatherSnapshot.tempC}°C`
                    : ''}
                </div>
              )}
            </div>
            <div className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 flex items-center justify-center shrink-0">
              {weatherSnapshot?.isRainy ? (
                <CloudRain className="w-4.5 h-4.5 text-sky-400" />
              ) : (
                <Sun className="w-4.5 h-4.5 text-amber-400" />
              )}
            </div>
          </div>

          {gpsLocation && (
            <div className="pt-0.5 space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  onSyncShopAddress(gpsLocation);
                  setSyncedNotice(true);
                  window.setTimeout(() => setSyncedNotice(false), 2200);
                }}
                className="w-full h-9 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-[11.5px] font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                {syncedNotice ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-400">已同步至商城默认收货地址</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>同步商城地址</span>
                  </>
                )}
              </button>
              <div className="text-[10.5px] text-zinc-500 text-center">
                你移动位置时地图会自动跟随更新，{characterName} 也会实时知道你的所在地点
              </div>
            </div>
          )}
        </div>

        {/* Real Google Maps Platform Interactive Map */}
        <div className="rounded-2xl bg-zinc-950 border border-zinc-800 overflow-hidden">
          {!gpsLocation ? (
            <div className="h-[270px] w-full bg-zinc-950 flex flex-col items-center justify-center p-5 text-center gap-2">
              <MapPin className="w-6 h-6 text-zinc-400" />
              <div className="text-xs font-bold text-white">
                需要你的浏览器定位权限以同步 Google Maps
              </div>
              <p className="text-[11px] text-zinc-400 max-w-[260px]">
                授权位置后，将会实时标出你所在的位置及周边餐厅、便利店、咖啡馆与公园。
              </p>
              <button
                type="button"
                disabled={isRefreshing}
                onClick={() => void onRefreshLocation()}
                className="mt-1 px-3.5 py-2 rounded-xl bg-white hover:bg-zinc-200 disabled:opacity-50 text-black text-[11.5px] font-extrabold"
              >
                {isRefreshing ? '定位获取中…' : '立即获取当前位置'}
              </button>
            </div>
          ) : !GOOGLE_MAPS_API_KEY ? (
            <div className="h-[270px] w-full bg-zinc-950 flex flex-col items-center justify-center p-5 text-center gap-2">
              <AlertTriangle className="w-6 h-6 text-amber-400" />
              <div className="text-xs font-bold text-white">
                尚未配置 Google Maps 密钥
              </div>
              <p className="text-[11px] text-zinc-400">
                请在环境设置中启用 Google Maps Platform 以显示实时地图。
              </p>
            </div>
          ) : (
            <APIProvider
              apiKey={GOOGLE_MAPS_API_KEY}
              libraries={['marker']}
              language="zh-CN"
            >
              <GoogleMapViewport
                gpsLocation={gpsLocation}
                characterName={characterName}
                places={filteredPlaces}
                selectedPlace={selectedPlace}
                onSelectPlace={(p) => setSelectedPlaceId(p.id)}
                onClearSelection={() => setSelectedPlaceId(null)}
              />
            </APIProvider>
          )}

          {/* Selected Pin Summary Bar */}
          {selectedPlace && (
            <div className="px-3.5 py-2.5 bg-zinc-950 border-t border-zinc-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${
                      CATEGORY_META[selectedPlace.category].badgeClass
                    }`}
                  >
                    {CATEGORY_META[selectedPlace.category].label}
                  </span>
                  <span className="text-xs font-extrabold text-white truncate">
                    {selectedPlace.name}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5 truncate">
                  {selectedPlace.formattedAddress || selectedPlace.street
                    ? `${selectedPlace.formattedAddress || selectedPlace.street} · `
                    : ''}
                  距离你约 {selectedPlace.distanceM} 米
                </div>
              </div>
              {selectedPlace.googleMapsUri ? (
                <a
                  href={selectedPlace.googleMapsUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="在 Google Maps 中导航"
                  className="w-8 h-8 rounded-xl bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center text-zinc-200 shrink-0"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              ) : (
                <Navigation className="w-4 h-4 text-zinc-400 shrink-0" />
              )}
            </div>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {(
            [
              { id: 'all', label: `全部 (${places.length})` },
              { id: 'restaurant', label: '餐厅' },
              { id: 'convenience', label: '便利店' },
              { id: 'cafe', label: '咖啡馆' },
              { id: 'park', label: '公园' },
            ] as Array<{ id: FilterCategory; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterCat(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-[11.5px] font-bold border whitespace-nowrap transition-colors ${
                filterCat === tab.id
                  ? 'bg-white text-black border-white'
                  : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Nearby Places List */}
        <div className="space-y-2">
          {filteredPlaces.length === 0 ? (
            <div className="rounded-2xl bg-zinc-950 border border-zinc-800 p-6 text-center text-xs text-zinc-500">
              {gpsLocation
                ? '当前分类下附近暂无地点，可以切换“全部”或点右上角重新同步。'
                : '获取定位后将自动同步你在 Google Maps 周围的餐厅、便利店等地点。'}
            </div>
          ) : (
            filteredPlaces.map((p) => {
              const meta = CATEGORY_META[p.category];
              const isSelected = selectedPlace?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPlaceId(p.id)}
                  className={`w-full rounded-2xl bg-zinc-950 border p-3 flex items-center gap-3 text-left transition-all ${
                    isSelected
                      ? 'border-white'
                      : 'border-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${meta.badgeClass}`}
                  >
                    <CategoryIcon category={p.category} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-extrabold text-white truncate">{p.name}</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-zinc-900 text-zinc-400 shrink-0">
                        {meta.label}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                      {p.street || p.formattedAddress || gpsLocation?.district || '附近地点'}
                    </div>
                  </div>
                  <div className="text-xs font-bold tabular-nums text-zinc-300 shrink-0">
                    {p.distanceM}m
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
