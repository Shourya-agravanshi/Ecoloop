import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Cpu,
  IndianRupee,
  Loader2,
  PackageCheck,
  RefreshCw,
  Scale,
  ScanLine,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { TRANSLATIONS } from '../i18n';
import { authService } from '../services/auth';
import { store } from '../services/store';
import { uploadEcoLoopImage } from '../lib/firebaseStorageUpload';
import type {
  AiBagAnalysisResult,
  BagColor,
  Language,
  RecyclingBagRecord,
  RecyclingRewardConfig,
  ResidentProfile,
} from '../types';
import {
  DEFAULT_CLASSIFICATION_RULES,
  DEFAULT_PAYOUT_BANDS,
  getBagColorRatePerKg,
  getPurityQualityFactor,
} from '../utils/recyclingPerformance';
import { AnimatedMetricValue, InfoPopover } from './common/InteractiveUI';
import { LiveCameraCapture, type CapturedCameraPhoto } from './common/LiveCameraCapture';

interface AiPurityDemoProps {
  language: Language;
}

const MAX_FILE_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);

type WorkflowState =
  | 'no_image'
  | 'image_ready'
  | 'analyzing'
  | 'success'
  | 'error'
  | 'submitted_pending';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const AiPurityDemo: React.FC<AiPurityDemoProps> = ({ language }) => {
  const t = TRANSLATIONS[language];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const currentUser = authService.getCurrentUser();

  // Live synced store data
  const [rewardConfig, setRewardConfig] = useState<RecyclingRewardConfig>(() =>
    store.getRewardConfig()
  );
  const [residents, setResidents] = useState<ResidentProfile[]>(() => store.getResidents());

  useEffect(() => {
    const sync = () => {
      setRewardConfig(store.getRewardConfig());
      setResidents(store.getResidents());
    };
    sync();
    return store.subscribe(sync);
  }, []);

  // Upload & Camera Image Preview state
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [uploadedFileSize, setUploadedFileSize] = useState<number>(0);
  const [uploadedMimeType, setUploadedMimeType] = useState<string>('image/jpeg');
  const [imageDataUrl, setImageDataUrl] = useState<string>('');
  const [imageDimensions, setImageDimensions] = useState<{ w: number; h: number } | null>(null);
  const [imageSource, setImageSource] = useState<'upload' | 'camera' | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Bag configuration state
  const [bagColor, setBagColor] = useState<BagColor>('green');
  const [hasScaleWeight, setHasScaleWeight] = useState<boolean>(true);
  const [measuredWeightInput, setMeasuredWeightInput] = useState<string>('4.20');

  // Analysis lifecycle state
  const [workflowState, setWorkflowState] = useState<WorkflowState>('no_image');
  const [analysisResult, setAnalysisResult] = useState<AiBagAnalysisResult | null>(null);
  const [analysisError, setAnalysisError] = useState<{ code?: string; message: string } | null>(null);

  // Queue integration state (State 6)
  const [selectedResidentId, setSelectedResidentId] = useState<string>(
    currentUser?.role === 'resident' ? currentUser.id : residents[0]?.id || 'RES-1042'
  );
  const [submittingBag, setSubmittingBag] = useState<boolean>(false);
  const [submittedBagRecord, setSubmittedBagRecord] = useState<RecyclingBagRecord | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser?.role === 'resident') {
      setSelectedResidentId(currentUser.id);
    } else if (!selectedResidentId && residents.length > 0) {
      setSelectedResidentId(residents[0].id);
    }
  }, [currentUser?.id, currentUser?.role, residents, selectedResidentId]);

  const parsedMeasuredWeight = useMemo(() => {
    if (!hasScaleWeight) return null;
    const n = Number(measuredWeightInput);
    return Number.isFinite(n) && n > 0 ? Number(n.toFixed(2)) : null;
  }, [hasScaleWeight, measuredWeightInput]);

  // Re-evaluate bag classification & math immediately if user toggles bag color or scale weight after analysis
  useEffect(() => {
    if (!analysisResult || workflowState === 'analyzing' || workflowState === 'submitted_pending') {
      return;
    }
    const needReclassify =
      analysisResult.bagColor !== bagColor ||
      (analysisResult.totalWeightKg ?? null) !== parsedMeasuredWeight;
    if (!needReclassify) return;

    let cancelled = false;
    (async () => {
      const res = await store.reclassifyBagAnalysis({
        bagColor,
        measuredWeightKg: parsedMeasuredWeight,
        detectedItems: analysisResult.detectedItems,
        imageMimeType: analysisResult.imageMimeType,
        modelUsed: analysisResult.modelUsed,
        provider: analysisResult.provider,
      });
      if (!cancelled && res.success && res.analysis) {
        setAnalysisResult(res.analysis);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [bagColor, parsedMeasuredWeight, analysisResult, workflowState]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setAnalysisError(null);
    setSubmitError(null);
    setSubmittedBagRecord(null);

    const mimeLower = (file.type || '').toLowerCase();
    const extValid = /\.(jpe?g|png)$/i.test(file.name);
    if (!ALLOWED_MIME_TYPES.has(mimeLower) && !extValid) {
      setUploadError(
        `Unsupported file format (${file.type || file.name}). Please upload a valid JPG, JPEG, or PNG waste bag photograph.`
      );
      return;
    }

    if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
      setUploadError(
        file.size <= 0
          ? 'The selected image file is empty.'
          : `Image file size (${formatBytes(file.size)}) exceeds the 8 MB limit.`
      );
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      setUploadError('Could not read the selected image file. Please try another JPG or PNG photo.');
    };
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl.startsWith('data:image/')) {
        setUploadError('Invalid or corrupted image file.');
        return;
      }

      // Decode via Image() to confirm non-corrupted image dimensions before showing ready state
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
          setUploadError('Image dimensions are invalid or corrupted.');
          return;
        }
        setImageDataUrl(dataUrl);
        setUploadedFileName(file.name);
        setUploadedFileSize(file.size);
        setUploadedMimeType(mimeLower === 'image/png' ? 'image/png' : 'image/jpeg');
        setImageDimensions({ w: img.naturalWidth, h: img.naturalHeight });
        setImageSource('upload');
        setIsCameraOpen(false);
        setAnalysisResult(null);
        setWorkflowState('image_ready');
      };
      img.onerror = () => {
        setUploadError(
          'Uploaded file appears corrupted and cannot be rendered as a JPG/PNG photograph.'
        );
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setImageDataUrl('');
    setUploadedFileName('');
    setUploadedFileSize(0);
    setImageDimensions(null);
    setImageSource(null);
    setUploadError(null);
    setAnalysisResult(null);
    setAnalysisError(null);
    setSubmittedBagRecord(null);
    setSubmitError(null);
    setWorkflowState('no_image');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const runAiCheckForImage = async (targetDataUrl: string, targetMimeType: string) => {
    if (!targetDataUrl || workflowState === 'analyzing') return;
    if (hasScaleWeight && parsedMeasuredWeight === null) {
      setAnalysisError({
        code: 'INVALID_WEIGHT',
        message: 'Enter a valid measured bag weight greater than 0 kg, or switch off scale weight to run a visual-only composition estimate.',
      });
      setWorkflowState('error');
      return;
    }

    setWorkflowState('analyzing');
    setAnalysisError(null);
    setSubmitError(null);
    setSubmittedBagRecord(null);

    const res = await store.analyzeBagPhoto({
      imageData: targetDataUrl,
      mimeType: targetMimeType,
      bagColor,
      measuredWeightKg: parsedMeasuredWeight,
    });

    if (!res.success || !res.analysis) {
      setAnalysisError({
        code: res.code,
        message: res.error || 'AI vision inspection failed. You can retry without re-uploading.',
      });
      setWorkflowState('error');
      return;
    }

    setAnalysisResult(res.analysis);
    setWorkflowState('success');
  };

  const handleRunAiCheck = () => {
    void runAiCheckForImage(imageDataUrl, uploadedMimeType);
  };

  const handleUseCapturedPhoto = (photo: CapturedCameraPhoto) => {
    setUploadError(null);
    setAnalysisError(null);
    setSubmitError(null);
    setSubmittedBagRecord(null);
    setAnalysisResult(null);
    setImageDataUrl(photo.dataUrl);
    setUploadedFileName(photo.fileName);
    setUploadedFileSize(photo.byteSize);
    setUploadedMimeType(photo.mimeType);
    setImageDimensions({ w: photo.width, h: photo.height });
    setImageSource('camera');
    setIsCameraOpen(false);
    setWorkflowState('image_ready');
    if (fileInputRef.current) fileInputRef.current.value = '';
    void runAiCheckForImage(photo.dataUrl, photo.mimeType);
  };

  const handleSubmitToQueue = async () => {
    if (!analysisResult || submittingBag) return;
    if (hasScaleWeight && parsedMeasuredWeight === null) {
      setSubmitError('Please enter a bag weight (> 0 kg) before submitting to the verification queue.');
      return;
    }

    setSubmittingBag(true);
    setSubmitError(null);
    try {
      const weightToSubmit = parsedMeasuredWeight ?? 1.0;
      const targetResidentId = selectedResidentId || currentUser?.id || 'RES-1042';
      const photoUrl = await uploadEcoLoopImage({
        dataUrl: imageDataUrl,
        folder: 'bags',
        ownerId: targetResidentId,
        fileName: uploadedFileName || 'bag-inspection.jpg',
      });
      const res = await store.submitRecyclingBag({
        residentId: targetResidentId,
        bagColor: analysisResult.bagColor,
        wasteCategory: analysisResult.primaryWasteCategory,
        submittedWeightKg: weightToSubmit,
        kioskName: 'Indiranagar 100ft Rd (AI Pre-Screen)',
        aiAnalysisId: analysisResult.analysisId,
        aiEstimatedPurityPct: analysisResult.purityPct,
        aiConfidencePct: analysisResult.averageConfidencePct,
        aiDetectedItems: analysisResult.detectedItems,
        aiModelUsed: analysisResult.modelUsed,
        isWeightVerifiedByScale: false,
        verificationPhoto:
          photoUrl.startsWith('http') ||
          (photoUrl.startsWith('data:image/') && photoUrl.length <= 450_000)
            ? photoUrl
            : undefined,
        verificationNotes: `AI Pre-Check (${analysisResult.modelUsed}): Est. ${analysisResult.purityPct}% purity (${analysisResult.detectedItems.length} items detected). Awaiting physical worker weight & segregation verification.`,
      });

      if (!res.success || !res.bag) {
        setSubmitError(res.error || 'Could not queue bag for worker verification.');
        return;
      }
      setSubmittedBagRecord(res.bag);
      setWorkflowState('submitted_pending');
    } finally {
      setSubmittingBag(false);
    }
  };

  // Dynamic Payout Band Rules driven by Admin rewardConfig
  const bandsCfg = { ...DEFAULT_PAYOUT_BANDS, ...(rewardConfig.payoutBands || {}) };
  const activePurityFactor = analysisResult
    ? getPurityQualityFactor(analysisResult.purityPct, rewardConfig)
    : null;

  const bandRows = [
    {
      id: 'full' as const,
      range: `${bandsCfg.fullMinPct}% – 100%`,
      multiplier: `${bandsCfg.fullMultiplier.toFixed(1)}×`,
      statusEn: 'Full Payment',
      statusHi: 'पूरा भुगतान (स्वीकृत)',
      active: activePurityFactor?.bandId === 'full',
    },
    {
      id: 'reduced' as const,
      range: `${bandsCfg.reducedMinPct}% – ${bandsCfg.fullMinPct - 1}%`,
      multiplier: `${bandsCfg.reducedMultiplier.toFixed(1)}×`,
      statusEn: 'Reduced Payment',
      statusHi: 'कम भुगतान',
      active: activePurityFactor?.bandId === 'reduced',
    },
    {
      id: 'low' as const,
      range: `${bandsCfg.lowMinPct}% – ${bandsCfg.reducedMinPct - 1}%`,
      multiplier: `${bandsCfg.lowMultiplier.toFixed(1)}×`,
      statusEn: 'Low Payment',
      statusHi: 'न्यूनतम भुगतान',
      active: activePurityFactor?.bandId === 'low',
    },
    {
      id: 'rejected' as const,
      range: `< ${bandsCfg.lowMinPct}%`,
      multiplier: '0.0×',
      statusEn: 'Rejected / Feedback',
      statusHi: 'अस्वीकृत / सुधार संदेश',
      active: activePurityFactor?.bandId === 'rejected',
    },
  ];

  const rules = rewardConfig.classificationRules || DEFAULT_CLASSIFICATION_RULES;
  const activeBagRate = getBagColorRatePerKg(bagColor, rewardConfig);
  const liveGreenRate = getBagColorRatePerKg('green', rewardConfig);
  const liveBlueRate = getBagColorRatePerKg('blue', rewardConfig);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-xs font-bold text-[#2E7D32] dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              Real Vision Inspection Engine
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Live Admin Rates: Green ₹{liveGreenRate}/kg · Blue ₹{liveBlueRate}/kg
            </span>
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            {t.aiDemoTitle}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-400">
            Upload a real photograph or capture one directly from your camera. EcoLoop&apos;s server-side AI vision model inspects visible items, checks segregation against Green/Blue rules, computes purity independently from AI confidence, and estimates rewards awaiting physical verification.
          </p>
        </div>
      </div>

      {/* Main Responsive Workspace Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT COLUMN: Image Upload / Live Camera, Preview, Bag Config & Analyze Action */}
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 xl:col-span-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              1. Upload or Capture Waste Bag Photo
            </h2>
            {imageDataUrl && !isCameraOpen && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setUploadError(null);
                    setIsCameraOpen(true);
                  }}
                  disabled={workflowState === 'analyzing'}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-[#2E7D32] hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                >
                  <Camera className="h-3 w-3" />
                  Open Camera
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={workflowState === 'analyzing'}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <RefreshCw className="h-3 w-3" />
                  Replace
                </button>
                <button
                  type="button"
                  onClick={handleRemoveImage}
                  disabled={workflowState === 'analyzing'}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300"
                >
                  <Trash2 className="h-3 w-3" />
                  Remove
                </button>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/jpg,image/png,.jpg,.jpeg,.png"
            onChange={handleFileChange}
            className="sr-only"
          />

          {/* Validation error on upload */}
          {uploadError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div>
                <p className="font-bold">Invalid Image Upload</p>
                <p className="mt-0.5">{uploadError}</p>
              </div>
            </div>
          )}

          {/* Live Camera Studio / Upload Dropzone / Original Aspect-Ratio Preview */}
          {isCameraOpen ? (
            <LiveCameraCapture
              onUsePhoto={handleUseCapturedPhoto}
              onClose={() => setIsCameraOpen(false)}
              onFallbackToUpload={() => fileInputRef.current?.click()}
              disabled={workflowState === 'analyzing'}
            />
          ) : !imageDataUrl ? (
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className="group eco-card flex min-h-[260px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-6 text-center hover:border-[#2E7D32] hover:bg-emerald-50/40 dark:border-slate-700 dark:bg-slate-800/40 dark:hover:border-emerald-500"
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-[#2E7D32] transition-transform duration-200 group-hover:scale-110 dark:bg-emerald-950 dark:text-emerald-400">
                <Upload className="h-7 w-7" />
              </div>
              <p className="mt-4 text-sm font-bold text-slate-900 dark:text-white">
                Upload or Capture Open Waste Bag Photo
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                Supports JPG, JPEG, and PNG up to 8 MB, or use your device camera to capture a bag live. Ensure items inside are clearly visible.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="eco-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Choose Bag Image
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setUploadError(null);
                    setIsCameraOpen(true);
                  }}
                  className="eco-btn inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#256628] dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Open Camera
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex min-h-[220px] max-h-[420px] w-full items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-950/5 p-2 dark:border-slate-800 dark:bg-slate-950/60">
                <img
                  src={imageDataUrl}
                  alt={uploadedFileName || 'Waste bag photo'}
                  className="max-h-[396px] w-auto max-w-full rounded-lg object-contain shadow-xs"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5 truncate font-semibold text-slate-700 dark:text-slate-300">
                  {imageSource === 'camera' && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-[#2E7D32] dark:bg-emerald-950 dark:text-emerald-300">
                      <Camera className="h-3 w-3" />
                      Live Capture
                    </span>
                  )}
                  <span className="truncate">{uploadedFileName}</span>
                </span>
                <span className="font-mono">
                  {formatBytes(uploadedFileSize)}
                  {imageDimensions ? ` · ${imageDimensions.w}×${imageDimensions.h}px` : ''}
                </span>
              </div>
            </div>
          )}

          {/* 2. Bag Colour Selection + Live Rules Summary */}
          <div className="space-y-2.5">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              {t.bagColorSelect}
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={workflowState === 'analyzing'}
                onClick={() => setBagColor('green')}
                className={`eco-btn flex min-h-[48px] items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-bold ${
                  bagColor === 'green'
                    ? 'border-[#2E7D32] bg-[#2E7D32] text-white ring-2 ring-emerald-500/30 shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className={`h-3 w-3 rounded-xs ${bagColor === 'green' ? 'bg-white' : 'bg-[#2E7D32]'}`}
                  />
                  <span>Green Bag (Wet/Organic)</span>
                </span>
                <span className="font-mono">₹{liveGreenRate}/kg</span>
              </button>

              <button
                type="button"
                disabled={workflowState === 'analyzing'}
                onClick={() => setBagColor('blue')}
                className={`eco-btn flex min-h-[48px] items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-bold ${
                  bagColor === 'blue'
                    ? 'border-[#1565C0] bg-[#1565C0] text-white ring-2 ring-blue-500/30 shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className={`h-3 w-3 rounded-xs ${bagColor === 'blue' ? 'bg-white' : 'bg-[#1565C0]'}`}
                  />
                  <span>Blue Bag (Dry Recyclables)</span>
                </span>
                <span className="font-mono">₹{liveBlueRate}/kg</span>
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
              <strong className={bagColor === 'green' ? 'text-[#2E7D32] dark:text-emerald-300' : 'text-[#1565C0] dark:text-blue-300'}>
                {bagColor === 'green' ? 'Green Bag Rules:' : 'Blue Bag Rules:'}
              </strong>{' '}
              {(bagColor === 'green' ? rules.greenAllowed : rules.blueAllowed).join(' · ')}
            </div>
          </div>

          {/* 3. Weighing Scale / Measured Bag Weight Input */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-800/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="ai-bag-weight-input"
                className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                <Scale className="h-4 w-4 text-emerald-600" />
                <span>3. Weighing Scale Measurement (kg)</span>
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={!hasScaleWeight}
                  disabled={workflowState === 'analyzing'}
                  onChange={(e) => setHasScaleWeight(!e.target.checked)}
                />
                <span>No scale connected (visual estimate only)</span>
              </label>
            </div>

            {hasScaleWeight ? (
              <div className="flex items-center gap-3">
                <input
                  id="ai-bag-weight-input"
                  type="number"
                  min="0.1"
                  max="100"
                  step="0.05"
                  disabled={workflowState === 'analyzing'}
                  value={measuredWeightInput}
                  onChange={(e) => setMeasuredWeightInput(e.target.value)}
                  className="font-mono-num min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-bold text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <span className="shrink-0 text-xs font-bold text-slate-500">kg total</span>
              </div>
            ) : (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                A photograph alone cannot measure weight. AI will estimate compositional purity %, while INR payout calculation awaits physical weighing scale measurement.
              </p>
            )}
          </div>

          {/* Run AI Check Button */}
          <button
            type="button"
            onClick={handleRunAiCheck}
            disabled={!imageDataUrl || isCameraOpen || workflowState === 'analyzing'}
            className="group eco-btn flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#2E7D32] px-5 py-3 text-sm font-bold text-white shadow-xs hover:bg-[#256628] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {workflowState === 'analyzing' ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>
                  {imageSource === 'camera'
                    ? 'Analyzing captured bag photo with AI vision...'
                    : 'Analyzing uploaded photograph with AI vision...'}
                </span>
              </>
            ) : (
              <>
                <ScanLine className="h-5 w-5" />
                <span>
                  {workflowState === 'error' ? 'Retry AI Purity Check' : t.runCheckBtn}
                </span>
              </>
            )}
          </button>
        </section>

        {/* RIGHT COLUMN: Analysis Results, Instant Reward Breakdown, Detected Items, Payout Table */}
        <div className="space-y-6 xl:col-span-6">
          {/* STATE 1 / STATE 2 / STATE 3 / STATE 5 */}
          {!analysisResult && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              {workflowState === 'analyzing' ? (
                <div className="flex min-h-[260px] flex-col items-center justify-center text-center">
                  <Loader2 className="h-10 w-10 animate-spin text-[#2E7D32]" />
                  <h3 className="mt-4 font-display text-base font-bold text-slate-900 dark:text-white">
                    {imageSource === 'camera'
                      ? 'Inspecting Captured Waste Bag Photo'
                      : 'Inspecting Uploaded Waste Photograph'}
                  </h3>
                  <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                    Detecting individual objects, evaluating Green/Blue rule compliance, separating recognition confidence from purity, and preparing reward estimate...
                  </p>
                </div>
              ) : workflowState === 'error' && analysisError ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-100">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                    <div className="space-y-1.5">
                      <h3 className="text-sm font-bold">
                        AI Bag Analysis Failed ({analysisError.code || 'ERROR'})
                      </h3>
                      <p>{analysisError.message}</p>
                      {analysisError.code === 'AI_MODEL_NOT_CONFIGURED' && (
                        <div className="mt-2 rounded-lg bg-white/80 p-2.5 font-mono text-[11px] text-slate-800 dark:bg-slate-900/80 dark:text-slate-200">
                          Setup: Add GEMINI_API_KEY=&quot;your_api_key&quot; to .env (or Vercel Environment Variables) and restart the server. Fake/sample AI responses are intentionally disabled.
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRunAiCheck}
                    disabled={!imageDataUrl}
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 dark:bg-emerald-600"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry Analysis (Keep Photo)
                  </button>
                </div>
              ) : (
                <div className="flex min-h-[240px] flex-col items-center justify-center text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    <Cpu className="h-6 w-6" />
                  </div>
                  <h3 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">
                    {imageDataUrl
                      ? 'Photo Ready — Click "Run AI Purity Check"'
                      : 'Awaiting Real Waste Bag Photograph'}
                  </h3>
                  <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                    {imageDataUrl
                      ? `Selected: ${bagColor === 'green' ? 'Green Bag' : 'Blue Bag'}${parsedMeasuredWeight ? ` · Measured ${parsedMeasuredWeight.toFixed(2)} kg` : ' · Visual composition mode'}. Click Run AI Purity Check to inspect the image.`
                      : 'Upload an actual bag photograph or open your camera on the left. No sample detections or fabricated purity percentages are displayed prior to scanning your image.'}
                  </p>
                </div>
              )}
            </section>
          )}

          {/* STATE 4 / STATE 6: AI BAG ANALYSIS RESULTS + REWARD BREAKDOWN */}
          {analysisResult && (
            <>
              <section className="eco-slide-in eco-card space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      AI Bag Analysis Results
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {analysisResult.modelUsed}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-300">
                    <Clock className="h-3 w-3" />
                    {submittedBagRecord
                      ? `Queued: ${submittedBagRecord.id} (Pending Check)`
                      : 'Awaiting Physical Worker Verification'}
                  </span>
                </div>

                {/* Clear Separation: Overall Bag Purity vs AI Detection Confidence */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="eco-card rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                      Overall Bag Purity ({analysisResult.purityCategory})
                    </p>
                    <p className="font-mono-num mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
                      <AnimatedMetricValue value={analysisResult.purityPct} decimals={1} suffix="%" />
                    </p>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                      {analysisResult.weightMeasurementSource === 'measured_input'
                        ? 'Formula: (Accepted Weight / Total Measured Weight) × 100'
                        : 'Visual composition proportion (awaiting scale weight)'}
                    </p>
                  </div>

                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/30">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-800 dark:text-indigo-300">
                      AI Detection Confidence (Model Certainty)
                    </p>
                    <p className="font-mono-num mt-1 text-3xl font-extrabold text-indigo-900 dark:text-indigo-200">
                      {analysisResult.averageConfidencePct}%
                    </p>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                      How sure AI is in recognizing item types — kept separate from purity %.
                    </p>
                  </div>
                </div>

                {/* Structured Analysis Attributes Grid */}
                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Bag Category</div>
                    <div className="mt-0.5 font-bold text-slate-900 dark:text-white">
                      {analysisResult.bagColor === 'green' ? 'Green Bag (Wet)' : 'Blue Bag (Dry)'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Total Measured Weight</div>
                    <div className="font-mono-num mt-0.5 font-bold text-slate-900 dark:text-white">
                      {analysisResult.totalWeightKg !== null
                        ? `${analysisResult.totalWeightKg.toFixed(2)} kg`
                        : 'Awaiting Scale'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Accepted Waste Weight</div>
                    <div className="font-mono-num mt-0.5 font-bold text-[#2E7D32] dark:text-emerald-400">
                      {analysisResult.acceptedWeightKg !== null
                        ? `${analysisResult.acceptedWeightKg.toFixed(2)} kg (${analysisResult.estimatedCleanSharePct}%)`
                        : `${analysisResult.estimatedCleanSharePct}% visual`}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Contaminated Weight</div>
                    <div className="font-mono-num mt-0.5 font-bold text-rose-700 dark:text-rose-400">
                      {analysisResult.contaminatedWeightKg !== null
                        ? `${analysisResult.contaminatedWeightKg.toFixed(2)} kg (${analysisResult.estimatedContaminatedSharePct}%)`
                        : `${analysisResult.estimatedContaminatedSharePct}% visual`}
                    </div>
                  </div>
                  <div className="col-span-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Dominant Material &amp; Purity Class</div>
                    <div className="mt-0.5 font-bold capitalize text-slate-900 dark:text-white">
                      {analysisResult.primaryWasteCategory} · {analysisResult.purityCategory} Purity
                    </div>
                  </div>
                </div>

                {/* REWARD BREAKDOWN (Distinct Card) */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Reward Breakdown (Estimated)
                    </span>
                    <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800 dark:bg-blue-950/60 dark:text-blue-200">
                      Not Credited Until Worker Verification
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
                    <div>
                      <div className="text-[11px] text-slate-500">Bag Weight</div>
                      <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {analysisResult.totalWeightKg !== null
                          ? `${analysisResult.totalWeightKg.toFixed(2)} kg`
                          : 'Pending Scale'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Category Rate</div>
                      <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                        ₹{analysisResult.ratePerKgInr}/kg
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Purity Band</div>
                      <div className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {analysisResult.payoutBandLabel}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Estimated Reward</div>
                      <div className="font-mono-num flex items-center text-lg font-extrabold text-[#2E7D32] dark:text-emerald-400">
                        <IndianRupee className="h-4 w-4" />
                        <span>
                          {analysisResult.estimatedRewardInr !== null
                            ? analysisResult.estimatedRewardInr.toFixed(2)
                            : '0.00*'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="font-mono-num mt-3 border-t border-slate-200 pt-2.5 text-xs font-bold text-slate-800 dark:border-slate-700 dark:text-slate-200">
                    {analysisResult.totalWeightKg !== null
                      ? `Calculation: ${analysisResult.totalWeightKg.toFixed(2)} kg × ₹${analysisResult.ratePerKgInr}/kg × ${analysisResult.payoutMultiplier.toFixed(1)}× = ₹${analysisResult.estimatedRewardInr?.toFixed(2)}`
                      : `Formula: Measured Weight (kg) × ₹${activeBagRate}/kg × ${analysisResult.payoutMultiplier.toFixed(1)}× (enter scale weight for exact ₹)`}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {analysisResult.advisoryNote}
                  </p>
                </div>

                {/* Queue Submission Integration Bar */}
                {currentUser && !submittedBagRecord && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                      <div className="flex-1 space-y-1.5">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Save &amp; Submit to Worker Verification Queue
                        </div>
                        {currentUser.role !== 'resident' && residents.length > 0 && (
                          <select
                            value={selectedResidentId}
                            onChange={(e) => setSelectedResidentId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                          >
                            {residents.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name} ({r.id} · {r.ward})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleSubmitToQueue}
                        disabled={submittingBag}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                      >
                        <PackageCheck className="h-4 w-4" />
                        <span>
                          {submittingBag
                            ? 'Submitting Bag...'
                            : 'Submit Bag (Pending Verification)'}
                        </span>
                      </button>
                    </div>
                    {submitError && (
                      <p className="mt-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                        ⚠️ {submitError}
                      </p>
                    )}
                  </div>
                )}

                {submittedBagRecord && (
                  <div className="flex items-start gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#2E7D32]" />
                    <div>
                      <p className="font-bold">
                        Bag Saved as {submittedBagRecord.id} — Awaiting Worker Verification
                      </p>
                      <p className="mt-0.5">
                        Status is <strong>pending</strong>; wallet balance was not credited from this AI estimate. Once a worker weighs and verifies {submittedBagRecord.id}, your wallet, Recycling Performance stats, and Leaderboard update automatically.
                      </p>
                    </div>
                  </div>
                )}
              </section>

              {/* DETECTED ITEMS SECTION (Separate from Reward Math) */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {t.detectedItemsTitle} ({analysisResult.detectedItems.length})
                  </h3>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Recognition Confidence ≠ Bag Weight %
                  </span>
                </div>

                <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
                  {analysisResult.detectedItems.map((item, idx) => (
                    <InfoPopover
                      key={`${item.nameEn}-${idx}`}
                      align="right"
                      ariaLabel={`Details for ${item.nameEn}`}
                      content={
                        <div className="space-y-1.5">
                          <div className="font-bold text-slate-900 dark:text-white">{language === 'hi' ? item.nameHi : item.nameEn}</div>
                          <div className="flex justify-between"><span className="text-slate-500">Classification:</span><span className={item.isCorrectForBag ? 'font-bold text-emerald-600' : 'font-bold text-rose-600'}>{item.isCorrectForBag ? 'Accepted' : 'Contaminant'}</span></div>
                          <div className="flex justify-between"><span className="text-slate-500">Detection Confidence:</span><span className="font-mono font-bold text-indigo-600">{item.confidencePct}%</span></div>
                          {item.estimatedSharePct !== undefined && (
                            <div className="flex justify-between"><span className="text-slate-500">Visual Bag Share:</span><span className="font-mono font-bold">{item.estimatedSharePct}%</span></div>
                          )}
                          {item.segmentRegion && (
                            <div className="flex justify-between"><span className="text-slate-500">Location in Photo:</span><span className="font-semibold capitalize">{item.segmentRegion}</span></div>
                          )}
                        </div>
                      }
                    >
                      <div className="eco-row-hover flex cursor-pointer flex-col gap-2 rounded-lg px-2 py-3 hover:bg-slate-50 sm:flex-row sm:items-start sm:justify-between dark:hover:bg-slate-800/50">
                      <div className="flex items-start gap-2.5">
                        {item.isCorrectForBag ? (
                          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#2E7D32] dark:text-emerald-400" />
                        ) : (
                          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-bold text-slate-900 dark:text-white">
                              {language === 'hi' ? item.nameHi : item.nameEn}
                            </p>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                item.isCorrectForBag
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                              }`}
                            >
                              {item.isCorrectForBag ? 'Accepted' : 'Contaminant'}
                            </span>
                            {item.materialCategory && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {item.materialCategory}
                              </span>
                            )}
                          </div>
                          <p
                            className={`mt-0.5 text-xs ${
                              item.isCorrectForBag
                                ? 'text-slate-500 dark:text-slate-400'
                                : 'font-medium text-rose-700 dark:text-rose-400'
                            }`}
                          >
                            {language === 'hi' ? item.noteHi : item.noteEn}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end sm:gap-0.5">
                        <span className="font-mono-num text-xs font-bold text-indigo-700 dark:text-indigo-300">
                          Confidence: {item.confidencePct}%
                        </span>
                        {item.estimatedSharePct !== undefined && (
                          <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                            Visual Share: {item.estimatedSharePct}%
                          </span>
                        )}
                      </div>
                    </div>
                    </InfoPopover>
                  ))}
                </div>
              </section>
            </>
          )}

          {/* PAYOUT FORMULA & PURITY BANDS TABLE (Aligned, Responsive, Dynamic Highlight) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t.payoutRulesTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Active Admin Rates: Green Bag = ₹{liveGreenRate}/kg · Blue Bag = ₹{liveBlueRate}/kg · Formula: Total Weight × Rate × Multiplier
            </p>

            <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
              {/* Header Row */}
              <div className="grid grid-cols-12 gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <div className="col-span-5 sm:col-span-4">Purity Range</div>
                <div className="col-span-3 text-center">Multiplier</div>
                <div className="col-span-4 text-right sm:col-span-5">Payment Status</div>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {bandRows.map((row) => (
                  <div
                    key={row.id}
                    className={`grid grid-cols-12 items-center gap-2 px-4 py-3 text-xs sm:text-sm transition-colors ${
                      row.active
                        ? 'bg-emerald-50/90 font-bold text-slate-900 ring-1 ring-inset ring-emerald-300 dark:bg-emerald-950/50 dark:text-white dark:ring-emerald-700'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <div className="col-span-5 flex items-center gap-2.5 sm:col-span-4">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                          row.active
                            ? 'bg-[#2E7D32] dark:bg-emerald-400'
                            : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="font-mono-num whitespace-nowrap">{row.range}</span>
                    </div>

                    <div className="col-span-3 text-center">
                      <span
                        className={`font-mono-num inline-block rounded-md px-2 py-0.5 text-xs ${
                          row.active
                            ? 'bg-[#2E7D32] font-bold text-white dark:bg-emerald-500 dark:text-slate-950'
                            : 'bg-slate-100 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {row.multiplier}
                      </span>
                    </div>

                    <div className="col-span-4 text-right text-xs sm:col-span-5 sm:text-sm">
                      {language === 'hi' ? row.statusHi : row.statusEn}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
