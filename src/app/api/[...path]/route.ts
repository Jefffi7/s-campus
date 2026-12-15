import { handle } from "@/server/router.ts";
import "@/server/routes/account.ts";
import "@/server/routes/attendance.ts";
import "@/server/routes/campus.ts";
import "@/server/routes/admin.ts";

export const dynamic = "force-dynamic";
const run = async (req: Request, { params }: { params: Promise<{ path: string[] }> }) => handle(req, (await params).path);
export { run as GET, run as POST, run as PATCH, run as DELETE };
