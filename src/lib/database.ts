import { Database } from "bun:sqlite";

const DB_FILE = "database.sqlite";

let db: Database | null = null;

export function initDatabase(): Database {
  if (db) return db;
  
  db = new Database(DB_FILE);
  
  // Create snapshots table
  db.exec(`
    CREATE TABLE IF NOT EXISTS snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp TEXT NOT NULL,
      snapshot_data TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);
  
  // Create history table
  db.exec(`
    CREATE TABLE IF NOT EXISTS history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      seen INTEGER NOT NULL,
      ts TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);
  
  // Create known_devices table
  db.exec(`
    CREATE TABLE IF NOT EXISTS known_devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mac TEXT UNIQUE NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);
  
  console.log(`Database initialized: ${DB_FILE}`);
  return db;
}

export function getDatabase(): Database {
  if (!db) return initDatabase();
  return db;
}

export interface Snapshot {
  timestamp: string;
  counts: {
    seen: number;
    new?: number;
    alert?: number;
  };
  devices: Device[];
}

export interface Device {
  ip: string;
  mac: string;
  vendor: string;
  hostname: string;
  ports: number[];
  vulns?: string[];
}

export function saveSnapshot(snapshot: Snapshot): void {
  const database = getDatabase();
  
  // Delete old snapshot
  database.exec("DELETE FROM snapshots");
  
  // Insert new snapshot
  const stmt = database.prepare(
    "INSERT INTO snapshots (timestamp, snapshot_data) VALUES (?, ?)"
  );
  stmt.run(snapshot.timestamp || new Date().toISOString(), JSON.stringify(snapshot));
}

export function addDeviceToSnapshot(device: Device): void {
  const database = getDatabase();
  
  // Load current snapshot
  const currentSnapshot = loadSnapshot();
  
  // Check if device already exists (by IP)
  const existingIndex = currentSnapshot.devices.findIndex(d => d.ip === device.ip);
  
  if (existingIndex >= 0) {
    // Update existing device
    currentSnapshot.devices[existingIndex] = device;
  } else {
    // Add new device
    currentSnapshot.devices.push(device);
  }
  
  // Update timestamp and counts
  currentSnapshot.timestamp = new Date().toISOString().replace("T", " ").substring(0, 19);
  currentSnapshot.counts.seen = currentSnapshot.devices.length;
  currentSnapshot.counts.new = currentSnapshot.devices.filter(d => d.vulns && d.vulns.length > 0).length;
  
  // Save updated snapshot
  saveSnapshot(currentSnapshot);
}

export function loadSnapshot(): Snapshot {
  const database = getDatabase();
  const stmt = database.prepare(
    "SELECT snapshot_data FROM snapshots ORDER BY id DESC LIMIT 1"
  );
  const row = stmt.get() as { snapshot_data: string } | undefined;
  
  if (row) {
    try {
      return JSON.parse(row.snapshot_data);
    } catch (e) {
      console.error("Error parsing snapshot:", e);
    }
  }
  
  return {
    timestamp: "Never",
    counts: { seen: 0 },
    devices: []
  };
}

export function addHistoryRecord(seen: number, ts: string): void {
  const database = getDatabase();
  const stmt = database.prepare("INSERT INTO history (seen, ts) VALUES (?, ?)");
  stmt.run(seen, ts);
}

export interface HistoryRecord {
  seen: number;
  ts: string;
}

export function getHistoryRecords(limit: number = 50): HistoryRecord[] {
  const database = getDatabase();
  const stmt = database.prepare(
    "SELECT seen, ts FROM history ORDER BY id DESC LIMIT ?"
  );
  const rows = stmt.all(limit) as { seen: number; ts: string }[];
  
  // Reverse to get chronological order
  return rows.reverse();
}

export function getKnownDevices(): string[] {
  const database = getDatabase();
  const stmt = database.prepare("SELECT mac FROM known_devices");
  const rows = stmt.all() as { mac: string }[];
  return rows.map(row => row.mac);
}

export function addKnownDevice(mac: string): void {
  const database = getDatabase();
  const stmt = database.prepare("INSERT OR IGNORE INTO known_devices (mac) VALUES (?)");
  stmt.run(mac);
}
