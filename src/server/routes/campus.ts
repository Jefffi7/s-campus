import { z } from "zod";
import { AppError, audit } from "../db.ts";
import { insights } from "../insights.ts";
import * as res from "../resources.ts";
import { id, route, text, whole } from "../router.ts";

const staff = { roles: ["teacher" as const, "admin" as const] };
const admin = { roles: ["admin" as const] };

route("GET", "/twin", {}, ({ db }) => db(res.loadTwin));
route("GET", "/resources", {}, ({ db }) => db((q) => q("select id, name, category, model from resources order by category, name")));
route("GET", "/insights", staff, ({ user, db }) => db((q) => insights(q, user.role)));
route("GET", "/exchange", admin, ({ db }) => db(res.recommendations));

// Requests
const ask = z.object({ classroom_id: id, resource_id: id, quantity: whole(1, 500) });
route("POST", "/requests/preview", { ...staff, body: ask }, ({ body, db }) => db((q) => res.planFor(q, body.classroom_id, body.resource_id, body.quantity)));
route("GET", "/requests", staff, ({ db }) => db((q) => q(`select x.*, p.name as requested_by_name, d.name as decided_by_name, c.name as room, b.name as building, r.name as resource
  from resource_requests x join people p on p.id = x.requested_by left join people d on d.id = x.decided_by join classrooms c on c.id = x.classroom_id join buildings b on b.id = c.building_id join resources r on r.id = x.resource_id
  order by (x.status = 'pending') desc, x.created_at desc limit 200`)));
route("POST", "/requests", { ...staff, limit: [30, 3600], body: ask.extend({ priority: z.enum(["low", "normal", "high"]), reason: text(5, 400) }) }, ({ user, body, db }) =>
  db(async (q) => {
    const [r] = await q("insert into resource_requests (requested_by, classroom_id, resource_id, quantity, priority, reason) values ($1,$2,$3,$4,$5,$6) returning id, code", [user.id, body.classroom_id, body.resource_id, body.quantity, body.priority, body.reason]);
    await audit(q, user.id, "request.created", "resource_request", r.id, { code: r.code, quantity: body.quantity });
    return r;
  }));
route("POST", "/requests/:id/decide", { ...admin, body: z.object({ approve: z.boolean(), note: text(0, 300).default("") }) }, async ({ user, params, body, db }) => {
  if (!body.approve && body.note.length < 3) throw new AppError(400, "Give the teacher a short reason.");
  return db((q) => res.decideRequest(q, user, params.id, body.approve, body.note));
});

// Transfers
route("GET", "/transfers", staff, ({ db }) => db((q) => q(`select t.*, s.name as source, d.name as destination, r.name as resource, p.name as requested_by_name, a.name as approved_by_name, x.code as request_code
  from resource_transfers t join classrooms s on s.id = t.source_classroom join classrooms d on d.id = t.destination_classroom join resources r on r.id = t.resource_id
  left join people p on p.id = t.requested_by left join people a on a.id = t.approved_by left join resource_requests x on x.id = t.request_id order by (t.status = 'pending') desc, t.created_at desc, t.code desc limit 300`)));
route("POST", "/transfers", { ...admin, body: z.object({ source_id: id, destination_id: id, resource_id: id, quantity: whole(1, 500), reserve: z.boolean().default(false) }) },
  ({ user, body, db }) => db((q) => res.createTransfer(q, user, body, { reserve: body.reserve })));
route("POST", "/transfers/:id/decide", { ...admin, body: z.object({ approve: z.boolean() }) }, ({ user, params, body, db }) => db((q) => res.decideTransfer(q, user, params.id, body.approve)));

// Maintenance
const MAX_IMAGE = 3 * 1024 * 1024;
function sniff(b: Uint8Array) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const ascii = (i: number) => String.fromCharCode(...b.slice(i, i + 4));
  return ascii(0) === "RIFF" && ascii(8) === "WEBP" ? "image/webp" : null;
}
route("POST", "/images", { limit: [20, 3600] }, async ({ user, req, db }) => {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_IMAGE) throw new AppError(413, "The photo must be smaller than 3 MB.");
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_IMAGE) throw new AppError(413, "The photo must be smaller than 3 MB.");
  // Trust the file's own signature, not the name or type the browser sent.
  const mime = sniff(bytes);
  if (!mime) throw new AppError(415, "Use a JPEG, PNG or WebP photo.");
  return db(async (q) => (await q("insert into maintenance_images (mime, bytes, uploaded_by) values ($1,$2,$3) returning id", [mime, Buffer.from(bytes), user.id]))[0]);
});
route("GET", "/images/:id", {}, async ({ params, db }) => {
  const [img] = await db((q) => q("select mime, bytes from maintenance_images where id = $1", [params.id]));
  if (!img) throw new AppError(404, "Photo not found.");
  return new Response(new Uint8Array(img.bytes), { headers: { "Content-Type": img.mime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" } });
});

route("GET", "/maintenance", {}, ({ db }) => db((q) => q(`select m.*, c.name as room, b.name as building, c.floor, r.name as resource, p.name as reported_by_name
  from maintenance_reports m join classrooms c on c.id = m.classroom_id join buildings b on b.id = c.building_id join resources r on r.id = m.resource_id join people p on p.id = m.reported_by
  order by (m.status = 'resolved'), m.created_at desc limit 300`)));
route("POST", "/maintenance", { limit: [15, 3600], body: z.object({ classroom_id: id, resource_id: id, quantity: whole(1, 200), description: text(10, 800), image_id: id.nullish() }) }, ({ user, body, db }) =>
  db(async (q) => {
    const [line] = await q("select quantity from classroom_inventory where classroom_id = $1 and resource_id = $2", [body.classroom_id, body.resource_id]);
    if (!line) throw new AppError(400, "That item is not listed in this room.");
    if (body.quantity > line.quantity) throw new AppError(400, `This room only has ${line.quantity} of those.`);
    if (body.image_id && !(await q("select 1 from maintenance_images where id = $1 and uploaded_by = uid()", [body.image_id])).length) throw new AppError(400, "Upload the photo again.");
    const [r] = await q("insert into maintenance_reports (classroom_id, resource_id, quantity, reported_by, description, image_id) values ($1,$2,$3,$4,$5,$6) returning id, code", [body.classroom_id, body.resource_id, body.quantity, user.id, body.description, body.image_id ?? null]);
    await audit(q, user.id, "maintenance.reported", "maintenance_report", r.id, { code: r.code });
    return r;
  }));
route("PATCH", "/maintenance/:id", { ...admin, body: z.object({
  confirm: z.boolean().optional(), status: z.enum(["under_review", "assigned", "in_progress", "resolved"]).optional(),
  assigned_to: text(0, 80).optional(), outcome: z.enum(["repaired", "retired", "dismissed"]).optional(), note: text(0, 400).optional(),
}) }, ({ user, params, body, db }) => db((q) => res.updateReport(q, user, params.id, body)));
route("GET", "/requests/:id/plan", admin, ({ params, db }) => db(async (q) => {
  const [r] = await q("select classroom_id, resource_id, quantity from resource_requests where id = $1", [params.id]);
  if (!r) throw new AppError(404, "Request not found.");
  return res.planFor(q, r.classroom_id, r.resource_id, r.quantity);
}));
