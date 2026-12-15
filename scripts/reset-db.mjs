// Deletes the embedded database. It is created again, with fresh demo data, on the next start.
import { rmSync, existsSync } from "node:fs";
const dir = new URL("../.data/pg", import.meta.url);
if (!existsSync(dir)) console.log("No embedded database found.");
else {
  try { rmSync(dir, { recursive: true }); console.log("Embedded database removed. Start the app to rebuild it."); }
  catch (e) { console.error("Could not remove the database. Stop the running app first.\n" + e.message); process.exit(1); }
}
