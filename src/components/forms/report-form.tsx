"use client";
import { Camera, X } from "lucide-react";
import { useState } from "react";
import { api, type Room } from "@/lib/client";
import { Button, NumberInput, Select, Textarea, useAction } from "../ui";

/** Shrinks the photo in the browser. Redrawing it also removes hidden details such as GPS position. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file).catch(() => { throw new Error("That file is not a photo this browser can read. Use JPEG, PNG or WebP."); });
  const k = Math.min(1, 1400 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The photo could not be processed."))), "image/jpeg", 0.82));
}
export function ReportForm({ rooms, room: fixedRoom, line: fixedLine, onDone }: { rooms: Room[]; room?: string; line?: string; onDone: () => void }) {
  const [roomId, setRoom] = useState(fixedRoom ?? "");
  const [lineId, setLine] = useState(fixedLine ?? "");
  const [qty, setQty] = useState(1);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const { run, busy, error } = useAction();
  const room = rooms.find((r) => r.id === roomId), line = room?.inventory.find((l) => l.id === lineId);
  const pick = (f?: File) => f && run(async () => { const blob = await shrink(f); setPhoto({ blob, url: URL.createObjectURL(blob) }); });
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      const ok = await run(async () => {
        if (!room || !line) throw new Error("Choose the room and the item.");
        const image = photo ? await api("/images", { raw: photo.blob }) : null;
        await api("/maintenance", { body: { classroom_id: room.id, resource_id: line.resource_id, quantity: qty, description: text, image_id: image?.id } });
      }, "Report sent. Administrators can see it now.");
      if (ok) onDone();
    }}>
      {!fixedRoom && <Select label="Room" required placeholder="Choose a room" value={roomId} onChange={(e) => { setRoom(e.target.value); setLine(""); }} options={rooms.map((r) => [r.id, `${r.name}, ${r.building}`])} />}
      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <Select label="Item" required disabled={!room} placeholder="Choose an item" value={lineId} onChange={(e) => setLine(e.target.value)} options={(room?.inventory ?? []).filter((l) => l.quantity > 0).map((l) => [l.id, l.name])} />
        <NumberInput label="How many" min={1} max={line?.quantity ?? 1} required value={qty} onValue={setQty} />
      </div>
      <Textarea label="What is wrong?" required minLength={10} maxLength={800} value={text} onChange={(e) => setText(e.target.value)} placeholder="Where it is, what happened, and whether it is safe to use" />
      {photo ? (
        <div className="relative overflow-hidden rounded-ctl border border-line">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt="Your photo of the problem" className="max-h-52 w-full object-contain" />
          <button type="button" aria-label="Remove photo" onClick={() => setPhoto(null)} className="absolute top-2 right-2 rounded-full bg-base/85 p-1.5"><X className="size-4" /></button>
        </div>
      ) : (
        <label className="flex h-20 cursor-pointer items-center justify-center gap-2 rounded-ctl border border-dashed border-line text-sm text-soft focus-within:border-blue hover:border-blue">
          <Camera className="size-4" />Add a photo (optional)<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
      )}
      {error && <p role="alert" className="rounded-ctl bg-short/10 px-3 py-2 text-sm text-bad">{error}</p>}
      <Button type="submit" variant="primary" busy={busy} className="w-full">Send report</Button>
    </form>
  );
}
