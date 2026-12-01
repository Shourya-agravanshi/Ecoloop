import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Loader2,
  RotateCcw,
  SwitchCamera,
  Upload,
  VideoOff,
  X,
} from 'lucide-react';

export interface CapturedCameraPhoto {
  dataUrl: string;
  mimeType: 'image/jpeg';
  fileName: string;
  byteSize: number;
  width: number;
  height: number;
}

type CameraStatus = 'initializing' | 'active' | 'captured' | 'error';

interface CameraErrorInfo {
  code:
    | 'UNSUPPORTED_CONTEXT'
    | 'UNSUPPORTED_BROWSER'
    | 'PERMISSION_DENIED'
    | 'NO_CAMERA'
    | 'CAMERA_IN_USE'
    | 'CAPTURE_FAILED'
    | 'INIT_FAILED';
  title: string;
  message: string;
}

interface LiveCameraCaptureProps {
  onUsePhoto: (photo: CapturedCameraPhoto) => void;
  onClose: () => void;
  onFallbackToUpload?: () => void;
  disabled?: boolean;
}

const MAX_CAPTURE_DIMENSION = 1600;
const MAX_ALLOWED_BYTES = 8 * 1024 * 1024;

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const base64 = dataUrl.slice(commaIdx + 1).replace(/\s+/g, '');
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function mapMediaError(err: unknown): CameraErrorInfo {
  const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: string }).name) : '';
  const rawMessage =
    err && typeof err === 'object' && 'message' in err ? String((err as { message: string }).message) : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return {
      code: 'PERMISSION_DENIED',
      title: 'Camera Permission Denied',
      message:
        'Camera access was blocked. Click the camera or lock icon in your browser address bar, allow Camera access for this site, and click Retry Camera — or upload a bag photo from your device instead.',
    };
  }

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      code: 'NO_CAMERA',
      title: 'No Camera Detected',
      message:
        'No active webcam or device camera was found. Connect a camera or use Choose Bag Image to upload an existing photograph.',
    };
  }

  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return {
      code: 'CAMERA_IN_USE',
      title: 'Camera Unavailable / In Use',
      message:
        'Your camera appears busy in another browser tab or application. Close the other camera stream and click Retry Camera.',
    };
  }

  return {
    code: 'INIT_FAILED',
    title: 'Could Not Start Camera',
    message:
      rawMessage ||
      'Unable to initialize live camera video stream. Please verify device permissions or upload a photo instead.',
  };
}

/**
 * Extracts a frame from an active HTMLVideoElement onto a canvas, optimizes
 * resolution & JPEG compression cleanly, and validates size/dimensions.
 */
export function extractOptimizedFrameFromVideo(
  video: HTMLVideoElement
): { ok: true; photo: CapturedCameraPhoto } | { ok: false; message: string } {
  const vw = video.videoWidth;
  const vh = video.videoHeight;

  if (!vw || !vh || vw <= 0 || vh <= 0) {
    return {
      ok: false,
      message: 'Live video frame is not ready yet. Please wait a moment for the preview to appear.',
    };
  }

  const scale = Math.min(1, MAX_CAPTURE_DIMENSION / Math.max(vw, vh));
  const targetWidth = Math.max(1, Math.round(vw * scale));
  const targetHeight = Math.max(1, Math.round(vh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      ok: false,
      message: 'Could not create an image canvas to capture the frame.',
    };
  }

  ctx.drawImage(video, 0, 0, targetWidth, targetHeight);

  let dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  let byteSize = estimateDataUrlBytes(dataUrl);

  if (byteSize > 3.5 * 1024 * 1024) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    byteSize = estimateDataUrlBytes(dataUrl);
  }

  if (!dataUrl.startsWith('data:image/jpeg;base64,') || byteSize < 128 || byteSize > MAX_ALLOWED_BYTES) {
    return {
      ok: false,
      message: 'Captured frame failed validation. Please try capturing the photo again.',
    };
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return {
    ok: true,
    photo: {
      dataUrl,
      mimeType: 'image/jpeg',
      fileName: `bag-camera-${stamp}.jpg`,
      byteSize,
      width: targetWidth,
      height: targetHeight,
    },
  };
}

export const LiveCameraCapture: React.FC<LiveCameraCaptureProps> = ({
  onUsePhoto,
  onClose,
  onFallbackToUpload,
  disabled = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sessionTokenRef = useRef<number>(0);

  const [status, setStatus] = useState<CameraStatus>('initializing');
  const [errorInfo, setErrorInfo] = useState<CameraErrorInfo | null>(null);
  const [videoReady, setVideoReady] = useState<boolean>(false);
  const [isCapturing, setIsCapturing] = useState<boolean>(false);
  const [flashActive, setFlashActive] = useState<boolean>(false);
  const [capturedPhoto, setCapturedPhoto] = useState<CapturedCameraPhoto | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string>('');
  const [activeCameraLabel, setActiveCameraLabel] = useState<string>('');

  const stopAllTracks = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        track.onended = null;
        try {
          track.stop();
        } catch {
          // Ignore stop errors on already-ended tracks
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setVideoReady(false);
  }, []);

  const refreshVideoDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter((d) => d.kind === 'videoinput');
      setVideoDevices(cams);
    } catch {
      // Ignore enumeration restrictions
    }
  }, []);

  const startCamera = useCallback(
    async (opts?: { targetFacingMode?: 'environment' | 'user'; targetDeviceId?: string }) => {
      const myToken = ++sessionTokenRef.current;
      stopAllTracks();
      setCapturedPhoto(null);
      setErrorInfo(null);
      setStatus('initializing');
      setVideoReady(false);

      if (typeof window !== 'undefined') {
        const host = window.location.hostname;
        const isLocalhost = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
        if (!window.isSecureContext && !isLocalhost) {
          setErrorInfo({
            code: 'UNSUPPORTED_CONTEXT',
            title: 'HTTPS Required for Camera Access',
            message:
              'Browsers restrict live camera access to HTTPS sites or localhost. Open EcoLoop via HTTPS or localhost to use the camera.',
          });
          setStatus('error');
          return;
        }
      }

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setErrorInfo({
          code: 'UNSUPPORTED_BROWSER',
          title: 'Camera API Unsupported',
          message:
            'Your current browser does not expose camera capture support (navigator.mediaDevices.getUserMedia). Please upload a JPG or PNG photo instead.',
        });
        setStatus('error');
        return;
      }

      const preferredFacing = opts?.targetFacingMode ?? facingMode;
      const preferredDeviceId = opts?.targetDeviceId;

      const primaryVideoConstraint: MediaTrackConstraints = preferredDeviceId
        ? {
            deviceId: { exact: preferredDeviceId },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          }
        : {
            facingMode: { ideal: preferredFacing },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          };

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: primaryVideoConstraint,
          audio: false,
        });
      } catch (err) {
        const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: string }).name) : '';
        if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          } catch (fallbackErr) {
            if (myToken !== sessionTokenRef.current) return;
            setErrorInfo(mapMediaError(fallbackErr));
            setStatus('error');
            return;
          }
        } else {
          if (myToken !== sessionTokenRef.current) return;
          setErrorInfo(mapMediaError(err));
          setStatus('error');
          return;
        }
      }

      // Guard against component close/unmount while permission dialog was open
      if (myToken !== sessionTokenRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      const primaryTrack = stream.getVideoTracks()[0];
      if (primaryTrack) {
        const settings = primaryTrack.getSettings?.();
        setActiveDeviceId(settings?.deviceId || preferredDeviceId || '');
        setActiveCameraLabel(primaryTrack.label || 'Live Camera');
        primaryTrack.onended = () => {
          if (myToken === sessionTokenRef.current) {
            setErrorInfo({
              code: 'CAMERA_IN_USE',
              title: 'Camera Stream Ended',
              message: 'The camera feed stopped unexpectedly. Click Retry Camera to reconnect.',
            });
            setStatus('error');
            stopAllTracks();
          }
        };
      }

      await refreshVideoDevices();
      if (myToken !== sessionTokenRef.current) {
        stopAllTracks();
        return;
      }

      const videoEl = videoRef.current;
      if (videoEl) {
        videoEl.srcObject = stream;
        try {
          await videoEl.play();
        } catch {
          // Some browsers resolve play automatically via autoPlay + loadedmetadata
        }
        if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
          setVideoReady(true);
        }
      }

      setStatus('active');
    },
    [facingMode, refreshVideoDevices, stopAllTracks]
  );

  useEffect(() => {
    void startCamera({ targetFacingMode: 'environment' });
    return () => {
      sessionTokenRef.current += 1;
      stopAllTracks();
    };
    // Only run initial mount & clean unmount cleanup
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleClose = () => {
    sessionTokenRef.current += 1;
    stopAllTracks();
    onClose();
  };

  const handleCapturePhoto = () => {
    if (disabled || isCapturing || status !== 'active' || !videoRef.current || !videoReady) return;
    setIsCapturing(true);
    try {
      const result = extractOptimizedFrameFromVideo(videoRef.current);
      if (result.ok === false) {
        setErrorInfo({
          code: 'CAPTURE_FAILED',
          title: 'Frame Capture Failed',
          message: result.message,
        });
        return;
      }

      setFlashActive(true);
      setTimeout(() => setFlashActive(false), 200);

      // Privacy lifecycle: immediately turn off live camera LED/tracks when entering review screen
      sessionTokenRef.current += 1;
      stopAllTracks();
      setCapturedPhoto(result.photo);
      setStatus('captured');
    } finally {
      setIsCapturing(false);
    }
  };

  const handleRetake = () => {
    if (disabled) return;
    void startCamera({
      targetFacingMode: facingMode,
      targetDeviceId: activeDeviceId || undefined,
    });
  };

  const handleSwitchCamera = () => {
    if (disabled || status !== 'active') return;
    if (videoDevices.length > 1) {
      const idx = videoDevices.findIndex((d) => d.deviceId === activeDeviceId);
      const nextDevice = videoDevices[(idx + 1) % videoDevices.length];
      if (nextDevice?.deviceId) {
        void startCamera({ targetDeviceId: nextDevice.deviceId });
        return;
      }
    }
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    void startCamera({ targetFacingMode: nextFacing });
  };

  const handleConfirmUsePhoto = () => {
    if (disabled || !capturedPhoto) return;
    sessionTokenRef.current += 1;
    stopAllTracks();
    onUsePhoto(capturedPhoto);
  };

  const canSwitchCamera = videoDevices.length > 1;

  return (
    <div className="eco-slide-in space-y-3 rounded-2xl border border-emerald-200 bg-slate-950 p-3.5 text-white shadow-sm dark:border-emerald-800/70">
      {/* Camera Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 text-xs font-bold">
          {status === 'initializing' && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-2.5 py-1 text-amber-200">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Starting Camera...
            </span>
          )}
          {status === 'active' && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-1 text-emerald-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              Camera Active
            </span>
          )}
          {status === 'captured' && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/20 px-2.5 py-1 text-sky-300">
              <Check className="h-3.5 w-3.5" />
              Photo Captured — Review Before AI Scan
            </span>
          )}
          {status === 'error' && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 px-2.5 py-1 text-rose-300">
              <VideoOff className="h-3.5 w-3.5" />
              Camera Unavailable
            </span>
          )}

          {status === 'active' && activeCameraLabel && (
            <span className="hidden max-w-[200px] truncate text-[11px] font-medium text-slate-400 sm:inline">
              {activeCameraLabel}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleClose}
          disabled={disabled}
          aria-label="Close Camera"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" />
          Close Camera
        </button>
      </div>

      {/* Camera / Review Viewport */}
      <div className="relative flex aspect-[4/3] max-h-[380px] w-full items-center justify-center overflow-hidden rounded-xl border border-slate-800 bg-black">
        {/* Live Video Stream */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          onLoadedMetadata={() => setVideoReady(true)}
          onCanPlay={() => setVideoReady(true)}
          className={`h-full w-full object-contain transition-opacity duration-200 ${
            status === 'active' ? 'opacity-100' : 'pointer-events-none absolute inset-0 opacity-0'
          }`}
        />

        {/* Subtle Framing Guide Overlay when Live */}
        {status === 'active' && videoReady && (
          <div className="pointer-events-none absolute inset-4 rounded-xl border border-dashed border-emerald-400/35">
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/65 px-3 py-0.5 text-[11px] font-medium text-slate-200 backdrop-blur-xs">
              Open waste bag clearly inside frame
            </div>
          </div>
        )}

        {/* Shutter Flash Feedback */}
        <div
          className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-200 ${
            flashActive ? 'opacity-75' : 'opacity-0'
          }`}
        />

        {/* Initializing Spinner Overlay */}
        {status === 'initializing' && (
          <div className="flex flex-col items-center justify-center p-6 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
            <p className="mt-3 text-sm font-bold text-white">Requesting Camera Access</p>
            <p className="mt-1 max-w-xs text-xs text-slate-400">
              Approve the browser camera permission prompt to view the live feed.
            </p>
          </div>
        )}

        {/* Frozen Captured Image Review */}
        {status === 'captured' && capturedPhoto && (
          <img
            src={capturedPhoto.dataUrl}
            alt="Captured waste bag preview"
            className="h-full w-full object-contain"
          />
        )}

        {/* Error Display */}
        {status === 'error' && errorInfo && (
          <div className="flex max-w-md flex-col items-center justify-center p-5 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-bold text-white">{errorInfo.title}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{errorInfo.message}</p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void startCamera({ targetFacingMode: facingMode })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-500"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry Camera
              </button>
              {onFallbackToUpload && (
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    onFallbackToUpload();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload File Instead
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Inline Capture Error Notice while Active */}
      {status === 'active' && errorInfo && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorInfo.message}</span>
        </div>
      )}

      {/* Bottom Camera Controls */}
      {status === 'active' && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-2">
            {canSwitchCamera && (
              <button
                type="button"
                onClick={handleSwitchCamera}
                disabled={disabled}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-100 hover:bg-slate-700 disabled:opacity-50"
              >
                <SwitchCamera className="h-4 w-4" />
                Switch Camera
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleCapturePhoto}
            disabled={disabled || !videoReady || isCapturing}
            className="eco-btn inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
          >
            <Camera className="h-4 w-4" />
            {videoReady ? 'Capture Photo' : 'Preparing Video...'}
          </button>
        </div>
      )}

      {/* Review Mode Controls: Retake or Use This Photo */}
      {status === 'captured' && capturedPhoto && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <span className="font-mono text-[11px] text-slate-400">
            {capturedPhoto.width}×{capturedPhoto.height}px · {(capturedPhoto.byteSize / 1024).toFixed(1)} KB JPEG
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRetake}
              disabled={disabled}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-100 hover:bg-slate-700 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retake Photo
            </button>
            <button
              type="button"
              onClick={handleConfirmUsePhoto}
              disabled={disabled}
              className="eco-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#256628] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              Use This Photo
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
