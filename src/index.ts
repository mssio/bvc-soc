import { serve } from "bun";
import index from "./index.html";
import { initDatabase, loadSnapshot, getHistoryRecords } from "./lib/database";
import { getSystemInfo } from "./lib/system";
import { startScanner } from "./lib/scanner";
import { initLogger } from "./lib/logger";
import { readFile } from "fs/promises";
import { existsSync } from "fs";

const APP_PORT = parseInt(process.env.PORT || "8080");
const LOG_FILE = "network_monitor.log";

// Initialize logger
await initLogger();

// Initialize database
initDatabase();

// Start background scanner
startScanner();

const server = serve({
  port: APP_PORT,
  hostname: "0.0.0.0",
  routes: {
    // Serve index.html for all unmatched routes.
    "/*": index,

    "/api/snapshot": {
      async GET(req) {
        const snapshot = loadSnapshot();
        return Response.json(snapshot);
      },
    },

    "/api/history": {
      async GET(req) {
        const records = getHistoryRecords(50);
        return Response.json({ records });
      },
    },

    "/api/log_tail": {
      async GET(req) {
        let lines: string[] = [];
        try {
          if (existsSync(LOG_FILE)) {
            const content = await readFile(LOG_FILE, "utf-8");
            lines = content.split("\n").slice(-20);
          }
        } catch (e) {
          // Ignore errors
        }
        return Response.json({ lines });
      },
    },

    "/api/sys_info": {
      async GET(req) {
        const sysInfo = await getSystemInfo();
        return Response.json(sysInfo);
      },
    },
  },

  development: process.env.NODE_ENV !== "production" && {
    // Enable browser hot reloading in development
    hmr: true,

    // Echo console logs from the browser to the server
    console: true,
  },
});

console.log(`🚀 SOC Dashboard running at http://0.0.0.0:${APP_PORT}`);
