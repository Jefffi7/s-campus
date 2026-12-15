"use client";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
type P = { lat: number; lng: number; radius: number; onMove: (lat: number, lng: number) => void };
export default function GeofenceMap({ lat, lng, radius, onMove }: P) {
  const box = useRef<HTMLDivElement>(null), map = useRef<L.Map | null>(null), ring = useRef<L.Circle | null>(null), pin = useRef<L.CircleMarker | null>(null);
  const move = useRef(onMove);
  useEffect(() => { move.current = onMove; });
  useEffect(() => {
    const m = L.map(box.current!, { scrollWheelZoom: false }).setView([lat, lng], 15);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(m);
    ring.current = L.circle([lat, lng], { radius, color: "#1f57a8", weight: 2, fillOpacity: 0.15 }).addTo(m);
    pin.current = L.circleMarker([lat, lng], { radius: 7, color: "#fff", weight: 2, fillColor: "#1f57a8", fillOpacity: 1 }).addTo(m);
    m.on("click", (e) => move.current(+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)));
    map.current = m;
    return () => { m.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    if (!map.current || !Number.isFinite(lat) || !Number.isFinite(lng) || !(radius > 0) || Math.abs(lat) > 85) return;
    ring.current!.setLatLng([lat, lng]).setRadius(radius); pin.current!.setLatLng([lat, lng]);
    map.current.fitBounds(ring.current!.getBounds().pad(0.4));
  }, [lat, lng, radius]);
  return <div ref={box} className="isolate h-80 w-full" />;
}
