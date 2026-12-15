import { currentUser } from "@/server/auth.ts";
import { onChange } from "@/server/db.ts";

export const dynamic = "force-dynamic";
/** Tells signed-in browsers which table changed. They refetch through the normal, permission-checked API. */
export async function GET(req: Request) {
  if (!(await currentUser(req))) return new Response("Please sign in.", { status: 401 });
  if (process.env.VERCEL) return new Response(null, { status: 204 }); // Ends the stream for good, so pages refresh on their timer.
  const enc = new TextEncoder();
  let stop = () => {};
  const stream = new ReadableStream({
    start(c) {
      const send = (s: string) => { try { c.enqueue(enc.encode(s)); } catch { stop(); } };
      const off = onChange((table) => send(`data: ${table}\n\n`));
      const beat = setInterval(() => send(": keep-alive\n\n"), 25_000);
      stop = () => { off(); clearInterval(beat); };
      req.signal.addEventListener("abort", () => { stop(); try { c.close(); } catch {} });
      send("retry: 3000\n\n");
    },
    cancel: () => stop(),
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } });
}
