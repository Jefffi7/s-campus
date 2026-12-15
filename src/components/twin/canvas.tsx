"use client";
import { Html } from "@react-three/drei";
import { Canvas, useThree, type CanvasProps } from "@react-three/fiber";
import { Component, useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { Empty, Skeleton } from "../ui";
import { Box } from "lucide-react";

class Guard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
export function useReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => setR(matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  return r;
}
/** Html mounted before the canvas connects its events is re-attached and can lose its content, so wait for that. */
export function Label(props: ComponentProps<typeof Html>) {
  return useThree((s) => !!s.events.connected) ? <Html {...props} /> : null;
}
/** A 3D canvas that says so plainly when the device cannot draw 3D. */
export function Scene({ label, children, quiet, ...props }: CanvasProps & { label: string; children: ReactNode; quiet?: boolean }) {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => { const c = document.createElement("canvas"); setOk(!!(c.getContext("webgl2") ?? c.getContext("webgl"))); }, []);
  const fallback = quiet ? null : <div className="grid h-full place-items-center"><Empty icon={Box} title="3D view is not available on this device">Use the floor plan and lists on this page instead. They show the same live data.</Empty></div>;
  if (ok === null) return <Skeleton className="h-full rounded-none" />;
  if (!ok) return fallback;
  return <Guard fallback={fallback}><div role="img" aria-label={label} className="h-full w-full"><Canvas dpr={[1, 1.75]} {...props}>{children}</Canvas></div></Guard>;
}
