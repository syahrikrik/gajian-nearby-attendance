import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

const MAX_SIDE = 720;

function drawToJpeg(source: CanvasImageSource, width: number, height: number, mirror: boolean) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  if (mirror) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.72);
}

interface Props {
  photo: string | null;
  onChange: (photo: string | null) => void;
}

export function SelfieCamera({ photo, onChange }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"starting" | "live" | "blocked">("starting");

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  useEffect(() => {
    if (photo) return;
    let cancelled = false;
    setState("starting");
    const media = navigator.mediaDevices as MediaDevices | undefined;
    if (!media?.getUserMedia) {
      setState("blocked");
      return;
    }
    media
      .getUserMedia({ video: { facingMode: "user" }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          void video.play().catch(() => undefined);
        }
        setState("live");
      })
      .catch(() => {
        if (!cancelled) setState("blocked");
      });
    return () => {
      cancelled = true;
      stop();
    };
  }, [photo, stop]);

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const data = drawToJpeg(video, video.videoWidth, video.videoHeight, true);
    if (data) {
      stop();
      onChange(data);
    }
  };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const data = drawToJpeg(img, img.naturalWidth, img.naturalHeight, false);
      URL.revokeObjectURL(url);
      if (data) onChange(data);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  return (
    <div className="space-y-3">
      <div className="relative mx-auto aspect-[3/4] w-full max-w-xs overflow-hidden rounded-3xl bg-primary-deep">
        {photo ? (
          <img src={photo} alt="Swafoto Anda" className="h-full w-full object-cover" />
        ) : state === "blocked" ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-primary-foreground">
            <Camera className="size-8" aria-hidden />
            <p className="text-sm font-medium">Kamera tidak bisa dibuka</p>
            <p className="text-xs opacity-80">
              Izinkan akses kamera di pengaturan browser, atau ambil foto lewat tombol di bawah.
            </p>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="h-full w-full -scale-x-100 object-cover"
            />
            <div
              className="pointer-events-none absolute inset-x-8 top-10 bottom-16 rounded-[50%] border-2 border-dashed border-accent/80"
              aria-hidden
            />
            {state === "starting" && (
              <p className="absolute inset-x-0 bottom-4 text-center text-xs text-primary-foreground">
                Membuka kamera…
              </p>
            )}
          </>
        )}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="user"
        className="hidden"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {photo ? (
        <Button
          type="button"
          variant="outline"
          className="h-12 w-full rounded-2xl text-base"
          onClick={() => onChange(null)}
        >
          <RefreshCw aria-hidden /> Ambil ulang
        </Button>
      ) : state === "blocked" ? (
        <Button
          type="button"
          variant="secondary"
          className="h-12 w-full rounded-2xl text-base"
          onClick={() => fileRef.current?.click()}
        >
          <Camera aria-hidden /> Ambil foto
        </Button>
      ) : (
        <Button
          type="button"
          variant="secondary"
          className="h-12 w-full rounded-2xl text-base"
          disabled={state !== "live"}
          onClick={capture}
        >
          <Camera aria-hidden /> Ambil swafoto
        </Button>
      )}
    </div>
  );
}
