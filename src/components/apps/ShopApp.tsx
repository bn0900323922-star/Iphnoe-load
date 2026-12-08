import React, { useMemo, useState } from 'react';
import {
  Search,
  ShoppingBag,
  ShoppingCart,
  MapPin,
  User,
  Check,
  Gift,
  HandCoins,
  Plus,
  Trash2,
  Shuffle,
  X,
  ChevronRight,
  PackageCheck,
} from 'lucide-react';
import {
  FICTIONAL_DISTRICT_POOL,
  SHOP_CATEGORIES,
  SHOP_CATALOG,
  ShopCategory,
  ShopProduct,
} from '../../data/shopCatalog';
import { CharacterCard, FamilyCardInfo, ShopAddress, ShopOrder } from '../../types';
import { AppHeader } from '../AppHeader';
import { AddressMapImage, ProductPhoto } from './ShopVisuals';
import { PaymentTicketModal } from './ChatInteractiveModals';

interface ShopAppProps {
  timeText: string;
  activeCharacter: CharacterCard;
  walletBalance: number;
  familyCard?: FamilyCardInfo;
  cart: Array<{ productId: string; quantity: number }>;
  orders: ShopOrder[];
  addresses: ShopAddress[];
  pendingProductJump?: { query: string; seq: number } | null;
  onBack: () => void;
  onUpdateCart: (next: Array<{ productId: string; quantity: number }>) => void;
  onUpdateAddresses: (next: ShopAddress[]) => void;
  onSelfPurchase: (
    items: Array<{ product: ShopProduct; qty: number }>,
    address: ShopAddress,
    usedFamilyCard?: boolean
  ) => void;
  onGiftToCharacter: (
    product: ShopProduct,
    address: ShopAddress,
    usedFamilyCard?: boolean
  ) => void;
  onRequestProxyPay: (product: ShopProduct, address: ShopAddress) => void;
  onTopUpBalance?: () => void;
  onGoToChat: () => void;
}

export const ShopApp: React.FC<ShopAppProps> = ({
  timeText,
  activeCharacter,
  walletBalance,
  familyCard,
  cart,
  orders,
  addresses,
  pendingProductJump,
  onBack,
  onUpdateCart,
  onUpdateAddresses,
  onSelfPurchase,
  onGiftToCharacter,
  onRequestProxyPay,
  onGoToChat,
}) => {
  const [navTab, setNavTab] = useState<'mall' | 'orders' | 'cart' | 'mine'>('mall');
  const [category, setCategory] = useState<'全部' | ShopCategory>('全部');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'latest' | 'hot'>('latest');
  const [visibleLimit, setVisibleLimit] = useState(40);
  const [selectedProduct, setSelectedProduct] = useState<ShopProduct | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState(addresses[0]?.id || '');
  const [paySheetMode, setPaySheetMode] = useState<
    null | { kind: 'self_single' | 'gift' | 'cart'; product?: ShopProduct }
  >(null);
  const [deductToast, setDeductToast] = useState('');
  const [editingAddress, setEditingAddress] = useState(false);
  const [newRecipient, setNewRecipient] = useState('');
  const [newDistrict, setNewDistrict] = useState(FICTIONAL_DISTRICT_POOL[0]);
  const [newStreet, setNewStreet] = useState('');

  const currentAddress =
    addresses.find((a) => a.id === selectedAddressId) ||
    addresses.find((a) => a.id === 'addr_gps_sync') ||
    addresses[0];

  const lastHandledJumpSeqRef = React.useRef(0);

  React.useEffect(() => {
    const gpsAddr = addresses.find((a) => a.id === 'addr_gps_sync');
    if (gpsAddr && (!selectedAddressId || selectedAddressId === 'addr_default_1')) {
      setSelectedAddressId(gpsAddr.id);
    }
  }, [addresses, selectedAddressId]);

  React.useEffect(() => {
    if (!pendingProductJump || pendingProductJump.seq <= lastHandledJumpSeqRef.current) return;
    lastHandledJumpSeqRef.current = pendingProductJump.seq;

    const rawQ = String(pendingProductJump.query || '').trim().toLowerCase();
    setNavTab('mall');
    setPaySheetMode(null);
    if (!rawQ) return;

    // Split keywords and find matching products (random among matches if generic like 蛋糕)
    const tokens = rawQ
      .replace(/(我想吃|想吃|想要|想喝|买|带我去|帮我挑|看看|一个|一份|随机)/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    const searchTerm = tokens[0] || rawQ;

    const matches = SHOP_CATALOG.filter((p) => {
      const hay = `${p.name} ${p.category} ${p.description} ${p.tagLabel || ''}`.toLowerCase();
      if (hay.includes(searchTerm)) return true;
      if (searchTerm.includes('甜点') || searchTerm.includes('甜品')) {
        return hay.includes('蛋糕') || hay.includes('甜点');
      }
      if (searchTerm.includes('喝') || searchTerm.includes('水') || searchTerm.includes('饮')) {
        return hay.includes('咖啡') || hay.includes('苏打') || hay.includes('茶') || hay.includes('保温杯');
      }
      if (searchTerm.includes('饿') || searchTerm.includes('夜宵') || searchTerm.includes('饭')) {
        return p.category === '零食夜宵';
      }
      return false;
    });

    const pool = matches.length > 0 ? matches : SHOP_CATALOG;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    if (picked) {
      setCategory(picked.category);
      setQuery('');
      setSelectedProduct(picked);
      setDeductToast(`Load 穿梭为你挑了「${picked.name}」`);
      window.setTimeout(() => setDeductToast(''), 3200);
    }
  }, [pendingProductJump]);

  const featuredProducts = useMemo(
    () => SHOP_CATALOG.filter((p) => p.featured).slice(0, 10),
    []
  );
  const hotProducts = useMemo(
    () => SHOP_CATALOG.filter((p) => p.hot).slice(0, 10),
    []
  );

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const excludeSpotlightIds =
      category === '全部' && !q
        ? new Set([
            ...featuredProducts.map((p) => p.id),
            ...hotProducts.map((p) => p.id),
          ])
        : null;

    const list = SHOP_CATALOG.filter((p) => {
      if (excludeSpotlightIds && excludeSpotlightIds.has(p.id)) return false;
      if (category !== '全部' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.shopName.toLowerCase().includes(q)
      );
    });
    if (sortBy === 'hot') {
      return [...list].sort((a, b) => b.soldCount - a.soldCount);
    }
    return list;
  }, [category, query, sortBy, featuredProducts, hotProducts]);

  const cartItems = useMemo(
    () =>
      cart
        .map((c) => ({
          qty: c.quantity,
          product: SHOP_CATALOG.find((p) => p.id === c.productId),
        }))
        .filter((x): x is { qty: number; product: ShopProduct } => Boolean(x.product)),
    [cart]
  );

  const cartTotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.product.price * item.qty, 0),
    [cartItems]
  );

  const cartTotalCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const showToast = (msg: string) => {
    setDeductToast(msg);
    setTimeout(() => setDeductToast(''), 3000);
  };

  const addToCart = (productId: string) => {
    const existing = cart.find((c) => c.productId === productId);
    if (existing) {
      onUpdateCart(
        cart.map((c) => (c.productId === productId ? { ...c, quantity: c.quantity + 1 } : c))
      );
    } else {
      onUpdateCart([...cart, { productId, quantity: 1 }]);
    }
    showToast('已加入购物车');
  };

  const handleRandomDistrict = () => {
    const idx = Math.floor(Math.random() * FICTIONAL_DISTRICT_POOL.length);
    setNewDistrict(FICTIONAL_DISTRICT_POOL[idx]);
  };

  const handleSaveNewAddress = () => {
    if (!newRecipient.trim() || !newStreet.trim()) return;
    const addr: ShopAddress = {
      id: `addr_${Date.now()}`,
      recipient: newRecipient.trim(),
      phone: '139****' + String(Math.floor(1000 + Math.random() * 9000)),
      districtName: newDistrict.trim() || FICTIONAL_DISTRICT_POOL[0],
      streetDetail: newStreet.trim(),
      mapSeed: Math.floor(Math.random() * 900) + 100,
    };
    onUpdateAddresses([addr, ...addresses]);
    setSelectedAddressId(addr.id);
    setEditingAddress(false);
    setNewRecipient('');
    setNewStreet('');
  };

  const handleTopBack = () => {
    if (paySheetMode) {
      setPaySheetMode(null);
      return;
    }
    if (selectedProduct) {
      setSelectedProduct(null);
      return;
    }
    if (editingAddress) {
      setEditingAddress(false);
      return;
    }
    if (navTab !== 'mall') {
      setNavTab('mall');
      return;
    }
    onBack();
  };

  return (
    <div className="flex-1 flex flex-col bg-black text-zinc-100 overflow-hidden relative">
      <AppHeader
        timeText={timeText}
        title={
          navTab === 'cart'
            ? '购物车'
            : navTab === 'orders'
            ? '地址与订单'
            : navTab === 'mine'
            ? '我的商城'
            : '商城'
        }
        backLabel="返回"
        onBack={handleTopBack}
        rightSlot={
          <button
            type="button"
            aria-label={`打开购物车，当前 ${cartTotalCount} 件商品`}
            onClick={() => setNavTab('cart')}
            className={`relative min-w-[44px] min-h-[44px] px-2 flex items-center justify-center rounded-xl transition-colors ${
              navTab === 'cart'
                ? 'bg-rose-500/20 text-rose-400'
                : 'text-zinc-300 hover:bg-zinc-900'
            }`}
          >
            <ShoppingCart className="w-5 h-5" />
            {cartTotalCount > 0 && (
              <span className="absolute top-1.5 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold tabular-nums flex items-center justify-center leading-none">
                {cartTotalCount > 99 ? '99+' : cartTotalCount}
              </span>
            )}
          </button>
        }
      />

      {deductToast && (
        <div className="mx-3 mt-2 px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-white text-xs font-bold flex items-center justify-between gap-2 shadow-md z-30 shrink-0">
          <span className="flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            {deductToast}
          </span>
          <button
            type="button"
            onClick={() => setDeductToast('')}
            className="text-white/70 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {navTab === 'mall' && (
        <>
          {/* Category Tabs */}
          <div className="bg-zinc-950 border-b border-zinc-800 px-3 pt-2 pb-1.5 overflow-x-auto flex items-center gap-4 shrink-0">
            {SHOP_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  setVisibleLimit(40);
                }}
                className={`pb-1.5 text-xs font-bold whitespace-nowrap border-b-2 transition-colors shrink-0 ${
                  category === cat
                    ? 'text-white border-white'
                    : 'text-zinc-500 border-transparent hover:text-zinc-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="bg-zinc-950 px-3 py-2 border-b border-zinc-900 shrink-0">
            <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5">
              <Search className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜点想买的东西…"
                className="flex-1 bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4 phone-scroll pb-4 bg-black">
            {/* Spotlights only when viewing All & empty query */}
            {category === '全部' && !query.trim() && (
              <>
                <section className="space-y-2">
                  <div className="flex items-center justify-between px-0.5">
                    <h2 className="text-sm font-extrabold text-white">官方精选</h2>
                    <span className="text-[11px] text-zinc-500">日常好物</span>
                  </div>
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {featuredProducts.map((p) => (
                      <button
                        key={`feat_${p.id}`}
                        type="button"
                        onClick={() => setSelectedProduct(p)}
                        className="group w-[132px] shrink-0 bg-zinc-950 rounded-2xl border border-zinc-800 overflow-hidden text-left shadow-sm"
                      >
                        <ProductPhoto
                          imageUrl={p.imageUrl}
                          alt={p.name}
                          productId={p.id}
                          shape={p.shape}
                          tagLabel={p.tagLabel}
                          accentColor={p.accentColor}
                          bgTint={p.bgTint}
                          className="w-full h-24"
                        />
                        <div className="p-2.5 space-y-1">
                          <div className="text-xs font-bold text-zinc-100 truncate">
                            {p.name}
                          </div>
                          <div className="text-[10px] text-zinc-500 tabular-nums">
                            已售 {p.soldCount}
                          </div>
                          <div className="text-xs font-extrabold text-white tabular-nums">
                            ¥{p.price.toFixed(2)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="space-y-2">
                  <div className="flex items-center justify-between px-0.5">
                    <h2 className="text-sm font-extrabold text-white">热门好物</h2>
                    <span className="text-[11px] text-zinc-500">支持代付 / 送礼</span>
                  </div>
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {hotProducts.map((p) => (
                      <button
                        key={`hot_${p.id}`}
                        type="button"
                        onClick={() => setSelectedProduct(p)}
                        className="group w-[132px] shrink-0 bg-zinc-950 rounded-2xl border border-zinc-800 overflow-hidden text-left shadow-sm"
                      >
                        <ProductPhoto
                          imageUrl={p.imageUrl}
                          alt={p.name}
                          productId={p.id}
                          shape={p.shape}
                          tagLabel={p.tagLabel}
                          accentColor={p.accentColor}
                          bgTint={p.bgTint}
                          className="w-full h-24"
                        />
                        <div className="p-2.5 space-y-1">
                          <div className="text-xs font-bold text-zinc-100 truncate">
                            {p.name}
                          </div>
                          <div className="text-[10px] text-zinc-500 truncate">{p.shopName}</div>
                          <div className="text-xs font-extrabold text-white tabular-nums">
                            ¥{p.price.toFixed(2)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              </>
            )}

            {/* Main 2-column Product Grid */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-sm font-extrabold text-white">
                  {category === '全部' ? '全部商品' : category} ({filteredProducts.length})
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSortBy('latest')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      sortBy === 'latest'
                        ? 'bg-white text-black'
                        : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    最新
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortBy('hot')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      sortBy === 'hot'
                        ? 'bg-white text-black'
                        : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    最热
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {filteredProducts.slice(0, visibleLimit).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedProduct(p)}
                    className="group bg-zinc-950 rounded-2xl border border-zinc-800 overflow-hidden text-left shadow-sm hover:border-zinc-600 transition-colors flex flex-col"
                  >
                    <ProductPhoto
                      imageUrl={p.imageUrl}
                      alt={p.name}
                      productId={p.id}
                      shape={p.shape}
                      tagLabel={p.tagLabel}
                      accentColor={p.accentColor}
                      bgTint={p.bgTint}
                      className="w-full h-28"
                    />
                    <div className="p-2.5 flex-1 flex flex-col justify-between gap-1.5">
                      <div>
                        <div className="text-xs font-bold text-zinc-100 line-clamp-2 leading-snug">
                          {p.name}
                        </div>
                        <div className="text-[10px] text-zinc-500 mt-1 truncate">
                          {p.category} · {p.shopName}
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-0.5">
                        <span className="text-sm font-extrabold text-white tabular-nums">
                          ¥{p.price.toFixed(2)}
                        </span>
                        <span className="text-[10px] text-zinc-500 tabular-nums">
                          售{p.soldCount}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {visibleLimit < filteredProducts.length && (
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + 60)}
                  className="w-full h-10 rounded-xl bg-zinc-950 border border-zinc-800 text-xs font-bold text-zinc-300 hover:bg-zinc-900"
                >
                  加载更多商品（剩余 {filteredProducts.length - visibleLimit} 件）
                </button>
              )}
            </section>
          </div>
        </>
      )}

      {navTab === 'orders' && (
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3 phone-scroll bg-black">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                收货地址与虚拟地图 ({addresses.length})
              </span>
              <button
                type="button"
                onClick={() => setEditingAddress(!editingAddress)}
                className="text-xs font-bold text-zinc-300 underline underline-offset-2"
              >
                {editingAddress ? '取消' : '新增地址'}
              </button>
            </div>

            {editingAddress && (
              <div className="p-3 bg-zinc-900 border border-zinc-800 rounded-xl space-y-2">
                <input
                  type="text"
                  value={newRecipient}
                  onChange={(e) => setNewRecipient(e.target.value)}
                  placeholder="收件人称呼（如：我 / Load）"
                  className="w-full px-3 py-2 text-xs bg-black border border-zinc-700 rounded-lg text-white placeholder:text-zinc-500"
                />
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newDistrict}
                    onChange={(e) => setNewDistrict(e.target.value)}
                    placeholder="虚构片区/路名"
                    className="flex-1 px-3 py-2 text-xs bg-black border border-zinc-700 rounded-lg text-white"
                  />
                  <button
                    type="button"
                    onClick={handleRandomDistrict}
                    className="px-2.5 rounded-lg bg-zinc-800 border border-zinc-700 text-xs text-zinc-200 flex items-center gap-1 shrink-0"
                  >
                    <Shuffle className="w-3 h-3" />
                    随机
                  </button>
                </div>
                <input
                  type="text"
                  value={newStreet}
                  onChange={(e) => setNewStreet(e.target.value)}
                  placeholder="详细门牌号（如：7栋 302室）"
                  className="w-full px-3 py-2 text-xs bg-black border border-zinc-700 rounded-lg text-white placeholder:text-zinc-500"
                />
                <button
                  type="button"
                  onClick={handleSaveNewAddress}
                  className="w-full h-9 rounded-lg bg-white text-black text-xs font-extrabold"
                >
                  保存地址与地图坐标
                </button>
              </div>
            )}

            {addresses.map((addr) => (
              <div
                key={addr.id}
                onClick={() => setSelectedAddressId(addr.id)}
                className={`p-3 rounded-xl border space-y-2 cursor-pointer ${
                  currentAddress?.id === addr.id
                    ? 'border-white bg-zinc-900'
                    : 'border-zinc-800 bg-zinc-950'
                }`}
              >
                <AddressMapImage districtName={addr.districtName} seed={addr.mapSeed} />
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <span>
                      {addr.recipient} · {addr.phone}
                    </span>
                    {addr.id === 'addr_gps_sync' && (
                      <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 text-[10px] font-bold">
                        定位同步
                      </span>
                    )}
                  </span>
                  {currentAddress?.id === addr.id && (
                    <span className="text-[11px] font-bold text-emerald-400">当前使用</span>
                  )}
                </div>
                <p className="text-[11px] text-zinc-400">
                  {addr.districtName} {addr.streetDetail}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold text-zinc-400 px-1">
              虚拟订单记录 ({orders.length})
            </h3>
            {orders.length === 0 ? (
              <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6 text-center text-xs text-zinc-500">
                暂无下单记录，去商城挑点东西吧
              </div>
            ) : (
              orders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-zinc-100 flex items-center gap-1">
                      <PackageCheck className="w-3.5 h-3.5 text-emerald-400" />
                      {ord.mode === 'char_gift_to_user'
                        ? `${activeCharacter.name} 从商城买给你的礼物`
                        : ord.mode === 'gift_for_char'
                        ? `送给 ${activeCharacter.name}`
                        : ord.mode === 'char_pay'
                        ? `请 ${activeCharacter.name} 代付`
                        : '自购虚拟商品'}
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      {ord.status === 'paid_by_char'
                        ? `${activeCharacter.name} 已代付`
                        : ord.status === 'waiting_char_pay'
                        ? '待对方回复确认'
                        : '已扣款 · 备货中'}
                    </span>
                  </div>
                  <div className="text-xs text-white font-bold">
                    {ord.productName} × {ord.quantity}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span className="truncate max-w-[200px]">
                      发货至：{ord.address.districtName}
                    </span>
                    <span className="font-extrabold text-white tabular-nums">
                      ¥{(ord.price * ord.quantity).toFixed(2)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {navTab === 'cart' && (
        <div className="flex-1 flex flex-col overflow-hidden bg-black">
          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5 phone-scroll">
            {cartItems.length === 0 ? (
              <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-8 text-center text-xs text-zinc-500">
                购物车还是空的，去商城逛逛吧
              </div>
            ) : (
              cartItems.map(({ product, qty }) => (
                <div
                  key={product.id}
                  className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 flex items-center gap-3"
                >
                  <ProductPhoto
                    imageUrl={product.imageUrl}
                    alt={product.name}
                    productId={product.id}
                    shape={product.shape}
                    tagLabel={product.tagLabel}
                    accentColor={product.accentColor}
                    bgTint={product.bgTint}
                    className="w-16 h-16 rounded-xl shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-white truncate">
                      {product.name}
                    </div>
                    <div className="text-xs font-extrabold text-zinc-300 tabular-nums mt-1">
                      ¥{product.price.toFixed(2)} × {qty}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="移出购物车"
                    onClick={() =>
                      onUpdateCart(cart.filter((c) => c.productId !== product.id))
                    }
                    className="p-2 text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          {cartItems.length > 0 && (
            <div className="bg-zinc-950 border-t border-zinc-800 p-3 flex items-center justify-between gap-3 shrink-0">
              <div>
                <div className="text-[11px] text-zinc-500">虚拟合计</div>
                <div className="text-base font-extrabold text-white tabular-nums">
                  ¥{cartTotal.toFixed(2)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPaySheetMode({ kind: 'cart' })}
                className="h-10 px-5 rounded-full bg-white text-black text-xs font-extrabold"
              >
                去付款 ({cartItems.length})
              </button>
            </div>
          )}
        </div>
      )}

      {navTab === 'mine' && (
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3 phone-scroll bg-black">
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 space-y-2">
            <div className="text-xs text-zinc-500">虚拟商城账户</div>
            <div className="text-2xl font-extrabold text-white tabular-nums">
              ¥{walletBalance.toFixed(2)}
            </div>
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              所有商品、订单与地址均为虚拟体验，扣款将同步记录至桌面「钱包」账单，送礼或代付会直接发送卡片到微信聊天。如需充值请前往聊天室联系银行客服。
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToChat}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between text-xs font-bold text-white"
          >
            <span>前往与 {activeCharacter.name} 的微信查看互动</span>
            <ChevronRight className="w-4 h-4 text-zinc-500" />
          </button>
        </div>
      )}

      {/* Bottom Tab Bar */}
      <div className="bg-zinc-950 border-t border-zinc-800 grid grid-cols-4 h-14 shrink-0">
        {[
          { id: 'mall' as const, label: '商城', icon: <ShoppingBag className="w-4 h-4" /> },
          { id: 'orders' as const, label: '地址与单', icon: <MapPin className="w-4 h-4" /> },
          {
            id: 'cart' as const,
            label: `购物车${cart.length ? `(${cart.length})` : ''}`,
            icon: <ShoppingCart className="w-4 h-4" />,
          },
          { id: 'mine' as const, label: '我的', icon: <User className="w-4 h-4" /> },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setNavTab(tab.id)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors ${
              navTab === tab.id ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Product Detail Bottom Sheet */}
      {selectedProduct && currentAddress && (
        <div
          className="absolute inset-0 z-30 bg-black/70 backdrop-blur-xs flex items-end justify-center"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[88%] bg-zinc-950 border-t border-zinc-800 rounded-t-[28px] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="overflow-y-auto p-4 space-y-3.5 phone-scroll">
              <div className="relative rounded-2xl overflow-hidden border border-zinc-800">
                <ProductPhoto
                  imageUrl={selectedProduct.imageUrl}
                  alt={selectedProduct.name}
                  productId={selectedProduct.id}
                  shape={selectedProduct.shape}
                  tagLabel={selectedProduct.tagLabel}
                  accentColor={selectedProduct.accentColor}
                  bgTint={selectedProduct.bgTint}
                  className="w-full h-44"
                />
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xl font-extrabold text-white tabular-nums">
                      ¥{selectedProduct.price.toFixed(2)}
                    </span>
                    <span className="text-[11px] font-bold text-zinc-500">
                      明码标价 · 虚拟免运费
                    </span>
                  </div>
                  <span className="text-[11px] text-zinc-500">
                    已售 {selectedProduct.soldCount}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-1">
                  {selectedProduct.category} · {selectedProduct.shopName}
                </div>
                <h3 className="text-base font-extrabold text-white mt-1">
                  {selectedProduct.name}
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed mt-1">
                  {selectedProduct.description}
                </p>
              </div>

              {/* Shipping Address + Fictional Map Card */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-zinc-200">发货地址（虚拟地图）</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProduct(null);
                      setNavTab('orders');
                    }}
                    className="text-zinc-400 underline underline-offset-2"
                  >
                    切换/管理地址
                  </button>
                </div>
                <AddressMapImage
                  districtName={currentAddress.districtName}
                  seed={currentAddress.mapSeed}
                />
                <div className="text-[11px] text-zinc-400">
                  收件人：{currentAddress.recipient} · {currentAddress.districtName}{' '}
                  {currentAddress.streetDetail}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="p-3 border-t border-zinc-800 bg-zinc-950 space-y-2 shrink-0">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPaySheetMode({ kind: 'gift', product: selectedProduct });
                    setSelectedProduct(null);
                  }}
                  className="h-10 rounded-xl border border-zinc-700 text-zinc-200 text-xs font-bold flex items-center justify-center gap-1 hover:bg-zinc-900"
                >
                  <Gift className="w-3.5 h-3.5" />
                  <span>帮 {activeCharacter.name} 买</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRequestProxyPay(selectedProduct, currentAddress);
                    showToast(`已向 ${activeCharacter.name} 发送代付请求`);
                    setSelectedProduct(null);
                    onGoToChat();
                  }}
                  className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1"
                >
                  <HandCoins className="w-3.5 h-3.5" />
                  <span>请 {activeCharacter.name} 代付</span>
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => addToCart(selectedProduct.id)}
                  className="col-span-1 h-10 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs font-bold flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>加购</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaySheetMode({ kind: 'self_single', product: selectedProduct });
                    setSelectedProduct(null);
                  }}
                  className="col-span-2 h-10 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-extrabold"
                >
                  立即购买（¥{selectedProduct.price.toFixed(2)}）
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Payment Confirmation Sheet with PIN Keypad & Family Card Toggle */}
      {paySheetMode && currentAddress && (
        <PaymentTicketModal
          mode="transfer"
          recipientName={
            paySheetMode.kind === 'gift'
              ? `送给 ${activeCharacter.name} · 虚拟商城`
              : '虚拟商城订单'
          }
          balance={walletBalance}
          familyCardBound={Boolean(familyCard?.bound)}
          familyCardRemaining={
            familyCard
              ? Math.max(0, familyCard.monthlyLimit - familyCard.monthlySpent)
              : 0
          }
          familyCardOwnerName={activeCharacter.nickname || activeCharacter.name}
          initialAmount={
            paySheetMode.kind === 'cart'
              ? cartTotal
              : paySheetMode.product?.price || 0
          }
          initialNote={
            paySheetMode.kind === 'cart'
              ? `商城结算 ${cartItems.length} 件商品`
              : paySheetMode.product?.name || '商品购买'
          }
          skipAmountStep
          onClose={() => setPaySheetMode(null)}
          onConfirm={(_payload, usedFamilyCard) => {
            const payViaLabel = usedFamilyCard
              ? `${activeCharacter.name} 的亲属卡已买单`
              : '已从钱包扣款';
            if (paySheetMode.kind === 'cart') {
              onSelfPurchase(cartItems, currentAddress, usedFamilyCard);
              showToast(`${payViaLabel} ¥${cartTotal.toFixed(2)}，发往 ${currentAddress.districtName}`);
              onUpdateCart([]);
            } else if (paySheetMode.kind === 'self_single' && paySheetMode.product) {
              onSelfPurchase([{ product: paySheetMode.product, qty: 1 }], currentAddress, usedFamilyCard);
              showToast(
                `${payViaLabel} ¥${paySheetMode.product.price.toFixed(2)}，发往 ${currentAddress.districtName}`
              );
            } else if (paySheetMode.kind === 'gift' && paySheetMode.product) {
              onGiftToCharacter(paySheetMode.product, currentAddress, usedFamilyCard);
              showToast(
                `${payViaLabel} ¥${paySheetMode.product.price.toFixed(2)}，礼物已发到 💬 对话`
              );
            }
            setPaySheetMode(null);
          }}
        />
      )}
    </div>
  );
};
