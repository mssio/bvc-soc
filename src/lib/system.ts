import { readFile } from "fs/promises";
import { existsSync } from "fs";
import { spawn } from "bun";

export interface SystemInfo {
  cpu: number;
  ram_perc: number;
  temp: number;
}

let lastCpuUsage = process.cpuUsage();
let lastCpuTime = Date.now();

async function execCommand(command: string, args: string[]): Promise<string> {
  try {
    const proc = spawn([command, ...args], {
      stdout: "pipe",
      stderr: "pipe",
    });
    
    const text = await new Response(proc.stdout).text();
    await proc.exited;
    
    if (proc.exitCode !== 0) {
      return "";
    }
    
    return text;
  } catch (error) {
    return "";
  }
}

export async function getSystemInfo(): Promise<SystemInfo> {
  let temp = 0;
  
  // Try to read temperature from thermal zone (Linux/Raspberry Pi)
  try {
    const tempPath = "/sys/class/thermal/thermal_zone0/temp";
    if (existsSync(tempPath)) {
      const tempData = await readFile(tempPath, "utf-8");
      temp = Math.round(parseInt(tempData) / 1000 * 10) / 10;
    }
  } catch (e) {
    // Temperature reading not available (e.g., on macOS)
  }
  
  // Calculate CPU usage
  const currentCpuUsage = process.cpuUsage(lastCpuUsage);
  const currentTime = Date.now();
  const timeDelta = (currentTime - lastCpuTime) * 1000; // Convert to microseconds
  
  const totalCpuTime = currentCpuUsage.user + currentCpuUsage.system;
  const cpuPercent = timeDelta > 0 ? Math.round((totalCpuTime / timeDelta) * 100) : 0;
  
  lastCpuUsage = process.cpuUsage();
  lastCpuTime = currentTime;
  
  // Memory usage (process memory)
  const memUsage = process.memoryUsage();
  const totalMem = memUsage.heapTotal + memUsage.external;
  const usedMem = memUsage.heapUsed;
  const ramPercent = totalMem > 0 ? Math.round((usedMem / totalMem) * 100) : 0;
  
  // Try to get system-wide RAM usage (platform-specific)
  let systemRamPercent = ramPercent;
  try {
    if (process.platform === "linux") {
      const memInfo = await execCommand("free", []);
      const memMatch = memInfo.match(/Mem:\s+\d+\s+\d+\s+\d+/);
      if (memMatch) {
        const parts = memMatch[0].split(/\s+/);
        const total = parseInt(parts[1]);
        const used = parseInt(parts[2]);
        if (total > 0) {
          systemRamPercent = Math.round((used / total) * 100);
        }
      }
    } else if (process.platform === "darwin") {
      const vmStat = await execCommand("vm_stat", []);
      // macOS memory calculation is more complex, using process memory as fallback
    }
  } catch (e) {
    // Fallback to process memory
  }
  
  return {
    cpu: Math.min(cpuPercent, 100),
    ram_perc: systemRamPercent,
    temp
  };
}
