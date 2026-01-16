import { scanNetwork, type Device, type DeviceCallback } from "./network";
import { saveSnapshot, addHistoryRecord, addDeviceToSnapshot, loadSnapshot, type Snapshot } from "./database";
import { sendDiscordMessage } from "./discord";
import { logInfo, logError, logWarning } from "./logger";

const SCAN_INTERVAL = 60000; // 60 seconds

let isScanning = false;
let scannerInterval: Timer | null = null;
let currentScanStartTime: string | null = null;

export async function performScan(): Promise<void> {
  if (isScanning) {
    logInfo("Scan already in progress, skipping...");
    return;
  }
  
  isScanning = true;
  currentScanStartTime = new Date().toISOString();
  
  // Load existing snapshot to preserve devices from previous scans
  const existingSnapshot = loadSnapshot();
  
  try {
    logInfo("Starting network scan...");
    
    // Track devices found in this scan (by IP)
    const devicesFoundInThisScan = new Set<string>();
    
    // Define callback to handle each device as it's discovered
    const onDeviceFound: DeviceCallback = async (device) => {
      // Mark this device as found in current scan
      devicesFoundInThisScan.add(device.ip);
      
      // Handle new device notifications
      if (device.vulns?.includes("NEW_DEVICE")) {
        const portsStr = device.ports.length > 0 
          ? device.ports.join(", ") 
          : "None";
        
        const message = `🛡 **SOC ALERT: NEW DEVICE**\n` +
          `IP: \`${device.ip}\`\n` +
          `MAC: \`${device.mac}\`\n` +
          `Vendor: ${device.vendor}\n` +
          `Hostname: ${device.hostname}\n` +
          `Ports: ${portsStr}`;
        
        await sendDiscordMessage(message);
        logInfo(`New device detected: ${device.mac} (${device.vendor})`);
        
        // Remove the NEW_DEVICE flag after notification
        device.vulns = device.vulns.filter(v => v !== "NEW_DEVICE");
      }
      
      // Immediately add/update device in snapshot (incremental update)
      addDeviceToSnapshot(device);
    };
    
    // Scan network with callback
    const devices = await scanNetwork(onDeviceFound);
    
    // Final snapshot update - preserve all devices, update timestamp and counts
    const finalSnapshot = loadSnapshot();
    finalSnapshot.timestamp = new Date().toISOString().replace("T", " ").substring(0, 19);
    finalSnapshot.counts.seen = finalSnapshot.devices.length;
    finalSnapshot.counts.new = finalSnapshot.devices.filter(d => d.vulns && d.vulns.length > 0).length;
    saveSnapshot(finalSnapshot);
    
    // Add history record with count of currently active devices
    addHistoryRecord(devices.length, new Date().toISOString());
    
    logInfo(`Scan completed. Found ${devices.length} devices in this scan. Total devices: ${finalSnapshot.devices.length}`);
    
  } catch (error) {
    logError(`Scanner error: ${error}`);
  } finally {
    isScanning = false;
    currentScanStartTime = null;
  }
}

export function startScanner(): void {
  if (scannerInterval) {
    logInfo("Scanner already running");
    return;
  }
  
  logInfo("Background Scanner Started with Port Scanning...");
  
  // Perform initial scan
  performScan();
  
  // Schedule periodic scans
  scannerInterval = setInterval(() => {
    performScan();
  }, SCAN_INTERVAL);
}

export function stopScanner(): void {
  if (scannerInterval) {
    clearInterval(scannerInterval);
    scannerInterval = null;
    console.log("Scanner stopped");
  }
}
