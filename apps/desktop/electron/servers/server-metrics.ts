// Read-only probe inspired by the Orbit server resource monitor.
// Fixed Python source: the renderer never supplies shell commands.
export const METRICS_SCRIPT = String.raw`
import json, os, platform, shutil, time

def cpu():
    with open('/proc/stat') as f:
        items = list(map(int, f.readline().split()[1:]))
    idle = items[3] + (items[4] if len(items) > 4 else 0)
    return sum(items[:8]), idle

first_total, first_idle = cpu()
time.sleep(.3)
last_total, last_idle = cpu()
percentage = 100*(1-(last_idle-first_idle)/(last_total-first_total)) if last_total > first_total else 0

with open('/proc/meminfo') as f:
    mem = dict((k, int(v.strip().split()[0])*1024) for k,v in (line.split(':',1) for line in f))

disk = shutil.disk_usage('/')
os_name = platform.system()
try:
    with open('/etc/os-release') as f:
        for line in f:
            if line.startswith('PRETTY_NAME='):
                os_name = line.split('=',1)[1].strip().strip('"')
except OSError:
    pass

with open('/proc/uptime') as f:
    uptime = int(float(f.read().split()[0]))

print(json.dumps({
    'hostname': platform.node(), 'os': os_name,
    'cpuPercent': round(max(0, min(100, percentage)), 1),
    'cores': os.cpu_count() or 1,
    'memoryTotal': mem['MemTotal'],
    'memoryUsed': mem['MemTotal'] - mem.get('MemAvailable',mem.get('MemFree',0)),
    'diskTotal': disk.total, 'diskUsed': disk.used,
    'uptimeSeconds': uptime,
}))
`
