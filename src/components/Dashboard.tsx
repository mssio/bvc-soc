import { useEffect, useState, useRef } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";
import { Line, Doughnut } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
);

interface Device {
  ip: string;
  mac: string;
  vendor: string;
  hostname: string;
  ports: number[];
  vulns?: string[];
}

interface Snapshot {
  timestamp: string;
  counts: {
    seen: number;
    new?: number;
    alert?: number;
  };
  devices: Device[];
}

interface HistoryRecord {
  seen: number;
  ts: string;
}

interface SystemInfo {
  cpu: number;
  ram_perc: number;
  temp: number;
}

export function Dashboard() {
  const [snapshot, setSnapshot] = useState<Snapshot>({
    timestamp: "Never",
    counts: { seen: 0 },
    devices: [],
  });
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [sysInfo, setSysInfo] = useState<SystemInfo>({
    cpu: 0,
    ram_perc: 0,
    temp: 0,
  });
  const [logs, setLogs] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const trendChartRef = useRef<any>(null);
  const vendorChartRef = useRef<any>(null);

  const refreshData = async () => {
    try {
      const [snapRes, histRes, logRes, sysRes] = await Promise.all([
        fetch("/api/snapshot"),
        fetch("/api/history"),
        fetch("/api/log_tail"),
        fetch("/api/sys_info"),
      ]);

      const snap = await snapRes.json();
      const hist = await histRes.json();
      const logsData = await logRes.json();
      const sys = await sysRes.json();

      setSnapshot(snap);
      setHistory(hist.records || []);
      setLogs(logsData.lines || []);
      setSysInfo(sys);
    } catch (e) {
      console.error("Sync Error:", e);
    }
  };

  useEffect(() => {
    // Initial load
    refreshData();
    
    // Set up auto-refresh every 5 seconds
    const interval = setInterval(() => {
      refreshData();
    }, 5000);
    
    return () => clearInterval(interval);
  }, []);

  // Force re-render when snapshot changes
  useEffect(() => {
    // This ensures the UI updates when new devices are added
  }, [snapshot.devices.length, snapshot.timestamp]);

  const filteredDevices = snapshot.devices.filter((d) => {
    const query = searchQuery.toLowerCase();
    return (
      d.ip.includes(query) ||
      (d.hostname || "").toLowerCase().includes(query) ||
      (d.vendor || "").toLowerCase().includes(query) ||
      d.mac.toLowerCase().includes(query)
    );
  });

  const hasVulns = (device: Device) =>
    device.vulns && device.vulns.length > 0;

  const riskLevel = snapshot.devices.some(hasVulns) ? "CRITICAL" : "LOW";

  const trendData = {
    labels: history.length > 0 
      ? history.map((h) => {
          try {
            const date = new Date(h.ts);
            return date.toLocaleTimeString();
          } catch {
            return h.ts.split("T")[1]?.split(".")[0] || h.ts;
          }
        })
      : [],
    datasets: [
      {
        label: "Active Hosts",
        data: history.map((h) => h.seen),
        borderColor: "#00f2ff",
        backgroundColor: "rgba(0, 242, 255, 0.1)",
        fill: true,
        tension: 0.4,
      },
    ],
  };

  const vendorCounts = snapshot.devices.reduce((acc, d) => {
    const v = d.vendor || "Unknown";
    acc[v] = (acc[v] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const vendorData = {
    labels: Object.keys(vendorCounts),
    datasets: [
      {
        data: Object.values(vendorCounts),
        backgroundColor: ["#00f2ff", "#00e676", "#ffab00", "#ff4d4d"],
      },
    ],
  };

  return (
    <div className="dashboard">
      <header>
        <div>
          <h2 style={{ margin: 0 }}>
            PI-SOC <span style={{ fontWeight: 300, color: "var(--accent)" }}>v6.07</span>
          </h2>
          <small id="last-update" style={{ color: "#8892b0" }}>
            Last Scan: {snapshot.timestamp}
          </small>
        </div>
        <div className="scan-status">
          <div className="pulse"></div> ACTIVE MONITORING
        </div>
      </header>

      <div className="container">
        <div className="grid">
          <div className="card">
            <div className="stat-label">Total Devices</div>
            <div className="stat-val">{snapshot.counts.seen}</div>
          </div>
          <div className="card">
            <div className="stat-label">New Threats</div>
            <div className="stat-val" style={{ color: "var(--warn)" }}>
              {snapshot.counts.new || 0}
            </div>
          </div>
          <div className="card">
            <div className="stat-label">Risk Level</div>
            <div
              className="stat-val"
              style={{
                color: riskLevel === "CRITICAL" ? "var(--danger)" : "var(--success)",
              }}
            >
              {riskLevel}
            </div>
          </div>
          <div className="card">
            <div className="stat-label">System Temp</div>
            <div className="stat-val" style={{ color: "var(--success)" }}>
              {sysInfo.temp}°C
            </div>
          </div>
        </div>

        <div className="grid" style={{ gridTemplateColumns: "2fr 1fr" }}>
          <div className="card">
            <h4 style={{ marginTop: 0 }}>Device Trend (Last 50 Scans)</h4>
            {history.length > 0 ? (
              <Line 
                data={trendData} 
                options={{ 
                  responsive: true,
                  maintainAspectRatio: true,
                  plugins: { 
                    legend: { display: false } 
                  },
                  scales: {
                    y: {
                      beginAtZero: true,
                      ticks: {
                        color: "#8892b0",
                      },
                      grid: {
                        color: "rgba(136, 146, 176, 0.1)",
                      },
                    },
                    x: {
                      ticks: {
                        color: "#8892b0",
                        maxRotation: 45,
                        minRotation: 45,
                      },
                      grid: {
                        color: "rgba(136, 146, 176, 0.1)",
                      },
                    },
                  },
                }} 
              />
            ) : (
              <p style={{ color: "#8892b0", textAlign: "center", padding: "20px" }}>No data yet</p>
            )}
          </div>
          <div className="card">
            <h4 style={{ marginTop: 0 }}>Vendor Distribution</h4>
            {Object.keys(vendorCounts).length > 0 ? (
              <Doughnut
                data={vendorData}
                options={{
                  plugins: {
                    legend: { position: "bottom" as const, labels: { color: "#8892b0" } },
                  },
                }}
              />
            ) : (
              <p>No data yet</p>
            )}
          </div>
        </div>

        <div className="table-container">
          <div style={{ padding: "15px", display: "flex", gap: "15px", background: "#1e2530" }}>
            <input
              type="text"
              id="search"
              placeholder="Filter by IP, MAC, Vendor, Hostname..."
              style={{ flex: 2 }}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <table>
            <thead>
              <tr>
                <th>IP Address</th>
                <th>MAC Address</th>
                <th>Vendor</th>
                <th>Hostname</th>
                <th>Open Services</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody id="device-table">
              {filteredDevices.length > 0 ? (
                filteredDevices.map((device, idx) => {
                  const vulnerable = hasVulns(device);
                  const ports = device.ports.map((p) => (
                    <span key={p} className="port-tag">
                      {p}
                    </span>
                  ));
                  return (
                    <tr
                      key={`${device.ip}-${device.mac}-${idx}`}
                      className={vulnerable ? "risk-high" : "risk-low"}
                    >
                      <td style={{ fontWeight: 700 }}>{device.ip}</td>
                      <td style={{ fontSize: "0.75rem" }}>{device.mac || "Unknown"}</td>
                      <td>{device.vendor || "Unknown"}</td>
                      <td>{device.hostname || "Unknown"}</td>
                      <td>{ports.length > 0 ? ports : "None"}</td>
                      <td>
                        {vulnerable ? (
                          <span className="badge badge-danger">VULNERABLE</span>
                        ) : (
                          <span className="badge badge-success">SECURE</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", color: "#8892b0", padding: "20px" }}>
                    {searchQuery ? "No devices match your search" : "No devices found yet"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="card" style={{ marginTop: "25px", borderColor: "#333" }}>
          <h4
            style={{
              margin: "0 0 10px 0",
              fontFamily: "'JetBrains Mono'",
              fontSize: "0.8rem",
              color: "var(--success)",
            }}
          >
            &gt;_ SYSTEM_LOG_OUTPUT
          </h4>
          <pre
            id="log-output"
            style={{
              fontFamily: "'JetBrains Mono'",
              fontSize: "0.75rem",
              color: "#aab2c0",
              maxHeight: "150px",
              overflowY: "auto",
              margin: 0,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {logs.length > 0 ? logs.join("\n") : "No log entries yet..."}
          </pre>
        </div>
      </div>
    </div>
  );
}
