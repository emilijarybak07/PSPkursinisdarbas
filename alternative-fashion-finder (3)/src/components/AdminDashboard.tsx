import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  ImageOff,
  LayoutDashboard,
  Package,
  PlusSquare,
  RefreshCw,
  Search,
  Tags,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  ApiError,
  adminCreateBrandApi,
  adminUpdateProductApi,
  fetchAdminBrandsApi,
  fetchAdminOverviewApi,
  fetchAdminProductsApi,
  fetchAdminUsersApi,
} from '../services/apiClient.ts';
import type {
  AdminBrandItemDTO,
  AdminOverviewDTO,
  AdminProductItemDTO,
  AdminRegularUserDTO,
  AestheticDTO,
  PriceSegmentDTO,
} from '../types/fashion.ts';
import { StatusBanner } from './StatusBanner.tsx';

export type AdminTab = 'overview' | 'users' | 'brands' | 'products' | 'add-brand';

interface AdminDashboardProps {
  adminEmail: string;
  aesthetics: AestheticDTO[];
  priceSegments: PriceSegmentDTO[];
  onAdminUpdateBrand: (
    brandId: number,
    updates: { popularityScore: number; priceSegmentId: number },
  ) => Promise<void>;
  onRefreshCatalog: () => Promise<void>;
  onClientView: () => void;
  onSignOut: () => void;
}

const ADMIN_TABS: Array<{
  id: AdminTab;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'brands', label: 'Brands', icon: Tags },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'add-brand', label: 'Add Brand', icon: PlusSquare },
];

const PAGE_LIMIT = 20;

function formatShortDate(iso: string | null): string {
  if (!iso) return 'Never';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getSafeAdminErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return 'Session expired. Please sign in again.';
    if (err.status === 403) return 'Admin permissions are required for this action.';
    return err.message || fallback;
  }
  return err instanceof Error ? err.message : fallback;
}

export function AdminDashboard({
  adminEmail,
  aesthetics,
  priceSegments,
  onAdminUpdateBrand,
  onRefreshCatalog,
  onClientView,
  onSignOut,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [banner, setBanner] = useState<{
    tone: 'success' | 'error' | 'warning';
    title: string;
    message: string;
  } | null>(null);

  // Overview state
  const [overview, setOverview] = useState<AdminOverviewDTO | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  // Users state
  const [usersList, setUsersList] = useState<AdminRegularUserDTO[]>([]);
  const [usersLoaded, setUsersLoaded] = useState(false);
  const [usersLoading, setUsersLoading] = useState(false);

  // Brands paginated state
  const [brandSearchInput, setBrandSearchInput] = useState('');
  const [brandSearchApplied, setBrandSearchApplied] = useState('');
  const [brandSegmentFilter, setBrandSegmentFilter] = useState<number | ''>('');
  const [brandPage, setBrandPage] = useState(1);
  const [brandItems, setBrandItems] = useState<AdminBrandItemDTO[]>([]);
  const [brandTotal, setBrandTotal] = useState(0);
  const [brandsLoading, setBrandsLoading] = useState(false);
  const [editingBrandId, setEditingBrandId] = useState<number | null>(null);
  const [draftBrandScore, setDraftBrandScore] = useState<number>(50);
  const [draftBrandSegmentId, setDraftBrandSegmentId] = useState<number>(1);
  const [savingBrandId, setSavingBrandId] = useState<number | null>(null);

  // Products paginated state
  const [productSearchInput, setProductSearchInput] = useState('');
  const [productSearchApplied, setProductSearchApplied] = useState('');
  const [missingImageOnly, setMissingImageOnly] = useState(false);
  const [productPage, setProductPage] = useState(1);
  const [productItems, setProductItems] = useState<AdminProductItemDTO[]>([]);
  const [productTotal, setProductTotal] = useState(0);
  const [productsLoading, setProductsLoading] = useState(false);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [draftProductImageUrl, setDraftProductImageUrl] = useState('');
  const [draftProductPrice, setDraftProductPrice] = useState<string>('');
  const [savingProductId, setSavingProductId] = useState<number | null>(null);

  // Create Brand form state
  const [brandName, setBrandName] = useState('');
  const [originCountry, setOriginCountry] = useState('');
  const [foundedYear, setFoundedYear] = useState(String(new Date().getUTCFullYear()));
  const [primaryAesthetic, setPrimaryAesthetic] = useState(
    aesthetics[0]?.name ?? 'Scandinavian Minimalism',
  );
  const [priceSegmentId, setPriceSegmentId] = useState<number>(priceSegments[1]?.id ?? 2);
  const [popularityScore, setPopularityScore] = useState('35');
  const [monogram, setMonogram] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [signatureMaterialsText, setSignatureMaterialsText] = useState('');
  const [keyCharacteristicsText, setKeyCharacteristicsText] = useState('');
  const [creatingBrand, setCreatingBrand] = useState(false);

  useEffect(() => {
    if (aesthetics.length > 0 && !primaryAesthetic) {
      setPrimaryAesthetic(aesthetics[0].name);
    }
  }, [aesthetics, primaryAesthetic]);

  useEffect(() => {
    if (priceSegments.length > 0 && !priceSegments.some((s) => s.id === priceSegmentId)) {
      setPriceSegmentId(priceSegments[0].id);
    }
  }, [priceSegments, priceSegmentId]);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const data = await fetchAdminOverviewApi();
      setOverview(data);
    } catch (err) {
      setBanner({
        tone: 'error',
        title: 'Could not load overview',
        message: getSafeAdminErrorMessage(err, 'Unable to fetch catalog overview metrics.'),
      });
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    try {
      const data = await fetchAdminUsersApi();
      setUsersList(data.users);
      setUsersLoaded(true);
    } catch (err) {
      setBanner({
        tone: 'error',
        title: 'Could not load users',
        message: getSafeAdminErrorMessage(err, 'Unable to load registered user accounts.'),
      });
    } finally {
      setUsersLoading(false);
    }
  }, []);

  const loadBrands = useCallback(
    async (opts?: { search?: string; segmentId?: number | ''; page?: number }) => {
      setBrandsLoading(true);
      try {
        const search = opts?.search !== undefined ? opts.search : brandSearchApplied;
        const segmentId =
          opts?.segmentId !== undefined ? opts.segmentId : brandSegmentFilter;
        const page = opts?.page !== undefined ? opts.page : brandPage;
        const res = await fetchAdminBrandsApi({
          search,
          priceSegmentId: segmentId === '' ? undefined : segmentId,
          page,
          limit: PAGE_LIMIT,
        });
        setBrandItems(res.items);
        setBrandTotal(res.total);
      } catch (err) {
        setBanner({
          tone: 'error',
          title: 'Could not load brands',
          message: getSafeAdminErrorMessage(err, 'Unable to fetch paginated brands.'),
        });
      } finally {
        setBrandsLoading(false);
      }
    },
    [brandPage, brandSearchApplied, brandSegmentFilter],
  );

  const loadProducts = useCallback(
    async (opts?: { search?: string; missingOnly?: boolean; page?: number }) => {
      setProductsLoading(true);
      try {
        const search = opts?.search !== undefined ? opts.search : productSearchApplied;
        const missingOnly =
          opts?.missingOnly !== undefined ? opts.missingOnly : missingImageOnly;
        const page = opts?.page !== undefined ? opts.page : productPage;
        const res = await fetchAdminProductsApi({
          missingImageOnly: missingOnly,
          search,
          page,
          limit: PAGE_LIMIT,
        });
        setProductItems(res.items);
        setProductTotal(res.total);
      } catch (err) {
        setBanner({
          tone: 'error',
          title: 'Could not load products',
          message: getSafeAdminErrorMessage(err, 'Unable to fetch catalog products.'),
        });
      } finally {
        setProductsLoading(false);
      }
    },
    [missingImageOnly, productPage, productSearchApplied],
  );

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (activeTab === 'users' && !usersLoaded) {
      void loadUsers();
    } else if (activeTab === 'brands') {
      void loadBrands();
    } else if (activeTab === 'products') {
      void loadProducts();
    }
  }, [activeTab, loadBrands, loadProducts, loadUsers, usersLoaded]);

  useEffect(() => {
    if (!banner || banner.tone !== 'success') return;
    const timer = setTimeout(() => setBanner(null), 4000);
    return () => clearTimeout(timer);
  }, [banner]);

  function handleBrandFilterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBrandPage(1);
    setBrandSearchApplied(brandSearchInput);
    void loadBrands({ search: brandSearchInput, segmentId: brandSegmentFilter, page: 1 });
  }

  function handleProductFilterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setProductPage(1);
    setProductSearchApplied(productSearchInput);
    void loadProducts({ search: productSearchInput, missingOnly: missingImageOnly, page: 1 });
  }

  async function handleSaveBrandInline(brandId: number) {
    const safeScore = Math.max(0, Math.min(100, Math.round(draftBrandScore)));
    setSavingBrandId(brandId);
    try {
      await onAdminUpdateBrand(brandId, {
        popularityScore: safeScore,
        priceSegmentId: draftBrandSegmentId,
      });
      setEditingBrandId(null);
      setBanner({
        tone: 'success',
        title: 'Brand updated',
        message: 'Popularity score and price tier saved to PostgreSQL.',
      });
      await loadBrands();
    } catch (err) {
      setBanner({
        tone: 'error',
        title: 'Update failed',
        message: getSafeAdminErrorMessage(err, 'Could not save brand updates.'),
      });
    } finally {
      setSavingBrandId(null);
    }
  }

  async function handleSaveProductInline(productId: number) {
    const parsedPrice = Number(draftProductPrice);
    if (!Number.isInteger(parsedPrice) || parsedPrice < 1 || parsedPrice > 50000) {
      setBanner({
        tone: 'error',
        title: 'Invalid price',
        message: 'Product price must be a whole USD amount between 1 and 50000.',
      });
      return;
    }

    setSavingProductId(productId);
    try {
      const trimmedImage = draftProductImageUrl.trim();
      await adminUpdateProductApi(productId, {
        imageUrl: trimmedImage === '' ? null : trimmedImage,
        priceUsd: parsedPrice,
      });
      setEditingProductId(null);
      setBanner({
        tone: 'success',
        title: 'Product updated',
        message: 'Product image URL and price were saved.',
      });
      await Promise.all([loadProducts(), loadOverview(), onRefreshCatalog()]);
    } catch (err) {
      setBanner({
        tone: 'error',
        title: 'Product update failed',
        message: getSafeAdminErrorMessage(err, 'Could not update product.'),
      });
    } finally {
      setSavingProductId(null);
    }
  }

  async function handleCreateBrand(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);

    const parsedYear = Number(foundedYear);
    const parsedScore = Number(popularityScore);

    if (!brandName.trim() || !originCountry.trim() || !description.trim()) {
      setBanner({
        tone: 'error',
        title: 'Missing required fields',
        message: 'Brand name, origin country, and description are required.',
      });
      return;
    }

    setCreatingBrand(true);
    try {
      const signatureMaterials = signatureMaterialsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const keyCharacteristics = keyCharacteristicsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const { brand } = await adminCreateBrandApi({
        name: brandName.trim(),
        originCountry: originCountry.trim(),
        foundedYear: parsedYear,
        description: description.trim(),
        primaryAesthetic: primaryAesthetic.trim(),
        priceSegmentId,
        popularityScore: parsedScore,
        monogram: monogram.trim() || undefined,
        websiteUrl: websiteUrl.trim() || undefined,
        imageUrl: imageUrl.trim() || undefined,
        signatureMaterials,
        keyCharacteristics,
      });

      setBrandName('');
      setOriginCountry('');
      setDescription('');
      setMonogram('');
      setWebsiteUrl('');
      setImageUrl('');
      setSignatureMaterialsText('');
      setKeyCharacteristicsText('');
      setPopularityScore('35');

      setBanner({
        tone: 'success',
        title: `Added ${brand.name}`,
        message: 'Brand created in PostgreSQL and added to the live directory.',
      });

      await Promise.all([loadOverview(), loadBrands({ page: 1 }), onRefreshCatalog()]);
      setBrandPage(1);
      setActiveTab('brands');
    } catch (err) {
      setBanner({
        tone: 'error',
        title: 'Could not add brand',
        message: getSafeAdminErrorMessage(err, 'Unable to create brand.'),
      });
    } finally {
      setCreatingBrand(false);
    }
  }

  const brandTotalPages = Math.max(1, Math.ceil(brandTotal / PAGE_LIMIT));
  const brandStartIndex = brandTotal === 0 ? 0 : (brandPage - 1) * PAGE_LIMIT + 1;
  const brandEndIndex = Math.min(brandTotal, brandPage * PAGE_LIMIT);

  const productTotalPages = Math.max(1, Math.ceil(productTotal / PAGE_LIMIT));
  const productStartIndex = productTotal === 0 ? 0 : (productPage - 1) * PAGE_LIMIT + 1;
  const productEndIndex = Math.min(productTotal, productPage * PAGE_LIMIT);

  return (
    <div className="min-h-screen bg-[#0D0E11] text-[#F4F4F0] flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-zinc-800 lg:bg-[#121419]">
        <div className="border-b border-zinc-800 px-5 py-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#EAB308]">
            Admin Portal
          </p>
          <p className="font-display mt-1 text-lg font-bold tracking-tight text-[#F4F4F0]">
            AltFashion Control
          </p>
          <p className="mt-1 truncate text-xs text-zinc-400" title={adminEmail}>
            {adminEmail}
          </p>
        </div>

        <nav aria-label="Admin sections" className="flex-1 space-y-1 px-3 py-4">
          {ADMIN_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-[44px] w-full cursor-pointer items-center gap-3 rounded-sm px-3 py-2 text-left text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#15171C] text-[#F4F4F0] border-l-2 border-[#EAB308]'
                    : 'text-zinc-400 hover:bg-[#15171C]/60 hover:text-[#F4F4F0]'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#EAB308]' : ''}`} />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-zinc-800 p-4">
          <button
            type="button"
            onClick={onClientView}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-sm bg-[#EAB308] px-3 py-2 text-xs font-bold text-[#0D0E11] transition-colors hover:bg-[#FACC15]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Client View
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-sm border border-zinc-700 bg-[#15171C] px-3 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-zinc-500"
          >
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Top Header & Scrollable Section Tabs */}
      <header className="safe-area-top sticky top-0 z-30 border-b border-zinc-800 bg-[#121419]/95 backdrop-blur-sm lg:hidden">
        <div className="flex items-center justify-between gap-2 px-3.5 py-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#EAB308]">
              Admin Portal
            </p>
            <p className="font-display truncate text-base font-bold text-[#F4F4F0]">
              AltFashion Control
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClientView}
              className="flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-sm bg-[#EAB308] px-3 py-2 text-xs font-bold text-[#0D0E11] hover:bg-[#FACC15] whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Client View
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[40px] cursor-pointer rounded-sm border border-zinc-700 bg-[#15171C] px-3 py-2 text-xs font-semibold text-[#F4F4F0] hover:border-zinc-500 whitespace-nowrap"
            >
              Sign Out
            </button>
          </div>
        </div>

        <nav
          aria-label="Mobile admin sections"
          className="flex items-center gap-1 overflow-x-auto border-t border-zinc-800 px-2.5 py-1.5"
        >
          {ADMIN_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-sm px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-[#15171C] text-[#F4F4F0] border-b-2 border-[#EAB308]'
                    : 'text-zinc-400 hover:text-[#F4F4F0]'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-[#EAB308]' : ''}`} />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Admin Content Area */}
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-5xl space-y-6">
          {banner && (
            <StatusBanner
              tone={banner.tone}
              title={banner.title}
              message={banner.message}
              onDismiss={() => setBanner(null)}
            />
          )}

          {/* 1. OVERVIEW SECTION */}
          {activeTab === 'overview' && (
            <section className="space-y-6">
              <div className="flex flex-col justify-between gap-3 border-b border-zinc-800 pb-5 sm:flex-row sm:items-end">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#EAB308]">
                    Catalog &amp; Activity Snapshot
                  </p>
                  <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#F4F4F0] sm:text-3xl">
                    Workspace Overview
                  </h1>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void loadOverview()}
                    disabled={overviewLoading}
                    className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-sm border border-zinc-700 bg-[#15171C] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:border-zinc-500 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${overviewLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('add-brand')}
                    className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-sm bg-[#EAB308] px-4 py-2 text-xs font-bold text-[#0D0E11] hover:bg-[#FACC15]"
                  >
                    <PlusSquare className="h-3.5 w-3.5" />
                    Add Brand
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMissingImageOnly(true);
                      setProductPage(1);
                      setActiveTab('products');
                    }}
                    className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-sm border border-zinc-700 bg-[#15171C] px-4 py-2 text-xs font-semibold text-[#F4F4F0] hover:border-[#EAB308]"
                  >
                    <ImageOff className="h-3.5 w-3.5 text-[#EAB308]" />
                    Fix Missing Images
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
                <div className="rounded-sm border border-zinc-800 bg-[#15171C] p-4">
                  <p className="text-xs text-zinc-400">Brands</p>
                  <p className="font-mono-tabular mt-2 text-2xl font-bold text-[#F4F4F0]">
                    {overview ? overview.totalBrands : '—'}
                  </p>
                </div>
                <div className="rounded-sm border border-zinc-800 bg-[#15171C] p-4">
                  <p className="text-xs text-zinc-400">Products</p>
                  <p className="font-mono-tabular mt-2 text-2xl font-bold text-[#F4F4F0]">
                    {overview ? overview.totalProducts : '—'}
                  </p>
                  {overview && (
                    <p className="font-mono-tabular mt-1 text-[11px] text-zinc-400">
                      {overview.verifiedImages} verified images
                    </p>
                  )}
                </div>
                <div className="rounded-sm border border-zinc-800 bg-[#15171C] p-4">
                  <p className="text-xs text-zinc-400">Missing Images</p>
                  <p
                    className={`font-mono-tabular mt-2 text-2xl font-bold ${
                      overview && overview.missingImages > 0
                        ? 'text-[#FACC15]'
                        : 'text-emerald-400'
                    }`}
                  >
                    {overview ? overview.missingImages : '—'}
                  </p>
                </div>
                <div className="rounded-sm border border-zinc-800 bg-[#15171C] p-4">
                  <p className="text-xs text-zinc-400">Total Users</p>
                  <p className="font-mono-tabular mt-2 text-2xl font-bold text-[#F4F4F0]">
                    {overview ? overview.totalUsers : '—'}
                  </p>
                </div>
                <div className="rounded-sm border border-zinc-800 bg-[#15171C] p-4">
                  <p className="text-xs text-zinc-400">Active (30d)</p>
                  <p className="font-mono-tabular mt-2 text-2xl font-bold text-emerald-400">
                    {overview ? overview.activeUsers30d : '—'}
                  </p>
                  {overview && (
                    <p className="font-mono-tabular mt-1 text-[11px] text-zinc-400">
                      {overview.inactiveUsers30d} inactive (30d)
                    </p>
                  )}
                </div>
                <div className="rounded-sm border border-zinc-800 bg-[#15171C] p-4">
                  <p className="text-xs text-zinc-400">Total Saves</p>
                  <p className="font-mono-tabular mt-2 text-2xl font-bold text-[#F4F4F0]">
                    {overview ? overview.totalSavedEntries : '—'}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* 2. USERS SECTION */}
          {activeTab === 'users' && (
            <section className="space-y-5">
              <div className="flex flex-col justify-between gap-3 border-b border-zinc-800 pb-5 sm:flex-row sm:items-end">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#EAB308]">
                    Registered Accounts
                  </p>
                  <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#F4F4F0] sm:text-3xl">
                    Users
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={() => void Promise.all([loadUsers(), loadOverview()])}
                  disabled={usersLoading}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-sm border border-zinc-700 bg-[#15171C] px-4 py-2 text-xs font-semibold text-zinc-200 hover:border-zinc-500 disabled:opacity-60 sm:w-auto"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${usersLoading ? 'animate-spin' : ''}`} />
                  Refresh Users
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3.5 sm:max-w-md">
                <div className="rounded-sm border border-zinc-800 bg-[#15171C] p-4">
                  <p className="text-xs text-zinc-400">Active (Last 30d)</p>
                  <p className="font-mono-tabular mt-1.5 text-2xl font-bold text-emerald-400">
                    {overview ? overview.activeUsers30d : '—'}
                  </p>
                </div>
                <div className="rounded-sm border border-zinc-800 bg-[#15171C] p-4">
                  <p className="text-xs text-zinc-400">Inactive (30d+)</p>
                  <p className="font-mono-tabular mt-1.5 text-2xl font-bold text-zinc-300">
                    {overview ? overview.inactiveUsers30d : '—'}
                  </p>
                </div>
              </div>

              {usersLoading && usersList.length === 0 ? (
                <div className="h-40 animate-pulse rounded-sm bg-zinc-900" />
              ) : usersList.length === 0 ? (
                <div className="rounded-sm border border-zinc-800 bg-[#15171C] p-6 text-sm text-zinc-400">
                  No registered user accounts found yet.
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden overflow-x-auto rounded-sm border border-zinc-800 bg-[#15171C] md:block">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-zinc-800 bg-[#121419] text-xs font-semibold text-zinc-400">
                          <th className="px-4 py-3">Email</th>
                          <th className="px-4 py-3">Joined</th>
                          <th className="px-4 py-3">Last Active</th>
                          <th className="px-4 py-3 text-right">Saved Brands</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/80">
                        {usersList.map((entry) => (
                          <tr key={entry.id} className="hover:bg-zinc-900/40">
                            <td className="px-4 py-3 font-medium text-[#F4F4F0] break-all">
                              {entry.email || `Account #${entry.id}`}
                            </td>
                            <td className="font-mono-tabular px-4 py-3 text-xs text-zinc-300 whitespace-nowrap">
                              {formatShortDate(entry.createdAt)}
                            </td>
                            <td className="font-mono-tabular px-4 py-3 text-xs text-zinc-300 whitespace-nowrap">
                              {formatShortDate(entry.lastActiveAt)}
                            </td>
                            <td className="font-mono-tabular px-4 py-3 text-right text-xs font-semibold text-[#FACC15]">
                              {entry.savedCount}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards */}
                  <div className="space-y-3 md:hidden">
                    {usersList.map((entry) => (
                      <div
                        key={entry.id}
                        className="rounded-sm border border-zinc-800 bg-[#15171C] p-4 space-y-2"
                      >
                        <p className="text-sm font-semibold text-[#F4F4F0] break-all">
                          {entry.email || `Account #${entry.id}`}
                        </p>
                        <div className="grid grid-cols-3 gap-2 border-t border-zinc-800 pt-2 text-xs">
                          <div>
                            <p className="text-zinc-500">Joined</p>
                            <p className="font-mono-tabular text-zinc-300">
                              {formatShortDate(entry.createdAt)}
                            </p>
                          </div>
                          <div>
                            <p className="text-zinc-500">Last Active</p>
                            <p className="font-mono-tabular text-zinc-300">
                              {formatShortDate(entry.lastActiveAt)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-zinc-500">Saves</p>
                            <p className="font-mono-tabular font-semibold text-[#FACC15]">
                              {entry.savedCount}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          )}

          {/* 3. BRANDS SECTION */}
          {activeTab === 'brands' && (
            <section className="space-y-5">
              <div className="flex flex-col justify-between gap-3 border-b border-zinc-800 pb-5 sm:flex-row sm:items-end">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#EAB308]">
                    Catalog Management
                  </p>
                  <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#F4F4F0] sm:text-3xl">
                    Brands
                  </h1>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('add-brand')}
                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-sm bg-[#EAB308] px-4 py-2 text-xs font-bold text-[#0D0E11] hover:bg-[#FACC15] sm:w-auto"
                >
                  <PlusSquare className="h-3.5 w-3.5" />
                  Add Brand
                </button>
              </div>

              {/* Search & Filter Bar */}
              <form
                onSubmit={handleBrandFilterSubmit}
                className="flex flex-col gap-3 rounded-sm border border-zinc-800 bg-[#15171C] p-4 sm:flex-row sm:items-end"
              >
                <div className="flex-1 min-w-0">
                  <label htmlFor="admin-brand-search" className="block text-xs font-semibold text-zinc-300">
                    Search Brands
                  </label>
                  <div className="relative mt-1.5">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      id="admin-brand-search"
                      type="text"
                      value={brandSearchInput}
                      onChange={(e) => setBrandSearchInput(e.target.value)}
                      placeholder="Name, aesthetic, or country..."
                      className="min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] pl-9 pr-3 py-2 text-sm text-[#F4F4F0] placeholder:text-zinc-500 focus:border-[#EAB308] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="w-full sm:w-52">
                  <label htmlFor="admin-brand-segment" className="block text-xs font-semibold text-zinc-300">
                    Price Tier
                  </label>
                  <select
                    id="admin-brand-segment"
                    value={brandSegmentFilter}
                    onChange={(e) => {
                      const val = e.target.value ? Number(e.target.value) : '';
                      setBrandSegmentFilter(val);
                      setBrandPage(1);
                      void loadBrands({ search: brandSearchApplied, segmentId: val, page: 1 });
                    }}
                    className="mt-1.5 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                  >
                    <option value="">All Price Tiers</option>
                    {priceSegments.map((seg) => (
                      <option key={seg.id} value={seg.id}>
                        {seg.name}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  className="min-h-[44px] w-full cursor-pointer rounded-sm bg-[#EAB308] px-4 py-2 text-xs font-bold text-[#0D0E11] hover:bg-[#FACC15] sm:w-auto"
                >
                  Apply
                </button>
              </form>

              {brandsLoading && brandItems.length === 0 ? (
                <div className="h-48 animate-pulse rounded-sm bg-zinc-900" />
              ) : brandItems.length === 0 ? (
                <div className="rounded-sm border border-zinc-800 bg-[#15171C] p-6 text-sm text-zinc-400">
                  No brands match your current filter.
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden overflow-x-auto rounded-sm border border-zinc-800 bg-[#15171C] md:block">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-zinc-800 bg-[#121419] text-xs font-semibold text-zinc-400">
                          <th className="px-4 py-3">Brand</th>
                          <th className="px-4 py-3">Aesthetic</th>
                          <th className="px-4 py-3">Price Tier</th>
                          <th className="px-4 py-3 text-right">Popularity</th>
                          <th className="px-4 py-3 text-right">Products</th>
                          <th className="px-4 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/80">
                        {brandItems.map((brand) => {
                          const isEditing = editingBrandId === brand.id;
                          return (
                            <tr key={brand.id} className="hover:bg-zinc-900/40">
                              <td className="px-4 py-3">
                                <p className="font-semibold text-[#F4F4F0]">{brand.name}</p>
                                <p className="text-xs text-zinc-500">
                                  {brand.originCountry} · Est. {brand.foundedYear}
                                </p>
                              </td>
                              <td className="px-4 py-3 text-xs text-zinc-300">
                                {brand.primaryAesthetic}
                              </td>
                              <td className="px-4 py-3 text-xs text-zinc-200">
                                {isEditing ? (
                                  <select
                                    aria-label={`Price tier for ${brand.name}`}
                                    value={draftBrandSegmentId}
                                    onChange={(e) => setDraftBrandSegmentId(Number(e.target.value))}
                                    className="min-h-[38px] rounded-sm border border-zinc-700 bg-[#0D0E11] px-2.5 py-1 text-xs text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                                  >
                                    {priceSegments.map((seg) => (
                                      <option key={seg.id} value={seg.id}>
                                        {seg.name}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  brand.priceSegmentName
                                )}
                              </td>
                              <td className="font-mono-tabular px-4 py-3 text-right text-xs">
                                {isEditing ? (
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    aria-label={`Popularity score for ${brand.name}`}
                                    value={draftBrandScore}
                                    onChange={(e) => setDraftBrandScore(Number(e.target.value))}
                                    className="min-h-[38px] w-20 rounded-sm border border-zinc-700 bg-[#0D0E11] px-2.5 py-1 text-right text-xs text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                                  />
                                ) : (
                                  <span className="text-[#FACC15] font-semibold">
                                    {brand.popularityScore}/100
                                  </span>
                                )}
                              </td>
                              <td className="font-mono-tabular px-4 py-3 text-right text-xs text-zinc-300">
                                {brand.productCount}
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                {isEditing ? (
                                  <div className="inline-flex items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={savingBrandId === brand.id}
                                      onClick={() => void handleSaveBrandInline(brand.id)}
                                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-sm bg-[#EAB308] px-3 py-1 text-xs font-bold text-[#0D0E11] hover:bg-[#FACC15] disabled:opacity-50"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                      {savingBrandId === brand.id ? 'Saving' : 'Save'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingBrandId(null)}
                                      className="min-h-[36px] cursor-pointer rounded-sm border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-500"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingBrandId(brand.id);
                                      setDraftBrandScore(brand.popularityScore);
                                      setDraftBrandSegmentId(brand.priceSegmentId);
                                    }}
                                    className="min-h-[36px] cursor-pointer rounded-sm border border-zinc-700 px-3 py-1 text-xs font-semibold text-zinc-200 hover:border-[#EAB308] hover:text-[#F4F4F0]"
                                  >
                                    Edit
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Brand Cards */}
                  <div className="space-y-3 md:hidden">
                    {brandItems.map((brand) => {
                      const isEditing = editingBrandId === brand.id;
                      return (
                        <div
                          key={brand.id}
                          className="rounded-sm border border-zinc-800 bg-[#15171C] p-4 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-semibold text-[#F4F4F0]">{brand.name}</p>
                              <p className="text-xs text-zinc-400">
                                {brand.primaryAesthetic} · {brand.originCountry}
                              </p>
                            </div>
                            <span className="font-mono-tabular shrink-0 text-xs font-semibold text-[#FACC15]">
                              {brand.popularityScore}/100
                            </span>
                          </div>

                          {isEditing ? (
                            <div className="space-y-3 border-t border-zinc-800 pt-3">
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[11px] font-semibold text-zinc-400">
                                    Popularity (0–100)
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={draftBrandScore}
                                    onChange={(e) => setDraftBrandScore(Number(e.target.value))}
                                    className="mt-1 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2 text-sm text-[#F4F4F0]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-zinc-400">
                                    Price Tier
                                  </label>
                                  <select
                                    value={draftBrandSegmentId}
                                    onChange={(e) => setDraftBrandSegmentId(Number(e.target.value))}
                                    className="mt-1 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-2.5 py-2 text-sm text-[#F4F4F0]"
                                  >
                                    {priceSegments.map((seg) => (
                                      <option key={seg.id} value={seg.id}>
                                        {seg.name}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={savingBrandId === brand.id}
                                  onClick={() => void handleSaveBrandInline(brand.id)}
                                  className="min-h-[44px] flex-1 cursor-pointer rounded-sm bg-[#EAB308] px-3 py-2 text-xs font-bold text-[#0D0E11]"
                                >
                                  {savingBrandId === brand.id ? 'Saving...' : 'Save Changes'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingBrandId(null)}
                                  className="min-h-[44px] cursor-pointer rounded-sm border border-zinc-700 px-4 py-2 text-xs text-zinc-300"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between border-t border-zinc-800 pt-3 text-xs text-zinc-400">
                              <span>
                                {brand.priceSegmentName} · {brand.productCount} products
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingBrandId(brand.id);
                                  setDraftBrandScore(brand.popularityScore);
                                  setDraftBrandSegmentId(brand.priceSegmentId);
                                }}
                                className="min-h-[40px] cursor-pointer rounded-sm border border-zinc-700 px-3.5 py-1.5 font-semibold text-zinc-200 hover:border-[#EAB308]"
                              >
                                Edit
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Pagination Footer */}
                  <div className="flex flex-col items-center justify-between gap-3 rounded-sm border border-zinc-800 bg-[#15171C] px-4 py-3 text-xs text-zinc-400 sm:flex-row">
                    <span className="font-mono-tabular">
                      Showing {brandStartIndex}–{brandEndIndex} of {brandTotal} brands
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={brandPage <= 1 || brandsLoading}
                        onClick={() => {
                          const next = brandPage - 1;
                          setBrandPage(next);
                          void loadBrands({ page: next });
                        }}
                        className="flex min-h-[40px] cursor-pointer items-center gap-1 rounded-sm border border-zinc-700 px-3 py-1.5 text-zinc-200 hover:border-zinc-500 disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Previous
                      </button>
                      <span className="font-mono-tabular px-2 text-zinc-300">
                        Page {brandPage} / {brandTotalPages}
                      </span>
                      <button
                        type="button"
                        disabled={brandPage >= brandTotalPages || brandsLoading}
                        onClick={() => {
                          const next = brandPage + 1;
                          setBrandPage(next);
                          void loadBrands({ page: next });
                        }}
                        className="flex min-h-[40px] cursor-pointer items-center gap-1 rounded-sm border border-zinc-700 px-3 py-1.5 text-zinc-200 hover:border-zinc-500 disabled:opacity-40"
                      >
                        Next
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>
          )}

          {/* 4. PRODUCTS SECTION */}
          {activeTab === 'products' && (
            <section className="space-y-5">
              <div className="flex flex-col justify-between gap-3 border-b border-zinc-800 pb-5 sm:flex-row sm:items-end">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#EAB308]">
                    Product Image &amp; Pricing Verification
                  </p>
                  <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#F4F4F0] sm:text-3xl">
                    Products
                  </h1>
                </div>
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-sm border border-zinc-700 bg-[#15171C] px-3.5 py-2 text-xs font-semibold text-zinc-200">
                  <input
                    type="checkbox"
                    checked={missingImageOnly}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setMissingImageOnly(next);
                      setProductPage(1);
                      void loadProducts({
                        search: productSearchApplied,
                        missingOnly: next,
                        page: 1,
                      });
                    }}
                    className="h-4 w-4 accent-[#EAB308]"
                  />
                  Missing Images Only
                </label>
              </div>

              <form
                onSubmit={handleProductFilterSubmit}
                className="flex flex-col gap-3 rounded-sm border border-zinc-800 bg-[#15171C] p-4 sm:flex-row sm:items-end"
              >
                <div className="flex-1 min-w-0">
                  <label htmlFor="admin-product-search" className="block text-xs font-semibold text-zinc-300">
                    Search Products
                  </label>
                  <div className="relative mt-1.5">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                    <input
                      id="admin-product-search"
                      type="text"
                      value={productSearchInput}
                      onChange={(e) => setProductSearchInput(e.target.value)}
                      placeholder="Product name, garment type, or brand..."
                      className="min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] pl-9 pr-3 py-2 text-sm text-[#F4F4F0] placeholder:text-zinc-500 focus:border-[#EAB308] focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] w-full cursor-pointer rounded-sm bg-[#EAB308] px-4 py-2 text-xs font-bold text-[#0D0E11] hover:bg-[#FACC15] sm:w-auto"
                >
                  Search
                </button>
              </form>

              {productsLoading && productItems.length === 0 ? (
                <div className="h-48 animate-pulse rounded-sm bg-zinc-900" />
              ) : productItems.length === 0 ? (
                <div className="rounded-sm border border-zinc-800 bg-[#15171C] p-6 text-sm text-zinc-400">
                  {missingImageOnly
                    ? 'All matching products currently have verified image URLs.'
                    : 'No products match your search criteria.'}
                </div>
              ) : (
                <>
                  <div className="space-y-3">
                    {productItems.map((product) => {
                      const isEditing = editingProductId === product.id;
                      const hasImage = Boolean(product.imageUrl && product.imageUrl.trim());
                      return (
                        <div
                          key={product.id}
                          className="rounded-sm border border-zinc-800 bg-[#15171C] p-4"
                        >
                          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                            <div className="flex items-start gap-3.5 min-w-0 flex-1">
                              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-sm border border-zinc-800 bg-[#0D0E11] flex items-center justify-center">
                                {hasImage ? (
                                  <img
                                    src={product.imageUrl!}
                                    alt={product.name}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <ImageOff className="h-5 w-5 text-zinc-600" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold text-[#EAB308]">
                                  {product.brandName}
                                </p>
                                <p className="mt-0.5 text-sm font-semibold text-[#F4F4F0]">
                                  {product.name}
                                </p>
                                <p className="mt-0.5 text-xs text-zinc-400">
                                  {product.clothingType} · {product.material} · {product.silhouette}
                                </p>
                                {!isEditing && (
                                  <p className="mt-1 truncate text-xs text-zinc-500">
                                    {hasImage ? product.imageUrl : 'Missing image URL'}
                                  </p>
                                )}
                              </div>
                            </div>

                            {!isEditing && (
                              <div className="flex items-center justify-between gap-3 border-t border-zinc-800 pt-3 sm:border-t-0 sm:pt-0 sm:justify-end shrink-0">
                                <span className="font-mono-tabular text-sm font-semibold text-[#FACC15]">
                                  ${product.priceUsd}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingProductId(product.id);
                                    setDraftProductImageUrl(product.imageUrl ?? '');
                                    setDraftProductPrice(String(product.priceUsd));
                                  }}
                                  className="min-h-[40px] cursor-pointer rounded-sm border border-zinc-700 px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#EAB308]"
                                >
                                  Edit
                                </button>
                              </div>
                            )}
                          </div>

                          {isEditing && (
                            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-zinc-800 pt-4 sm:grid-cols-12 sm:items-end">
                              <div className="sm:col-span-7">
                                <label className="block text-xs font-semibold text-zinc-300">
                                  Verified Image URL or Asset Path
                                </label>
                                <input
                                  type="text"
                                  value={draftProductImageUrl}
                                  onChange={(e) => setDraftProductImageUrl(e.target.value)}
                                  placeholder="https://... or /src/assets/..."
                                  className="mt-1.5 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="block text-xs font-semibold text-zinc-300">
                                  Price (USD)
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  max={50000}
                                  value={draftProductPrice}
                                  onChange={(e) => setDraftProductPrice(e.target.value)}
                                  className="mt-1.5 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                                />
                              </div>
                              <div className="flex gap-2 sm:col-span-3">
                                <button
                                  type="button"
                                  disabled={savingProductId === product.id}
                                  onClick={() => void handleSaveProductInline(product.id)}
                                  className="min-h-[44px] flex-1 cursor-pointer rounded-sm bg-[#EAB308] px-3 py-2 text-xs font-bold text-[#0D0E11] hover:bg-[#FACC15] disabled:opacity-50"
                                >
                                  {savingProductId === product.id ? 'Saving...' : 'Save'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingProductId(null)}
                                  className="min-h-[44px] cursor-pointer rounded-sm border border-zinc-700 px-3 py-2 text-xs text-zinc-300 hover:border-zinc-500"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Pagination Footer */}
                  <div className="flex flex-col items-center justify-between gap-3 rounded-sm border border-zinc-800 bg-[#15171C] px-4 py-3 text-xs text-zinc-400 sm:flex-row">
                    <span className="font-mono-tabular">
                      Showing {productStartIndex}–{productEndIndex} of {productTotal} products
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={productPage <= 1 || productsLoading}
                        onClick={() => {
                          const next = productPage - 1;
                          setProductPage(next);
                          void loadProducts({ page: next });
                        }}
                        className="flex min-h-[40px] cursor-pointer items-center gap-1 rounded-sm border border-zinc-700 px-3 py-1.5 text-zinc-200 hover:border-zinc-500 disabled:opacity-40"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Previous
                      </button>
                      <span className="font-mono-tabular px-2 text-zinc-300">
                        Page {productPage} / {productTotalPages}
                      </span>
                      <button
                        type="button"
                        disabled={productPage >= productTotalPages || productsLoading}
                        onClick={() => {
                          const next = productPage + 1;
                          setProductPage(next);
                          void loadProducts({ page: next });
                        }}
                        className="flex min-h-[40px] cursor-pointer items-center gap-1 rounded-sm border border-zinc-700 px-3 py-1.5 text-zinc-200 hover:border-zinc-500 disabled:opacity-40"
                      >
                        Next
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>
          )}

          {/* 5. ADD BRAND SECTION */}
          {activeTab === 'add-brand' && (
            <section className="space-y-5">
              <div className="border-b border-zinc-800 pb-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#EAB308]">
                  Catalog Expansion
                </p>
                <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#F4F4F0] sm:text-3xl">
                  Add New Brand
                </h1>
              </div>

              <form
                onSubmit={handleCreateBrand}
                className="rounded-sm border border-zinc-800 bg-[#15171C] p-5 sm:p-6 space-y-5"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="new-brand-name" className="block text-xs font-semibold text-zinc-300">
                      Brand Name *
                    </label>
                    <input
                      id="new-brand-name"
                      type="text"
                      required
                      value={brandName}
                      onChange={(e) => setBrandName(e.target.value)}
                      placeholder="e.g. Studio Nord"
                      className="mt-1.5 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="new-brand-country" className="block text-xs font-semibold text-zinc-300">
                      Origin Country *
                    </label>
                    <input
                      id="new-brand-country"
                      type="text"
                      required
                      value={originCountry}
                      onChange={(e) => setOriginCountry(e.target.value)}
                      placeholder="e.g. Denmark"
                      className="mt-1.5 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="new-brand-year" className="block text-xs font-semibold text-zinc-300">
                      Founded Year *
                    </label>
                    <input
                      id="new-brand-year"
                      type="number"
                      min={1850}
                      max={new Date().getUTCFullYear() + 1}
                      required
                      value={foundedYear}
                      onChange={(e) => setFoundedYear(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="new-brand-aesthetic" className="block text-xs font-semibold text-zinc-300">
                      Primary Aesthetic *
                    </label>
                    <select
                      id="new-brand-aesthetic"
                      value={primaryAesthetic}
                      onChange={(e) => setPrimaryAesthetic(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                    >
                      {aesthetics.map((aes) => (
                        <option key={aes.id} value={aes.name}>
                          {aes.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="new-brand-segment" className="block text-xs font-semibold text-zinc-300">
                      Price Tier *
                    </label>
                    <select
                      id="new-brand-segment"
                      value={priceSegmentId}
                      onChange={(e) => setPriceSegmentId(Number(e.target.value))}
                      className="mt-1.5 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                    >
                      {priceSegments.map((seg) => (
                        <option key={seg.id} value={seg.id}>
                          {seg.name} (${seg.minPriceUsd}–${seg.maxPriceUsd})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="new-brand-popularity" className="block text-xs font-semibold text-zinc-300">
                      Popularity Score (0–100) *
                    </label>
                    <input
                      id="new-brand-popularity"
                      type="number"
                      min={0}
                      max={100}
                      required
                      value={popularityScore}
                      onChange={(e) => setPopularityScore(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="new-brand-monogram" className="block text-xs font-semibold text-zinc-300">
                      Monogram (optional, up to 4 chars)
                    </label>
                    <input
                      id="new-brand-monogram"
                      type="text"
                      maxLength={4}
                      value={monogram}
                      onChange={(e) => setMonogram(e.target.value.toUpperCase())}
                      placeholder="Auto-generated if blank"
                      className="mt-1.5 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="new-brand-website" className="block text-xs font-semibold text-zinc-300">
                      Official Website URL (optional)
                    </label>
                    <input
                      id="new-brand-website"
                      type="url"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="https://example.com"
                      className="mt-1.5 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="new-brand-image" className="block text-xs font-semibold text-zinc-300">
                    Image URL or Local Path (optional)
                  </label>
                  <input
                    id="new-brand-image"
                    type="text"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="Defaults to aesthetic editorial image if left blank"
                    className="mt-1.5 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="new-brand-description" className="block text-xs font-semibold text-zinc-300">
                    Brand Description *
                  </label>
                  <textarea
                    id="new-brand-description"
                    rows={3}
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Concise summary of aesthetic, garment focus, and construction..."
                    className="mt-1.5 w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2.5 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="new-brand-materials" className="block text-xs font-semibold text-zinc-300">
                      Signature Materials (comma-separated)
                    </label>
                    <input
                      id="new-brand-materials"
                      type="text"
                      value={signatureMaterialsText}
                      onChange={(e) => setSignatureMaterialsText(e.target.value)}
                      placeholder="Heavyweight Cotton, Raw Denim"
                      className="mt-1.5 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="new-brand-characteristics" className="block text-xs font-semibold text-zinc-300">
                      Key Characteristics (comma-separated)
                    </label>
                    <input
                      id="new-brand-characteristics"
                      type="text"
                      value={keyCharacteristicsText}
                      onChange={(e) => setKeyCharacteristicsText(e.target.value)}
                      placeholder="Boxy Cut, Tonal Stitching"
                      className="mt-1.5 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-3 border-t border-zinc-800 pt-4 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setActiveTab('brands')}
                    className="min-h-[44px] cursor-pointer rounded-sm border border-zinc-700 px-5 py-2 text-xs font-semibold text-zinc-200 hover:border-zinc-500"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingBrand}
                    className="min-h-[44px] cursor-pointer rounded-sm bg-[#EAB308] px-6 py-2 text-xs font-bold text-[#0D0E11] hover:bg-[#FACC15] disabled:opacity-50"
                  >
                    {creatingBrand ? 'Creating Brand...' : 'Create Brand'}
                  </button>
                </div>
              </form>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
