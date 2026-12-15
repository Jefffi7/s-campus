"use client";
import { MotionConfig } from "framer-motion";
import { Toaster } from "./ui";
export function Providers({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}<Toaster /></MotionConfig>;
}
