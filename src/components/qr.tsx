"use client";
import jsQR from "jsqr";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";

export function Qr({ path, size = 260 }: { path: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (ref.current) QRCode.toCanvas(ref.current, location.origin + path, { width: size, margin: 2, color: { dark: "#22324a", light: "#ffffff" } }).catch(() => {}); }, [path, size]);
  return <canvas ref={ref} role="img" aria-label="QR code" className="mx-auto rounded-ctl" />;
}
/** Opens a camera and returns the stream, with plain-language failures. */
export async function openCamera(facingMode: "user" | "environment") {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser cannot use the camera here. Cameras need HTTPS or localhost.");
  try { return await navigator.mediaDevices.getUserMedia({ video: { facingMode }, audio: false }); }
  catch (e) {
    const name = (e as DOMException).name;
    throw new Error(name === "NotAllowedError" ? "Camera access was blocked. Allow it in your browser's site settings." : name === "NotFoundError" ? "No camera was found on this device." : "The camera could not be started. Another app may be using it.");
  }
}
export function QrScanner({ onText }: { onText: (t: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let stream: MediaStream | undefined, timer: ReturnType<typeof setInterval> | undefined, off = false;
    openCamera("environment").then((s) => {
      if (off) return s.getTracks().forEach((t) => t.stop());
      stream = s;
      const v = video.current!, c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!;
      v.srcObject = s; void v.play().catch(() => {});
      timer = setInterval(() => {
        if (!v.videoWidth) return;
        c.width = 480; c.height = (480 * v.videoHeight) / v.videoWidth;
        g.drawImage(v, 0, 0, c.width, c.height);
        const hit = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
        if (hit?.data) { clearInterval(timer); onText(hit.data); }
      }, 250);
    }).catch((e) => setError(e.message));
    return () => { off = true; clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return error ? <p role="alert" className="rounded-ctl bg-short/10 p-3 text-sm text-bad">{error}</p> : <video ref={video} muted playsInline className="aspect-[4/3] w-full rounded-ctl bg-base object-cover" />;
}
