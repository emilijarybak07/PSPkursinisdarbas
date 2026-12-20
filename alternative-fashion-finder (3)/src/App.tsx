import { onAuthStateChanged, type User } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { BrandCard } from './components/BrandCard.tsx';
import { DirectorySection } from './components/DirectorySection.tsx';
import { ResultsSection, type SearchErrorState } from './components/ResultsSection.tsx';
import {
  SearchStudio,
  type ManualSearchParams,
  type SearchMode,
} from './components/SearchStudio.tsx';
import { StatusBanner, type BannerAction, type BannerTone } from './components/StatusBanner.tsx';
import { TopBar, type ActiveSection } from './components/TopBar.tsx';
import { useOnlineStatus } from './hooks/usePWAInstall.ts';
import { auth, logOut, signInWithGoogle } from './lib/firebase.ts';
import {
  ApiError,
  adminUpdateBrandApi,
  fetchCatalog,
  fetchSavedBrandIds,
  fetchUserSettingsApi,
  searchByBrandApi,
  searchByPhotoApi,
  searchManualApi,
  toggleSavedBrandApi,
  updateUserSettingsApi,
} from './services/apiClient.ts';
import type {
  AestheticDTO,
  BrandSummaryDTO,
  BudgetOptionSlug,
  ClothingAnalysisResult,
  PriceSegmentDTO,
  SearchResponseDTO,
  UserSettingsDTO,
} from './types/fashion.ts';

const HERO_IMAGE = '/src/assets/images/hero_streetwear_editorial_1797332788316.jpg';

interface BannerNotice {
  tone: BannerTone;
  title: string;
  message: string;
  actions?: BannerAction[];
}

type LastSearchState =
  | { mode: 'brand'; query: string }
  | { mode: 'photo'; imageBase64: string; mimeType: string; excludedBrand?: string }
  | { mode: 'manual'; params: ManualSearchParams };

function toSearchError(
  err: unknown,
  fallbackTitle: string,
  fallbackMessage: string,
): SearchErrorState {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      title: 'You are currently offline',
      message:
        'Reconnect to the internet to run brand or AI photo searches. You can still view cached screens while offline.',
    };
  }

  if (err instanceof ApiError) {
    if (err.status === 401) {
      return {
        status: 401,
        title: 'Sign in required (401)',
        message:
          err.message ||
          'Your session expired or needs authentication. Sign in to continue.',
      };
    }
    if (err.status === 403) {
      return {
        status: 403,
        title: 'Access conflict (403)',
        message:
          err.message ||
          'You do not have permission to perform this action with the current account.',
      };
    }
    if (err.status === 413) {
      return {
        status: 413,
        title: 'Photo file is too large',
        message:
          err.message ||
          'Please choose a smaller garment photo or switch to Manual Style search.',
      };
    }
    if (err.status === 429) {
      return {
        status: 429,
        title: 'Too many photo searches',
        message:
          err.message ||
          'You reached the temporary photo analysis limit. Wait a moment or continue with Manual Style search.',
      };
    }
    if (err.status >= 500) {
      return {
        status: err.status,
        title: 'Service temporarily unavailable',
        message: err.message || fallbackMessage,
      };
    }
    return {
      status: err.status,
      title: fallbackTitle,
      message: err.message || fallbackMessage,
    };
  }

  return {
    title: fallbackTitle,
    message: err instanceof Error ? err.message : fallbackMessage,
  };
}

export default function App() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('discover');
  const isOnline = useOnlineStatus();
  const [offlineBannerDismissed, setOfflineBannerDismissed] = useState(false);

  // Catalog State from PostgreSQL
  const [brands, setBrands] = useState<BrandSummaryDTO[]>([]);
  const [aesthetics, setAesthetics] = useState<AestheticDTO[]>([]);
  const [priceSegments, setPriceSegments] = useState<PriceSegmentDTO[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);

  // Search State
  const [searchMode, setSearchMode] = useState<SearchMode>('brand');
  const [brandQuery, setBrandQuery] = useState('');
  const [brandBudget, setBrandBudget] = useState<BudgetOptionSlug>('cheaper');
  const [styleBudget, setStyleBudget] = useState<Exclude<BudgetOptionSlug, 'cheaper'>>('mid-range');
  const [manualPreset, setManualPreset] = useState<ManualSearchParams | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<SearchErrorState | null>(null);
  const [unrecognizedPhoto, setUnrecognizedPhoto] = useState<ClothingAnalysisResult | null>(null);
  const [searchResult, setSearchResult] = useState<SearchResponseDTO | null>(null);
  const lastSearchRef = useRef<LastSearchState | null>(null);

  const activeBudget: BudgetOptionSlug = searchMode === 'brand' ? brandBudget : styleBudget;

  function handleBudgetChange(nextBudget: BudgetOptionSlug) {
    if (nextBudget === 'cheaper') {
      setBrandBudget('cheaper');
      return;
    }
    setBrandBudget(nextBudget);
    setStyleBudget(nextBudget);
  }

  // Firebase Auth, User Settings & Saved Brands State
  const [user, setUser] = useState<User | null>(null);
  const [userSettings, setUserSettings] = useState<UserSettingsDTO | null>(null);
  const [draftDefaultBudget, setDraftDefaultBudget] = useState<BudgetOptionSlug>('cheaper');
  const [draftMaxPopularity, setDraftMaxPopularity] = useState<number>(100);
  const [savingSettings, setSavingSettings] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [savedBrandIds, setSavedBrandIds] = useState<number[]>([]);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [bannerNotice, setBannerNotice] = useState<BannerNotice | null>(null);

  const isAdmin = userSettings?.role === 'admin';

  useEffect(() => {
    if (!isOnline) {
      setOfflineBannerDismissed(false);
    }
  }, [isOnline]);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const data = await fetchCatalog();
      setBrands(data.brands);
      setAesthetics(data.aesthetics);
      setPriceSegments(data.priceSegments);
      setCatalogError(null);
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Unable to load brand directory.',
      );
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const showApiConflictNotice = useCallback(
    (err: unknown, fallbackTitle: string, fallbackMessage: string) => {
      if (err instanceof ApiError && err.status === 401) {
        setBannerNotice({
          tone: 'error',
          title: 'Sign in required (401)',
          message:
            err.message ||
            'Your session is missing or expired. Sign in with Google to continue.',
          actions: [
            {
              label: 'Sign In',
              onClick: () => {
                setBannerNotice(null);
                void handleSignIn();
              },
            },
          ],
        });
        return;
      }

      if (err instanceof ApiError && err.status === 403) {
        setBannerNotice({
          tone: 'warning',
          title: 'Access restricted (403)',
          message:
            err.message ||
            'This account does not have permission to perform that action.',
          actions: [
            {
              label: 'Go to Discover',
              variant: 'secondary',
              onClick: () => {
                setBannerNotice(null);
                handleNavigate('discover');
              },
            },
          ],
        });
        return;
      }

      setBannerNotice({
        tone: 'error',
        title: fallbackTitle,
        message: err instanceof Error ? err.message : fallbackMessage,
      });
    },
    [],
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        fetchSavedBrandIds()
          .then((ids) => setSavedBrandIds(ids))
          .catch((err) => {
            setSavedBrandIds([]);
            if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
              showApiConflictNotice(
                err,
                'Could not load saved brands',
                'Please sign in again to sync your saved labels.',
              );
            }
          });
        fetchUserSettingsApi()
          .then((settings) => {
            setUserSettings(settings);
            setDraftDefaultBudget(settings.defaultBudgetSlug);
            setDraftMaxPopularity(settings.maxPopularityScore);
            setBrandBudget(settings.defaultBudgetSlug);
            if (settings.defaultBudgetSlug !== 'cheaper') {
              setStyleBudget(settings.defaultBudgetSlug);
            }
          })
          .catch((err) => {
            setUserSettings(null);
            if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
              showApiConflictNotice(
                err,
                'Could not load personal settings',
                'Please sign in again to load your search preferences.',
              );
            }
          });
      } else {
        setSavedBrandIds([]);
        setUserSettings(null);
        setDraftDefaultBudget('cheaper');
        setDraftMaxPopularity(100);
      }
    });
    return () => unsubscribe();
  }, [showApiConflictNotice]);

  useEffect(() => {
    if (!bannerNotice || bannerNotice.tone !== 'success') return;
    const timer = setTimeout(() => setBannerNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [bannerNotice]);

  async function handleSignIn() {
    setAuthLoading(true);
    try {
      await signInWithGoogle();
      setBannerNotice(null);
    } catch {
      setBannerNotice({
        tone: 'warning',
        title: 'Sign-in did not complete',
        message:
          'Google sign-in was cancelled or blocked by the browser. You can try again or keep searching without an account.',
        actions: [
          {
            label: 'Try Sign In Again',
            onClick: () => {
              setBannerNotice(null);
              void handleSignIn();
            },
          },
        ],
      });
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    setAuthLoading(true);
    try {
      await logOut();
      setSavedBrandIds([]);
      setUserSettings(null);
      setActiveSection((prev) => (prev === 'admin' ? 'discover' : prev));
      setBannerNotice({
        tone: 'success',
        title: 'Signed out',
        message: 'You have been signed out on this device.',
      });
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSaveUserSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      setBannerNotice({
        tone: 'error',
        title: 'Sign in required',
        message: 'Sign in with Google to save your personal search preferences.',
        actions: [{ label: 'Sign In', onClick: () => void handleSignIn() }],
      });
      return;
    }
    setSavingSettings(true);
    try {
      const updated = await updateUserSettingsApi({
        defaultBudgetSlug: draftDefaultBudget,
        maxPopularityScore: Math.max(0, Math.min(100, Math.round(draftMaxPopularity))),
      });
      setUserSettings(updated);
      setBrandBudget(updated.defaultBudgetSlug);
      if (updated.defaultBudgetSlug !== 'cheaper') {
        setStyleBudget(updated.defaultBudgetSlug);
      }
      setBannerNotice({
        tone: 'success',
        title: 'Preferences saved',
        message: 'Your personal default budget and popularity cap are now active.',
      });
    } catch (err) {
      showApiConflictNotice(
        err,
        'Could not save preferences',
        'Please try saving your search preferences again.',
      );
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleAdminUpdateBrand(
    brandId: number,
    updates: { popularityScore: number; priceSegmentId: number },
  ) {
    try {
      await adminUpdateBrandApi(brandId, updates);
      const refreshed = await fetchCatalog();
      setBrands(refreshed.brands);
      setAesthetics(refreshed.aesthetics);
      setPriceSegments(refreshed.priceSegments);
      setSearchResult((prev) => {
        if (!prev) return prev;
        const byId = new Map(refreshed.brands.map((b) => [b.id, b]));
        return {
          ...prev,
          sourceBrand:
            prev.sourceBrand && byId.has(prev.sourceBrand.id)
              ? byId.get(prev.sourceBrand.id)
              : prev.sourceBrand,
          alternatives: prev.alternatives.map((alt) => {
            const latest = byId.get(alt.id);
            return latest
              ? {
                  ...alt,
                  popularityScore: latest.popularityScore,
                  priceSegment: latest.priceSegment,
                }
              : alt;
          }),
        };
      });
      setBannerNotice({
        tone: 'success',
        title: 'Brand metadata updated',
        message: 'Catalog popularity index and price tier were updated in PostgreSQL.',
      });
    } catch (err) {
      showApiConflictNotice(
        err,
        'Could not update brand',
        'Admin catalog update failed.',
      );
      throw err;
    }
  }

  async function handleToggleSave(brandId: number) {
    if (!user) {
      setAuthLoading(true);
      try {
        await signInWithGoogle();
      } catch {
        setBannerNotice({
          tone: 'warning',
          title: 'Sign in to save brands',
          message: 'Sign in with Google to save labels to your personal shortlist.',
          actions: [
            {
              label: 'Sign In',
              onClick: () => {
                setBannerNotice(null);
                void handleSignIn();
              },
            },
          ],
        });
        setAuthLoading(false);
        return;
      }
      setAuthLoading(false);
    }

    setSavingId(brandId);
    try {
      const res = await toggleSavedBrandApi(brandId);
      setSavedBrandIds(res.savedBrandIds);
    } catch (err) {
      showApiConflictNotice(
        err,
        'Could not update saved brand',
        'Please try saving this brand again.',
      );
    } finally {
      setSavingId(null);
    }
  }

  function scrollToResults() {
    requestAnimationFrame(() => {
      const el = document.getElementById('results-anchor');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  async function handleSearchBrand(
    explicitBrand?: string,
    budgetOverride?: BudgetOptionSlug,
  ) {
    const targetQuery = (explicitBrand ?? brandQuery).trim();
    const budgetToUse = budgetOverride ?? brandBudget;
    if (explicitBrand) {
      setBrandQuery(explicitBrand);
      setSearchMode('brand');
      setActiveSection('discover');
    }
    lastSearchRef.current = { mode: 'brand', query: targetQuery };
    setSearchLoading(true);
    setSearchError(null);
    setUnrecognizedPhoto(null);

    try {
      const result = await searchByBrandApi(targetQuery, budgetToUse);
      setSearchResult(result);
      scrollToResults();
    } catch (err) {
      setSearchError(
        toSearchError(
          err,
          'Brand search failed',
          'Unable to complete brand search. Try another brand or switch to Manual Style.',
        ),
      );
      scrollToResults();
    } finally {
      setSearchLoading(false);
    }
  }

  async function handleSearchPhoto(
    imageBase64: string,
    mimeType: string,
    excludedBrand?: string,
    budgetOverride?: Exclude<BudgetOptionSlug, 'cheaper'>,
  ) {
    const budgetToUse = budgetOverride ?? styleBudget;
    lastSearchRef.current = { mode: 'photo', imageBase64, mimeType, excludedBrand };
    setSearchLoading(true);
    setSearchError(null);
    setUnrecognizedPhoto(null);
    setSearchResult(null);

    try {
      const response = await searchByPhotoApi(
        imageBase64,
        mimeType,
        budgetToUse,
        excludedBrand,
      );
      if (!response.recognized) {
        setUnrecognizedPhoto(response.analysis);
        scrollToResults();
        return;
      }
      if (response.searchResult) {
        setSearchResult(response.searchResult);
        scrollToResults();
      }
    } catch (err) {
      setSearchError(
        toSearchError(
          err,
          'Photo recognition failed',
          'Could not analyze this photo. Try a clearer garment photo or switch to Manual Style.',
        ),
      );
      scrollToResults();
    } finally {
      setSearchLoading(false);
    }
  }

  async function handleSearchManual(
    params: ManualSearchParams,
    budgetOverride?: Exclude<BudgetOptionSlug, 'cheaper'>,
  ) {
    const budgetToUse = budgetOverride ?? styleBudget;
    lastSearchRef.current = { mode: 'manual', params };
    setSearchLoading(true);
    setSearchError(null);
    setUnrecognizedPhoto(null);

    try {
      const result = await searchManualApi({ ...params, budget: budgetToUse });
      setSearchResult(result);
      scrollToResults();
    } catch (err) {
      setSearchError(
        toSearchError(
          err,
          'Manual aesthetic search failed',
          'Unable to run manual style search. Please adjust filters and try again.',
        ),
      );
      scrollToResults();
    } finally {
      setSearchLoading(false);
    }
  }

  function handleWidenBudget() {
    setBrandBudget('all');
    setStyleBudget('all');
    setSearchError(null);

    const last = lastSearchRef.current;
    if (!last) return;

    if (last.mode === 'brand' && last.query) {
      void handleSearchBrand(last.query, 'all');
    } else if (last.mode === 'photo') {
      void handleSearchPhoto(last.imageBase64, last.mimeType, last.excludedBrand, 'all');
    } else if (last.mode === 'manual') {
      void handleSearchManual(last.params, 'all');
    }
  }

  function handleNavigate(section: ActiveSection) {
    setActiveSection(section);
    if (section === 'aesthetics') {
      requestAnimationFrame(() => {
        document.getElementById('aesthetics-section')?.scrollIntoView({ behavior: 'smooth' });
      });
    } else if (section === 'directory') {
      requestAnimationFrame(() => {
        document.getElementById('directory-section')?.scrollIntoView({ behavior: 'smooth' });
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  const savedBrandsList = brands.filter((b) => savedBrandIds.includes(b.id));

  if (activeSection === 'admin' && user && isAdmin) {
    return (
      <AdminDashboard
        adminEmail={user.email ?? userSettings?.email ?? 'Admin'}
        aesthetics={aesthetics}
        priceSegments={priceSegments}
        onAdminUpdateBrand={handleAdminUpdateBrand}
        onRefreshCatalog={loadCatalog}
        onClientView={() => handleNavigate('discover')}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#0D0E11] text-[#F4F4F0]">
      <TopBar
        activeSection={activeSection}
        onNavigate={handleNavigate}
        user={user}
        isAdmin={isAdmin}
        savedCount={savedBrandIds.length}
        authLoading={authLoading}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      {!isOnline && !offlineBannerDismissed && (
        <div className="mx-auto mt-3 w-full max-w-6xl px-4 sm:px-6">
          <StatusBanner
            tone="warning"
            title="Offline mode"
            message="You appear to be offline. Live AI photo analysis, brand searches, and account sync need a connection."
            onDismiss={() => setOfflineBannerDismissed(true)}
          />
        </div>
      )}

      {bannerNotice && (
        <div className="mx-auto mt-3 w-full max-w-6xl px-4 sm:px-6">
          <StatusBanner
            tone={bannerNotice.tone}
            title={bannerNotice.title}
            message={bannerNotice.message}
            actions={bannerNotice.actions}
            onDismiss={() => setBannerNotice(null)}
          />
        </div>
      )}

      <main className="flex-1">
        {activeSection === 'admin' ? (
          <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <StatusBanner
              tone="warning"
              title="Admin access required (403)"
              message="Only authorized administrator accounts can access the Admin Portal."
              actions={[
                ...(!user
                  ? [{ label: 'Sign In', onClick: () => void handleSignIn() }]
                  : []),
                {
                  label: 'Client View',
                  variant: user ? 'primary' : 'secondary',
                  onClick: () => handleNavigate('discover'),
                },
              ]}
            />
          </section>
        ) : activeSection === 'saved' ? (
          <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
            <div className="mb-8 flex flex-col justify-between gap-4 border-b border-zinc-800 pb-6 sm:flex-row sm:items-end">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#EAB308]">Personal Rotation</p>
                <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-[#F4F4F0] sm:text-5xl">
                  Saved Alternative Labels
                </h1>
              </div>
              {user && (
                <span className="text-xs text-zinc-400 break-all sm:break-normal">
                  Signed in as {user.email}
                  {isAdmin ? ' · Admin' : ''}
                </span>
              )}
            </div>

            {user && userSettings && (
              <form
                onSubmit={handleSaveUserSettings}
                className="mb-8 rounded-sm border border-zinc-800 bg-[#15171C] p-4 sm:p-5"
              >
                <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#EAB308]">Personal Search Settings</p>
                    <p className="mt-1 text-xs text-zinc-400">
                      Applied only to your searches without affecting other users.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:flex sm:flex-wrap sm:items-end">
                    <div className="w-full sm:w-auto">
                      <label
                        htmlFor="user-default-budget"
                        className="block text-xs font-semibold text-zinc-300"
                      >
                        Default Budget
                      </label>
                      <select
                        id="user-default-budget"
                        value={draftDefaultBudget}
                        onChange={(e) =>
                          setDraftDefaultBudget(e.target.value as BudgetOptionSlug)
                        }
                        className="mt-1.5 min-h-[44px] w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none sm:w-auto sm:text-xs"
                      >
                        <option value="cheaper">Cheaper Tier</option>
                        <option value="budget">Budget (Under $130)</option>
                        <option value="accessible">Accessible (Under $275)</option>
                        <option value="mid-range">Mid-Range (Under $490)</option>
                        <option value="contemporary">Contemporary (Under $950)</option>
                        <option value="all">All Tiers</option>
                      </select>
                    </div>

                    <div className="w-full sm:w-auto">
                      <label
                        htmlFor="user-max-popularity"
                        className="block text-xs font-semibold text-zinc-300"
                      >
                        Max Popularity Cap:{' '}
                        <span className="font-mono-tabular text-[#FACC15]">
                          {draftMaxPopularity}/100
                        </span>
                      </label>
                      <input
                        id="user-max-popularity"
                        type="range"
                        min={10}
                        max={100}
                        step={1}
                        value={draftMaxPopularity}
                        onChange={(e) => setDraftMaxPopularity(Number(e.target.value))}
                        className="mt-2 h-8 w-full accent-[#EAB308] sm:w-44"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="min-h-[44px] w-full cursor-pointer rounded-sm bg-[#EAB308] px-4 py-2 text-xs font-bold text-[#0D0E11] hover:bg-[#FACC15] disabled:opacity-50 whitespace-nowrap shrink-0 sm:w-auto"
                    >
                      {savingSettings ? 'Saving...' : 'Save Preferences'}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {!user ? (
              <div className="rounded-sm border border-zinc-800 bg-[#15171C] p-6 text-center sm:p-10">
                <p className="text-sm text-zinc-300">
                  Sign in with Google to save independent labels and sync your shortlist across sessions.
                </p>
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={authLoading}
                  className="mt-4 min-h-[44px] w-full cursor-pointer rounded-sm bg-[#EAB308] px-5 py-2.5 text-xs font-bold text-[#0D0E11] hover:bg-[#FACC15] sm:w-auto"
                >
                  {authLoading ? 'Signing In...' : 'Sign In with Google'}
                </button>
              </div>
            ) : savedBrandsList.length === 0 ? (
              <div className="rounded-sm border border-zinc-800 bg-[#15171C] p-6 text-center sm:p-10">
                <p className="text-sm text-zinc-300">
                  Your shortlist is currently empty. Save any alternative brand from search results or the directory.
                </p>
                <button
                  type="button"
                  onClick={() => handleNavigate('discover')}
                  className="mt-4 min-h-[44px] w-full cursor-pointer rounded-sm bg-[#EAB308] px-5 py-2.5 text-xs font-bold text-[#0D0E11] hover:bg-[#FACC15] sm:w-auto"
                >
                  Explore Brands
                </button>
              </div>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {savedBrandsList.map((brand) => (
                  <BrandCard
                    key={brand.id}
                    brand={brand}
                    isSaved={true}
                    savingId={savingId}
                    onToggleSave={handleToggleSave}
                    onFindSimilar={handleSearchBrand}
                    isAdmin={isAdmin}
                    priceSegments={priceSegments}
                    onAdminUpdateBrand={handleAdminUpdateBrand}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          <>
            {/* Urban Streetwear Split Hero */}
            <section className="border-b border-zinc-800 bg-[#121419]">
              <div className="mx-auto grid max-w-6xl items-stretch gap-6 px-4 py-8 sm:gap-8 sm:px-6 sm:py-10 lg:grid-cols-12 lg:py-14">
                <div className="flex min-w-0 flex-col justify-center lg:col-span-7">
                  <p className="text-xs font-semibold tracking-wide text-[#EAB308]">
                    Independent Streetwear &amp; Contemporary Labels
                  </p>
                  <h1 className="font-display mt-3 max-w-2xl text-3xl font-bold leading-[1.04] tracking-tight text-[#F4F4F0] text-balance sm:text-5xl lg:text-6xl">
                    Find underground labels with the silhouette you want, without the hype markup.
                  </h1>
                  <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-base">
                    Drop a fit photo for AI garment breakdown or search an admired label. We rank lesser-known streetwear and contemporary ateliers by aesthetic similarity and budget.
                  </p>
                  <div className="mt-6 grid max-w-lg grid-cols-3 gap-3 border-t border-zinc-800 pt-5 sm:mt-7 sm:gap-6">
                    <div className="min-w-0">
                      <p className="font-mono-tabular text-2xl font-semibold text-[#FACC15]">
                        {brands.length || 33}
                      </p>
                      <p className="text-xs text-zinc-400">Indexed Labels</p>
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F0]">
                        {aesthetics.length || 8}
                      </p>
                      <p className="text-xs text-zinc-400">Style Movements</p>
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono-tabular text-2xl font-semibold text-[#F4F4F0]">
                        {priceSegments.length || 5}
                      </p>
                      <p className="text-xs text-zinc-400">Price Tiers</p>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <div className="h-full min-h-[220px] sm:min-h-[260px] overflow-hidden rounded-sm border border-zinc-800 bg-zinc-900">
                    <img
                      src={HERO_IMAGE}
                      alt="Streetwear editorial model in washed charcoal jacket and raw denim in concrete studio"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* Primary Search Studio */}
            <div className="mx-auto -mt-5 max-w-6xl px-4 sm:px-6">
              <SearchStudio
                brands={brands}
                aesthetics={aesthetics}
                mode={searchMode}
                onModeChange={setSearchMode}
                brandQuery={brandQuery}
                onBrandQueryChange={setBrandQuery}
                budget={activeBudget}
                onBudgetChange={handleBudgetChange}
                loading={searchLoading}
                manualPreset={manualPreset}
                onSearchBrand={handleSearchBrand}
                onSearchPhoto={handleSearchPhoto}
                onSearchManual={handleSearchManual}
              />
            </div>

            {/* Dynamic Results Area */}
            <ResultsSection
              loading={searchLoading}
              error={searchError}
              unrecognizedPhoto={unrecognizedPhoto}
              searchResult={searchResult}
              savedBrandIds={savedBrandIds}
              savingId={savingId}
              onToggleSave={handleToggleSave}
              onSelectBrandSuggestion={handleSearchBrand}
              isAdmin={isAdmin}
              priceSegments={priceSegments}
              onAdminUpdateBrand={handleAdminUpdateBrand}
              onSwitchToManual={() => {
                setUnrecognizedPhoto(null);
                setSearchError(null);
                setSearchMode('manual');
                window.scrollTo({ top: 260, behavior: 'smooth' });
              }}
              onSwitchToPhoto={() => {
                setUnrecognizedPhoto(null);
                setSearchError(null);
                setSearchMode('photo');
                window.scrollTo({ top: 260, behavior: 'smooth' });
              }}
              onWidenBudget={handleWidenBudget}
              onSignIn={handleSignIn}
              onDismissError={() => setSearchError(null)}
              onDismissUnrecognizedPhoto={() => setUnrecognizedPhoto(null)}
            />

            {/* Directory & Aesthetics */}
            {catalogError ? (
              <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
                <StatusBanner
                  tone="error"
                  title="Could not load brand catalog"
                  message={catalogError}
                  onDismiss={() => setCatalogError(null)}
                  actions={[
                    {
                      label: 'Retry Loading Catalog',
                      onClick: () => void loadCatalog(),
                    },
                  ]}
                />
              </div>
            ) : catalogLoading ? (
              <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
                <div className="h-64 animate-pulse rounded-sm bg-zinc-900" />
              </div>
            ) : (
              <DirectorySection
                aesthetics={aesthetics}
                brands={brands}
                priceSegments={priceSegments}
                savedBrandIds={savedBrandIds}
                savingId={savingId}
                onToggleSave={handleToggleSave}
                onFindSimilar={handleSearchBrand}
                isAdmin={isAdmin}
                onAdminUpdateBrand={handleAdminUpdateBrand}
                onExploreAesthetic={(aesthetic) => {
                  const preset: ManualSearchParams = {
                    clothingType: '',
                    fashionAesthetic: aesthetic.name,
                    material: '',
                    mainColors: [],
                    styleCharacteristics: aesthetic.keywords.slice(0, 4),
                  };
                  setManualPreset(preset);
                  setSearchMode('manual');
                  void handleSearchManual(preset);
                }}
              />
            )}
          </>
        )}
      </main>

      <footer className="safe-area-bottom border-t border-zinc-800 bg-[#0D0E11]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 py-8 text-xs text-zinc-500 sm:flex-row sm:items-center sm:px-6">
          <span className="font-semibold text-[#F4F4F0]">Alternative Fashion Finder</span>
          <span>Aesthetic-driven discovery across independent streetwear and contemporary labels.</span>
        </div>
      </footer>
    </div>
  );
}
