"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, Upload, X } from "lucide-react";
import { parsePaymentQrPayload, type ParsedPaymentQr } from "@/lib/qr";

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onScan: (payload: ParsedPaymentQr) => void;
}

type CameraStatus = "starting" | "active" | "error";

export function QrScannerModal({ open, onClose, onScan }: QrScannerModalProps) {
  if (!open) return null;
  return <QrScannerDialog onClose={onClose} onScan={onScan} />;
}

function QrScannerDialog({
  onClose,
  onScan,
}: {
  onClose: () => void;
  onScan: (payload: ParsedPaymentQr) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScanAtRef = useRef<number>(0);

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("starting");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleDecodedText = useCallback(
    (rawText: string) => {
      const parsed = parsePaymentQrPayload(rawText);
      if (parsed) {
        stopCamera();
        onScan(parsed);
        onClose();
        return true;
      }
      setScanError("That QR code is not a valid Zebracat address or payment link.");
      return false;
    },
    [onClose, onScan, stopCamera]
  );

  // Close on Escape key
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Start camera and scanning loop on mount
  useEffect(() => {
    let cancelled = false;
    const scanCanvas = document.createElement("canvas");
    const scanCtx = scanCanvas.getContext("2d", { willReadFrequently: true });

    async function startCamera() {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function"
      ) {
        if (!cancelled) {
          setCameraStatus("error");
          setCameraError(
            "Camera access is not available in this browser. Upload a QR code image instead."
          );
        }
        return;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        } catch (err) {
          if (!cancelled) {
            setCameraStatus("error");
            const denied =
              err instanceof DOMException &&
              (err.name === "NotAllowedError" || err.name === "PermissionDeniedError");
            setCameraError(
              denied
                ? "Camera permission was denied. Allow camera access or upload a QR image."
                : "Could not access camera. You can upload a QR code image instead."
            );
          }
          return;
        }
      }

      if (cancelled) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;

      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        // Autoplay may resolve once metadata loads.
      }

      if (cancelled) return;
      setCameraStatus("active");

      const scanFrame = (timestamp: number) => {
        if (cancelled) return;

        if (
          scanCtx &&
          timestamp - lastScanAtRef.current >= 150 &&
          video.readyState === video.HAVE_ENOUGH_DATA &&
          video.videoWidth > 0 &&
          video.videoHeight > 0
        ) {
          lastScanAtRef.current = timestamp;
          scanCanvas.width = video.videoWidth;
          scanCanvas.height = video.videoHeight;
          scanCtx.drawImage(video, 0, 0, scanCanvas.width, scanCanvas.height);
          const imageData = scanCtx.getImageData(
            0,
            0,
            scanCanvas.width,
            scanCanvas.height
          );
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: "attemptBoth",
          });
          if (code?.data) {
            const matched = handleDecodedText(code.data);
            if (matched) return;
          }
        }

        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    }

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [handleDecodedText, stopCamera]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setScanError(null);

    try {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Could not load image."));
        img.src = objectUrl;
      });
      URL.revokeObjectURL(objectUrl);

      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
      const width = Math.max(1, Math.round(img.naturalWidth * scale));
      const height = Math.max(1, Math.round(img.naturalHeight * scale));

      const uploadCanvas = document.createElement("canvas");
      uploadCanvas.width = width;
      uploadCanvas.height = height;
      const ctx = uploadCanvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        setScanError("Could not read image data.");
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: "attemptBoth",
      });

      if (!code?.data) {
        setScanError("No QR code found in that image. Try a clearer image.");
        return;
      }

      handleDecodedText(code.data);
    } catch {
      setScanError("Could not read the selected image.");
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[420px] rounded-[12px] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-5 shadow-xl">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="qr-scanner-title"
              className="text-[16px] font-medium text-[var(--fg)]"
            >
              Scan QR Code
            </h2>
            <p className="mt-0.5 text-[12px] text-[var(--fg-muted)]">
              Scan a Zebracat address or payment link QR code to fill details.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border)] text-[var(--fg-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="relative mt-4 aspect-square w-full overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--bg-subtle)]">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`h-full w-full object-cover ${
              cameraStatus === "active" ? "opacity-100" : "opacity-0"
            }`}
          />

          {cameraStatus === "active" ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative h-[66%] w-[66%]">
                <span className="absolute top-0 left-0 h-6 w-6 rounded-tl-[6px] border-t-2 border-l-2 border-white shadow-sm" />
                <span className="absolute top-0 right-0 h-6 w-6 rounded-tr-[6px] border-t-2 border-r-2 border-white shadow-sm" />
                <span className="absolute bottom-0 left-0 h-6 w-6 rounded-bl-[6px] border-b-2 border-l-2 border-white shadow-sm" />
                <span className="absolute right-0 bottom-0 h-6 w-6 rounded-br-[6px] border-r-2 border-b-2 border-white shadow-sm" />
              </div>
            </div>
          ) : null}

          {cameraStatus === "starting" ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
              <Camera className="h-6 w-6 text-[var(--fg-muted)]" aria-hidden="true" />
              <p className="text-[13px] text-[var(--fg-muted)]">Starting camera…</p>
            </div>
          ) : null}

          {cameraStatus === "error" ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
              <Camera className="h-6 w-6 text-[var(--fg-muted)]" aria-hidden="true" />
              <p className="text-[13px] leading-[1.5] text-[var(--fg-muted)]">
                {cameraError}
              </p>
            </div>
          ) : null}
        </div>

        {scanError ? (
          <p
            role="alert"
            className="mt-3 rounded-[8px] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-2 text-[12px] text-[var(--fg)]"
          >
            {scanError}
          </p>
        ) : null}

        <div className="mt-4 flex items-center justify-between gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileUpload(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-9 flex-1 cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 text-[13px] font-medium text-[var(--fg)] transition-colors hover:bg-[var(--bg)]"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Upload QR Image</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border)] px-3.5 text-[13px] font-medium text-[var(--fg-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
