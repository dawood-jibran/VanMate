import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDatabase } from "./db.js";
import { createApp } from "./app.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3001);
const DB_PATH =
  process.env.VANMATE_DB || path.join(__dirname, "..", "data", "vanmate.db");
const CLIENT_DIST = path.join(__dirname, "..", "..", "client", "dist");

const db = createDatabase(DB_PATH);
const app = createApp(db, { clientDist: CLIENT_DIST });

app.listen(PORT, () => {
  console.log(`VanMate v2 API listening on http://localhost:${PORT}`);
});
