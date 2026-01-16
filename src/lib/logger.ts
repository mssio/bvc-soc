import { appendFile, writeFile } from "fs/promises";
import { existsSync } from "fs";

const LOG_FILE = "network_monitor.log";

export function log(level: string, message: string): void {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] ${level}: ${message}\n`;
  
  // Write to console
  console.log(logMessage.trim());
  
  // Append to log file
  appendFile(LOG_FILE, logMessage).catch((err) => {
    console.error("Failed to write to log file:", err);
  });
}

export function logInfo(message: string): void {
  log("INFO", message);
}

export function logError(message: string): void {
  log("ERROR", message);
}

export function logWarning(message: string): void {
  log("WARNING", message);
}

// Initialize log file
export async function initLogger(): Promise<void> {
  if (!existsSync(LOG_FILE)) {
    await writeFile(LOG_FILE, "");
  }
}
