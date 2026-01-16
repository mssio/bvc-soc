import { spawn } from "bun";
import { addKnownDevice, getKnownDevices, type Device } from "./database";
import { logInfo, logError } from "./logger";

const NETWORK_CIDR = process.env.NETWORK_CIDR || "192.168.1.0/24";

async function execCommand(command: string, args: string[]): Promise<string> {
  try {
    const proc = spawn([command, ...args], {
      stdout: "pipe",
      stderr: "pipe",
    });
    
    const text = await new Response(proc.stdout).text();
    await proc.exited;
    
    if (proc.exitCode !== 0) {
      const error = await new Response(proc.stderr).text();
      throw new Error(`Command failed: ${error}`);
    }
    
    return text;
  } catch (error) {
    throw error;
  }
}

export async function getArpTable(): Promise<Record<string, string>> {
  const arpMap: Record<string, string> = {};
  
  try {
    // Run arp -a command
    const output = await execCommand("arp", ["-a"]);
    
    // Parse arp -a output
    // Format: hostname (IP) at MAC [ether] on interface
    const ipPattern = /\((\d+\.\d+\.\d+\.\d+)\)/g;
    const macPattern = /([0-9a-fA-F]{1,2}[:-]){5}[0-9a-fA-F]{1,2}/gi;
    
    const lines = output.split("\n");
    for (const line of lines) {
      const ipMatch = line.match(ipPattern);
      const macMatch = line.match(macPattern);
      
      if (ipMatch && macMatch) {
        const ip = ipMatch[0].replace(/[()]/g, "");
        const mac = macMatch[0];
        arpMap[ip] = mac;
      }
    }
    
    logInfo(`ARP table loaded: ${Object.keys(arpMap).length} entries`);
  } catch (error) {
    logError(`Error reading ARP table: ${error}`);
  }
  
  return arpMap;
}

export async function getVendorFromMac(mac: string): Promise<string> {
  if (!mac || mac === "Unknown") {
    return "Unknown";
  }
  
  try {
    // Use mac-vendor-lookup via API or local lookup
    // For now, we'll use a simple OUI lookup
    // You can enhance this with a proper MAC vendor database
    const oui = mac.replace(/[:-]/g, "").substring(0, 6).toUpperCase();
    
    // Try to fetch from online API (optional)
    try {
      const response = await fetch(`https://api.macvendors.com/${mac}`);
      if (response.ok) {
        const vendor = await response.text();
        if (vendor && !vendor.includes("Not Found")) {
          return vendor.trim();
        }
      }
    } catch (e) {
      // Fallback to Unknown if API fails
    }
    
    return "Unknown";
  } catch (error) {
    return "Unknown";
  }
}

export type DeviceCallback = (device: Device) => Promise<void> | void;

export async function scanNetwork(onDeviceFound?: DeviceCallback): Promise<Device[]> {
  logInfo(`Starting host discovery on ${NETWORK_CIDR}...`);
  
  const devices: Device[] = [];
  const knownMacs = getKnownDevices();
  const arpTable = await getArpTable();
  
  try {
    // Run nmap host discovery
    const nmapOutput = await execCommand("nmap", ["-sn", NETWORK_CIDR]);
    
    // Parse nmap output to find hosts
    const hostPattern = /Nmap scan report for (.+?)\nHost is up/g;
    const hosts: string[] = [];
    
    let match;
    while ((match = hostPattern.exec(nmapOutput)) !== null) {
      const hostInfo = match[1];
      // Extract IP address
      const ipMatch = hostInfo.match(/(\d+\.\d+\.\d+\.\d+)/);
      if (ipMatch) {
        hosts.push(ipMatch[1]);
      }
    }
    
    logInfo(`Host discovery complete. Found ${hosts.length} active hosts.`);
    
    // Port scan each discovered host sequentially so devices appear one by one
    for (const host of hosts) {
      logInfo(`Port scanning ${host}...`);
      
      const mac = arpTable[host] || "Unknown";
      const vendor = mac !== "Unknown" ? await getVendorFromMac(mac) : "Unknown";
      
      const device: Device = {
        ip: host,
        mac,
        vendor,
        hostname: "Unknown",
        ports: [],
        vulns: []
      };
      
      try {
        // Fast scan top 100 ports using -F flag
        const portScanOutput = await execCommand("nmap", ["-F", host]);
        
        // Parse hostname
        const hostnameMatch = portScanOutput.match(/Nmap scan report for (.+?)\n/);
        if (hostnameMatch) {
          const hostnameInfo = hostnameMatch[1];
          if (!hostnameInfo.match(/^\d+\.\d+\.\d+\.\d+$/)) {
            device.hostname = hostnameInfo.split(" ")[0];
          }
        }
        
        // Parse open ports
        const portPattern = /(\d+)\/tcp\s+open/g;
        let portMatch;
        while ((portMatch = portPattern.exec(portScanOutput)) !== null) {
          device.ports.push(parseInt(portMatch[1]));
        }
        
        logInfo(`  ${host}: MAC=${mac}, Vendor=${vendor}, Ports=${device.ports.length}`);
        
        // Check for new MAC connection
        if (mac && mac !== "Unknown" && !knownMacs.includes(mac)) {
          addKnownDevice(mac);
          knownMacs.push(mac);
          logInfo(`New device detected: ${mac} (${vendor})`);
          
          // Trigger Discord notification (will be handled by scanner service)
          device.vulns = ["NEW_DEVICE"];
        }
        
      } catch (error) {
        logError(`Error scanning ports for ${host}: ${error}`);
      }
      
      // Call callback immediately when device is found (before moving to next device)
      if (onDeviceFound) {
        await onDeviceFound(device);
      }
      
      devices.push(device);
    }
    
    logInfo(`Scan complete. Found ${devices.length} devices with ${devices.reduce((sum, d) => sum + d.ports.length, 0)} total open ports.`);
    
  } catch (error) {
    logError(`Nmap Error: ${error}`);
    logError("Make sure nmap is installed: sudo apt-get install nmap (Linux) or brew install nmap (macOS)");
  }
  
  return devices;
}
