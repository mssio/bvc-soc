# SOC Pi Dashboard - Network Intelligence Monitor

A Security Operations Center (SOC) dashboard for network monitoring, port scanning, and device discovery. Migrated from Python/Flask to Bun/React.

## Features

- **Network Scanning**: Automatic host discovery and port scanning using nmap
- **Device Tracking**: MAC address tracking with vendor lookup
- **Real-time Dashboard**: Live updates with device table, charts, and statistics
- **Discord Notifications**: Optional alerts for new devices
- **System Monitoring**: CPU, RAM, and temperature monitoring
- **SQLite Database**: Persistent storage for snapshots, history, and known devices

## Prerequisites

- **Bun** (v1.3.6 or later): [Install Bun](https://bun.sh)
- **nmap**: Required for network scanning
  - Linux: `sudo apt-get install nmap`
  - macOS: `brew install nmap`
  - Windows: Download from [nmap.org](https://nmap.org)

## Installation

1. Install dependencies:
```bash
bun install
```

2. Configure environment variables (optional):
Create a `.env` file in the project root:
```env
# Network Configuration
NETWORK_CIDR=192.168.1.0/24

# Discord Bot Configuration (optional)
DISCORD_ENABLED=false
DISCORD_TOKEN=your_bot_token_here
DISCORD_CHANNEL_ID=your_channel_id_here

# Server Configuration
PORT=8080
```

## Usage

### Development Mode

Start the development server with hot reloading:

```bash
bun dev
```

The dashboard will be available at `http://localhost:8080`

### Production Mode

Build and run for production:

```bash
bun start
```

## How It Works

1. **Background Scanner**: Continuously scans the network every 60 seconds
   - Performs host discovery using `nmap -sn`
   - Port scans each discovered host using `nmap -F` (fast scan)
   - Reads ARP table to get MAC addresses
   - Looks up vendor information from MAC addresses

2. **Database**: SQLite database stores:
   - Latest network snapshot
   - Scan history (last 50 scans)
   - Known device MAC addresses

3. **API Endpoints**:
   - `GET /api/snapshot` - Get current network snapshot
   - `GET /api/history` - Get scan history
   - `GET /api/log_tail` - Get recent log entries
   - `GET /api/sys_info` - Get system information

4. **Dashboard**: React-based UI with:
   - Real-time device table
   - Device trend chart
   - Hostname distribution chart
   - System statistics
   - Search and filtering

## Configuration

- **NETWORK_CIDR**: Change the network range to scan (default: `192.168.1.0/24`)
- **PORT**: Server port (default: `8080`)
- **DISCORD_ENABLED**: Enable/disable Discord notifications
- **DISCORD_TOKEN**: Discord bot token (if enabled)
- **DISCORD_CHANNEL_ID**: Discord channel ID for notifications

## Notes

- The scanner requires root/administrator privileges for some network operations
- On macOS, you may need to grant Terminal/your IDE network permissions
- The database file (`database.sqlite`) is created automatically
- Logs are written to `network_monitor.log`

## Project Structure

```
src/
  ├── lib/
  │   ├── database.ts    # SQLite database operations
  │   ├── network.ts     # Network scanning (nmap, ARP)
  │   ├── scanner.ts     # Background scanner service
  │   ├── discord.ts     # Discord notifications
  │   └── system.ts      # System monitoring
  ├── components/
  │   └── Dashboard.tsx  # Main dashboard UI
  ├── App.tsx            # React app entry
  ├── index.ts           # Bun server with API routes
  └── index.html         # HTML template
```

## Migration from Python

This project is a complete migration of `dashboardV607.py` to Bun/TypeScript/React:
- Flask → Bun.serve()
- python-nmap → Bun.spawn() with nmap CLI
- psutil → Native Bun/Node.js APIs
- SQLite3 → bun:sqlite
- Jinja2 templates → React components
- Chart.js (CDN) → react-chartjs-2

## License

This project was created using `bun init` in bun v1.3.6. [Bun](https://bun.com) is a fast all-in-one JavaScript runtime.

## How to Build:

```sh
# build for current platform
bun build src/index.ts --compile --outfile pm-soc-bun
# build for linux x64
bun build src/index.ts --compile --target=bun-linux-x64 --outfile pm-soc-bun-linux-x64
```