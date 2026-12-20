import { useEffect, useRef, useState } from 'react';
import { Camera, Search, SlidersHorizontal, Upload, X } from 'lucide-react';
import type {
  AestheticDTO,
  BrandSummaryDTO,
  BudgetOptionSlug,
} from '../types/fashion.ts';
import { StatusBanner } from './StatusBanner.tsx';

export type SearchMode = 'brand' | 'photo' | 'manual';

export interface ManualSearchParams {
  clothingType: string;
  fashionAesthetic: string;
  material: string;
  mainColors: string[];
  styleCharacteristics: string[];
}

interface SearchStudioProps {
  brands: BrandSummaryDTO[];
  aesthetics: AestheticDTO[];
  mode: SearchMode;
  onModeChange: (mode: SearchMode) => void;
  brandQuery: string;
  onBrandQueryChange: (val: string) => void;
  budget: BudgetOptionSlug;
  onBudgetChange: (val: BudgetOptionSlug) => void;
  loading: boolean;
  manualPreset?: ManualSearchParams | null;
  onSearchBrand: (brandName?: string) => void;
  onSearchPhoto: (imageBase64: string, mimeType: string, excludedBrand?: string) => void;
  onSearchManual: (params: ManualSearchParams) => void;
}

const BUDGET_OPTIONS: Array<{ slug: BudgetOptionSlug; label: string; hint: string }> = [
  { slug: 'cheaper', label: 'Cheaper Tier', hint: 'Below searched brand' },
  { slug: 'budget', label: 'Under $130', hint: 'Budget' },
  { slug: 'accessible', label: 'Under $275', hint: 'Accessible' },
  { slug: 'mid-range', label: 'Under $490', hint: 'Mid-Range' },
  { slug: 'contemporary', label: 'Under $950', hint: 'Contemporary' },
  { slug: 'all', label: 'All Tiers', hint: 'Unfiltered' },
];

const QUICK_BENCHMARK_BRANDS = [
  'Carhartt WIP',
  'Acne Studios',
  'Rick Owens',
  "Arc'teryx Veilance",
  'The Row',
  'Toteme',
];

const CLOTHING_TYPES = [
  'Overcoat',
  'Chore Jacket',
  'Shell Jacket',
  'Blazer',
  'Knitwear',
  'Trousers',
  'Shirt',
  'Jeans',
  'Bag',
];

const MATERIALS = [
  'Wool',
  'Cashmere',
  'Cotton Canvas',
  'Ripstop Nylon',
  'Selvedge Denim',
  'Cotton Poplin',
  'Boiled Wool',
  'Leather',
];

const CHARACTERISTICS_LIST = [
  'oversized',
  'clean lines',
  'relaxed tailoring',
  'unbranded',
  'asymmetric',
  'draped',
  'monochrome',
  'utility pockets',
  'waterproof',
  'pleated',
  'heavyweight cotton',
  'boxy silhouette',
];

const SUPPORTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_RAW_FILE_BYTES = 20 * 1024 * 1024; // 20 MB raw file cap
const MAX_PROCESSED_IMAGE_BYTES = 7.5 * 1024 * 1024; // Fits safely under 8 MB server binary cap
const MAX_IMAGE_DIMENSION = 1600;
const JPEG_COMPRESSION_QUALITY = 0.85;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length > 0) {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx === -1 ? dataUrl : dataUrl.slice(commaIdx + 1);
  return Math.floor((base64.length * 3) / 4);
}

async function optimizeGarmentImage(
  file: File,
): Promise<{ dataUrl: string; mimeType: string; note: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(
          new Error(
            'Unable to decode this image. Please choose a standard JPEG, PNG, or WebP file.',
          ),
        );
      el.src = objectUrl;
    });

    const naturalW = img.naturalWidth;
    const naturalH = img.naturalHeight;
    if (!naturalW || !naturalH) {
      throw new Error('The selected image has invalid dimensions.');
    }

    const largestSide = Math.max(naturalW, naturalH);
    const scale = largestSide > MAX_IMAGE_DIMENSION ? MAX_IMAGE_DIMENSION / largestSide : 1;
    const targetW = Math.max(1, Math.round(naturalW * scale));
    const targetH = Math.max(1, Math.round(naturalH * scale));

    const needsResize = scale < 1;
    const shouldCompressAsJpeg =
      needsResize ||
      file.size > 1_000_000 ||
      (file.type !== 'image/jpeg' && file.size > 500_000);

    if (!shouldCompressAsJpeg) {
      const rawDataUrl = await readFileAsDataUrl(file);
      return {
        dataUrl: rawDataUrl,
        mimeType: file.type,
        note: `${naturalW}×${naturalH}px · ${Math.max(1, Math.round(file.size / 1024))} KB`,
      };
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser image processing is unavailable right now.');
    }

    // Fill background in case source PNG/WebP contains alpha transparency
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const compressedDataUrl = canvas.toDataURL('image/jpeg', JPEG_COMPRESSION_QUALITY);
    const compressedBytes = estimateDataUrlBytes(compressedDataUrl);

    if (compressedBytes > MAX_PROCESSED_IMAGE_BYTES) {
      throw new Error(
        'Processed image is still larger than 7.5 MB. Please upload a smaller garment photo.',
      );
    }

    return {
      dataUrl: compressedDataUrl,
      mimeType: 'image/jpeg',
      note: `${targetW}×${targetH}px · optimized JPEG (${Math.max(1, Math.round(compressedBytes / 1024))} KB)`,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function SearchStudio({
  brands,
  aesthetics,
  mode,
  onModeChange,
  brandQuery,
  onBrandQueryChange,
  budget,
  onBudgetChange,
  loading,
  manualPreset,
  onSearchBrand,
  onSearchPhoto,
  onSearchManual,
}: SearchStudioProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFileData, setSelectedFileData] = useState<{
    base64: string;
    mimeType: string;
  } | null>(null);
  const [imageMetaNote, setImageMetaNote] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [optimizingPhoto, setOptimizingPhoto] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [photoExcludedBrand, setPhotoExcludedBrand] = useState('');

  const [manualType, setManualType] = useState('Chore Jacket');
  const [manualAesthetic, setManualAesthetic] = useState('Heritage Workwear');
  const [manualMaterial, setManualMaterial] = useState('Cotton Canvas');
  const [manualColor, setManualColor] = useState('Charcoal');
  const [manualCharacteristics, setManualCharacteristics] = useState<string[]>([
    'oversized',
    'utility pockets',
  ]);

  useEffect(() => {
    if (!manualPreset) return;
    setManualType(manualPreset.clothingType);
    setManualAesthetic(manualPreset.fashionAesthetic);
    setManualMaterial(manualPreset.material);
    setManualColor(manualPreset.mainColors[0] ?? '');
    setManualCharacteristics(manualPreset.styleCharacteristics.slice(0, 5));
  }, [manualPreset]);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  function stopCameraStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }

  async function openDeviceCamera() {
    setCameraError(null);
    setPhotoError(null);

    // On mobile touch devices, native capture="environment" opens the phone camera sheet reliably in PWA/standalone mode
    const isCoarsePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;

    if (isCoarsePointer || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (cameraInputRef.current) {
        cameraInputRef.current.click();
        return;
      }
      setCameraError(
        'Camera access is unavailable in this browser context. Please upload a garment photo instead.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch {
      setCameraError(
        'Camera permission was declined or no camera was detected. You can open your camera app or upload an image file below.',
      );
    }
  }

  function captureCameraFrame() {
    const video = videoRef.current;
    if (!video) return;

    setPhotoError(null);
    const rawW = video.videoWidth || 960;
    const rawH = video.videoHeight || 720;
    const largestSide = Math.max(rawW, rawH);
    const scale = largestSide > MAX_IMAGE_DIMENSION ? MAX_IMAGE_DIMENSION / largestSide : 1;
    const width = Math.max(1, Math.round(rawW * scale));
    const height = Math.max(1, Math.round(rawH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setCameraError('Could not capture frame from camera.');
      return;
    }

    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_COMPRESSION_QUALITY);
    const approxKb = Math.max(1, Math.round(estimateDataUrlBytes(dataUrl) / 1024));
    setPreviewUrl(dataUrl);
    setSelectedFileData({ base64: dataUrl, mimeType: 'image/jpeg' });
    setImageMetaNote(`${width}×${height}px · camera JPEG (${approxKb} KB)`);
    stopCameraStream();
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file) return;

    setPhotoError(null);
    setCameraError(null);

    if (!SUPPORTED_IMAGE_TYPES.has(file.type)) {
      setPreviewUrl(null);
      setSelectedFileData(null);
      setImageMetaNote(null);
      setPhotoError(
        `Unsupported file format (${file.type || file.name}). Please upload a JPEG, PNG, or WebP garment photograph.`,
      );
      return;
    }

    if (file.size < 100) {
      setPreviewUrl(null);
      setSelectedFileData(null);
      setImageMetaNote(null);
      setPhotoError('The selected file appears empty or corrupted.');
      return;
    }

    if (file.size > MAX_RAW_FILE_BYTES) {
      setPreviewUrl(null);
      setSelectedFileData(null);
      setImageMetaNote(null);
      setPhotoError('Image file exceeds the 20 MB upload limit. Please select a smaller photo.');
      return;
    }

    setOptimizingPhoto(true);
    try {
      const optimized = await optimizeGarmentImage(file);
      setPreviewUrl(optimized.dataUrl);
      setSelectedFileData({ base64: optimized.dataUrl, mimeType: optimized.mimeType });
      setImageMetaNote(optimized.note);
    } catch (err) {
      setPreviewUrl(null);
      setSelectedFileData(null);
      setImageMetaNote(null);
      setPhotoError(
        err instanceof Error
          ? err.message
          : 'Could not prepare this image. Please try another JPEG, PNG, or WebP file.',
      );
    } finally {
      setOptimizingPhoto(false);
    }
  }

  const filteredSuggestions = brandQuery.trim()
    ? brands
        .filter((b) => b.name.toLowerCase().includes(brandQuery.trim().toLowerCase()))
        .slice(0, 6)
    : [];

  function handlePrimarySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'brand') {
      setShowSuggestions(false);
      onSearchBrand();
    } else if (mode === 'photo') {
      if (selectedFileData && !optimizingPhoto) {
        onSearchPhoto(
          selectedFileData.base64,
          selectedFileData.mimeType,
          photoExcludedBrand || undefined,
        );
      }
    } else {
      onSearchManual({
        clothingType: manualType,
        fashionAesthetic: manualAesthetic,
        material: manualMaterial,
        mainColors: manualColor.trim() ? [manualColor.trim()] : [],
        styleCharacteristics: manualCharacteristics,
      });
    }
  }

  function toggleManualCharacteristic(trait: string) {
    setManualCharacteristics((prev) =>
      prev.includes(trait) ? prev.filter((item) => item !== trait) : [...prev, trait].slice(0, 5),
    );
  }

  return (
    <section className="rounded-sm border border-zinc-800 bg-[#15171C] p-4 sm:p-7 shadow-lg">
      {/* Mode Switcher Tabs */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between border-b border-zinc-800 pb-4">
        <div
          role="tablist"
          aria-label="Search mode"
          className="grid w-full grid-cols-3 sm:inline-flex sm:w-auto rounded-sm bg-[#0D0E11] p-1 border border-zinc-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'brand'}
            onClick={() => {
              stopCameraStream();
              onModeChange('brand');
            }}
            className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 sm:gap-2 rounded-sm px-2 sm:px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'brand'
                ? 'bg-[#EAB308] text-[#0D0E11]'
                : 'text-zinc-400 hover:text-[#F4F4F0]'
            }`}
          >
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Brand</span>
            <span className="hidden sm:inline">Search by Brand</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'photo'}
            onClick={() => onModeChange('photo')}
            className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 sm:gap-2 rounded-sm px-2 sm:px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'photo'
                ? 'bg-[#EAB308] text-[#0D0E11]'
                : 'text-zinc-400 hover:text-[#F4F4F0]'
            }`}
          >
            <Camera className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Photo</span>
            <span className="hidden sm:inline">Search by Photo</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'manual'}
            onClick={() => {
              stopCameraStream();
              onModeChange('manual');
            }}
            className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 sm:gap-2 rounded-sm px-2 sm:px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'manual'
                ? 'bg-[#EAB308] text-[#0D0E11]'
                : 'text-zinc-400 hover:text-[#F4F4F0]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Manual</span>
            <span className="hidden sm:inline">Manual Style</span>
          </button>
        </div>

        <span className="font-mono-tabular text-xs text-zinc-400">
          {brands.length} indexed labels
        </span>
      </div>

      <form onSubmit={handlePrimarySubmit} className="mt-5 space-y-5">
        {/* BRAND SEARCH PANEL */}
        {mode === 'brand' && (
          <div>
            <label
              htmlFor="brand-search-input"
              className="block text-xs font-semibold text-zinc-300"
            >
              Enter a streetwear or luxury label to match
            </label>
            <div className="relative mt-2">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                id="brand-search-input"
                type="text"
                value={brandQuery}
                onChange={(e) => {
                  onBrandQueryChange(e.target.value);
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                placeholder="e.g., Carhartt WIP, Rick Owens, Arc'teryx Veilance, Acne Studios..."
                className="w-full rounded-sm border border-zinc-700 bg-[#0D0E11] py-3 pr-4 pl-10 text-sm text-[#F4F4F0] placeholder:text-zinc-500 focus:border-[#EAB308] focus:outline-none"
              />

              {showSuggestions && filteredSuggestions.length > 0 && (
                <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-sm border border-zinc-700 bg-[#1B1E25] shadow-xl">
                  {filteredSuggestions.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onBrandQueryChange(item.name);
                          setShowSuggestions(false);
                          onSearchBrand(item.name);
                        }}
                        className="flex w-full cursor-pointer items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-zinc-800"
                      >
                        <span className="font-semibold text-[#F4F4F0]">{item.name}</span>
                        <span className="text-xs text-zinc-400">
                          {item.primaryAesthetic} · {item.priceSegment.name}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
              <span className="text-zinc-400">Popular searches:</span>
              {QUICK_BENCHMARK_BRANDS.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    onBrandQueryChange(name);
                    setShowSuggestions(false);
                    onSearchBrand(name);
                  }}
                  className="cursor-pointer font-semibold text-[#F4F4F0] underline decoration-zinc-600 underline-offset-4 hover:text-[#FACC15] hover:decoration-[#EAB308] whitespace-nowrap shrink-0"
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* PHOTO SEARCH PANEL */}
        {mode === 'photo' && (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-zinc-200">
                  Upload a fit pic or garment photo, or use your camera
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Visual recognition extracts garment cut, fabrics, colorway, and aesthetic, then matches underground alternatives.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-zinc-700 bg-[#1B1E25] px-3.5 py-2 text-xs font-semibold text-[#F4F4F0] hover:border-zinc-500 hover:bg-zinc-800 whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5 shrink-0" />
                  Upload Image
                </button>
                <button
                  type="button"
                  onClick={() => (cameraOpen ? stopCameraStream() : void openDeviceCamera())}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-zinc-700 bg-[#1B1E25] px-3.5 py-2 text-xs font-semibold text-[#F4F4F0] hover:border-zinc-500 hover:bg-zinc-800 whitespace-nowrap"
                >
                  <Camera className="h-3.5 w-3.5 shrink-0" />
                  {cameraOpen ? 'Close Camera' : 'Take Photo'}
                </button>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                void handleFileSelected(file);
              }}
              className="hidden"
            />

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                void handleFileSelected(file);
              }}
              className="hidden"
            />

            {photoError && (
              <StatusBanner
                tone="error"
                title="Unable to use selected photo"
                message={photoError}
                onDismiss={() => setPhotoError(null)}
                actions={[
                  {
                    label: 'Choose Another Photo',
                    onClick: () => {
                      setPhotoError(null);
                      fileInputRef.current?.click();
                    },
                  },
                  {
                    label: 'Switch to Manual Style',
                    variant: 'secondary',
                    onClick: () => {
                      setPhotoError(null);
                      onModeChange('manual');
                    },
                  },
                ]}
              />
            )}

            {cameraError && (
              <StatusBanner
                tone="warning"
                title="Camera preview unavailable"
                message={cameraError}
                onDismiss={() => setCameraError(null)}
                actions={[
                  {
                    label: 'Open Camera App',
                    onClick: () => {
                      setCameraError(null);
                      cameraInputRef.current?.click();
                    },
                  },
                  {
                    label: 'Upload from Gallery',
                    variant: 'secondary',
                    onClick: () => {
                      setCameraError(null);
                      fileInputRef.current?.click();
                    },
                  },
                ]}
              />
            )}

            {cameraOpen && (
              <div className="overflow-hidden rounded-sm border border-zinc-700 bg-black">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="aspect-[4/3] w-full max-h-80 object-cover"
                />
                <div className="flex items-center justify-between bg-[#0D0E11] px-4 py-3 text-[#F4F4F0]">
                  <span className="text-xs text-zinc-400">
                    Frame the jacket, knit, or trousers clearly
                  </span>
                  <button
                    type="button"
                    onClick={captureCameraFrame}
                    className="cursor-pointer rounded-sm bg-[#EAB308] px-4 py-1.5 text-xs font-bold text-[#0D0E11] hover:bg-[#FACC15] whitespace-nowrap shrink-0"
                  >
                    Capture Photo
                  </button>
                </div>
              </div>
            )}

            {!cameraOpen && previewUrl && (
              <div className="relative flex items-center gap-4 rounded-sm border border-zinc-700 bg-[#0D0E11] p-3">
                <img
                  src={previewUrl}
                  alt="Uploaded garment preview"
                  className="h-24 w-24 rounded-sm object-cover border border-zinc-700 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#F4F4F0]">Garment image ready</p>
                  {imageMetaNote && (
                    <p className="font-mono-tabular mt-0.5 text-[11px] text-zinc-400">
                      {imageMetaNote}
                    </p>
                  )}
                  <p className="mt-0.5 text-xs text-zinc-400">
                    Pick your target budget below and hit Find Alternatives.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewUrl(null);
                    setSelectedFileData(null);
                    setImageMetaNote(null);
                    setPhotoError(null);
                  }}
                  aria-label="Clear uploaded photo"
                  className="cursor-pointer rounded-sm p-2 text-zinc-400 hover:bg-zinc-800 hover:text-[#F4F4F0]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {!cameraOpen && !previewUrl && (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleFileSelected(e.dataTransfer.files?.[0]);
                }}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
                }}
                className="flex cursor-pointer flex-col items-center justify-center rounded-sm border border-dashed border-zinc-700 bg-[#0D0E11] px-6 py-8 text-center transition-colors hover:border-[#EAB308] hover:bg-[#1B1E25]"
              >
                <Upload className="h-5 w-5 text-zinc-400" />
                <p className="mt-2 text-sm font-semibold text-[#F4F4F0]">
                  {optimizingPhoto
                    ? 'Optimizing garment photo...'
                    : 'Drop a clothing photo here or browse files'}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Supports JPEG, PNG, or WebP (max 20 MB, resized to 1600px)
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-t border-zinc-800/80 pt-3">
              <label
                htmlFor="photo-exclude-brand"
                className="text-xs font-medium text-zinc-400"
              >
                Exclude original brand from matches (optional)
              </label>
              <select
                id="photo-exclude-brand"
                value={photoExcludedBrand}
                onChange={(e) => setPhotoExcludedBrand(e.target.value)}
                className="w-full sm:w-64 rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-1.5 text-xs text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
              >
                <option value="">None (include all matching labels)</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* MANUAL STYLE SEARCH PANEL */}
        {mode === 'manual' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="manual-aesthetic" className="block text-xs font-semibold text-zinc-300">
                Fashion Aesthetic
              </label>
              <select
                id="manual-aesthetic"
                value={manualAesthetic}
                onChange={(e) => setManualAesthetic(e.target.value)}
                className="mt-1.5 w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2.5 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
              >
                {aesthetics.map((a) => (
                  <option key={a.id} value={a.name}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="manual-type" className="block text-xs font-semibold text-zinc-300">
                Clothing Type
              </label>
              <select
                id="manual-type"
                value={manualType}
                onChange={(e) => setManualType(e.target.value)}
                className="mt-1.5 w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2.5 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
              >
                <option value="">Any Garment Type</option>
                {CLOTHING_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="manual-material" className="block text-xs font-semibold text-zinc-300">
                Primary Material
              </label>
              <select
                id="manual-material"
                value={manualMaterial}
                onChange={(e) => setManualMaterial(e.target.value)}
                className="mt-1.5 w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2.5 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
              >
                <option value="">Any Material</option>
                {MATERIALS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="manual-color" className="block text-xs font-semibold text-zinc-300">
                Main Color
              </label>
              <input
                id="manual-color"
                type="text"
                value={manualColor}
                onChange={(e) => setManualColor(e.target.value)}
                placeholder="e.g., Charcoal, Olive, Indigo"
                className="mt-1.5 w-full rounded-sm border border-zinc-700 bg-[#0D0E11] px-3 py-2.5 text-sm text-[#F4F4F0] focus:border-[#EAB308] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <span className="block text-xs font-semibold text-zinc-300">
                Style Characteristics (select up to 5)
              </span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CHARACTERISTICS_LIST.map((trait) => {
                  const selected = manualCharacteristics.includes(trait);
                  return (
                    <button
                      key={trait}
                      type="button"
                      onClick={() => toggleManualCharacteristic(trait)}
                      className={`cursor-pointer rounded-sm border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? 'border-[#EAB308] bg-[#EAB308] text-[#0D0E11] font-semibold'
                          : 'border-zinc-700 bg-[#0D0E11] text-zinc-300 hover:border-zinc-500'
                      }`}
                    >
                      {trait}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* BUDGET RANGE SELECTOR + SEARCH CTA */}
        <div className="border-t border-zinc-800 pt-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex-1">
              <span className="block text-xs font-semibold text-zinc-300">
                Target Budget Range
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {BUDGET_OPTIONS.filter((opt) =>
                  mode === 'brand' ? true : opt.slug !== 'cheaper',
                ).map((opt) => {
                  const active = budget === opt.slug;
                  return (
                    <button
                      key={opt.slug}
                      type="button"
                      onClick={() => onBudgetChange(opt.slug)}
                      className={`min-h-[48px] cursor-pointer rounded-sm border px-2.5 py-2 text-left transition-colors ${
                        active
                          ? 'border-[#EAB308] bg-[#EAB308] text-[#0D0E11]'
                          : 'border-zinc-800 bg-[#0D0E11] text-[#F4F4F0] hover:border-zinc-600'
                      }`}
                    >
                      <span className="block text-xs font-bold whitespace-nowrap truncate">
                        {opt.label}
                      </span>
                      <span
                        className={`block text-[11px] whitespace-nowrap truncate ${
                          active ? 'text-[#0D0E11]/80 font-medium' : 'text-zinc-400'
                        }`}
                      >
                        {opt.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || optimizingPhoto || (mode === 'photo' && !selectedFileData)}
              className="min-h-[48px] w-full lg:w-auto cursor-pointer rounded-sm bg-[#EAB308] px-6 py-3 text-sm font-bold text-[#0D0E11] transition-colors hover:bg-[#FACC15] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {loading ? 'Matching Brands...' : 'Find Alternatives'}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
