#!/bin/sh
# Circumference handheld check. Reads facts about the console and writes one text file beside itself; changes nothing else.
dir=$(cd "$(dirname "$0")" && pwd)
out="$dir/circ-info.txt"
sec() { echo; echo "=== $1"; }
{
  echo "circ-info 1"; date
  sec system; uname -a; cat /etc/os-release
  sec model; tr '\0' '\n' < /proc/device-tree/model; echo; tr '\0' '\n' < /proc/device-tree/compatible
  sec cpu; cat /proc/cpuinfo; cat /sys/devices/system/cpu/cpu0/cpufreq/scaling_available_frequencies /sys/devices/system/cpu/cpu0/cpufreq/scaling_governor
  sec memory; free; head -5 /proc/meminfo; cat /proc/swaps
  sec storage; cat /proc/partitions; df -h; mount; ls /sys/block; cat /sys/block/mmcblk*/device/type
  sec screen; ls -l /dev/dri /dev/fb0 /dev/mali*; cat /sys/class/drm/*/modes; cat /sys/class/graphics/fb0/virtual_size
  sec libraries; for d in /lib /lib64 /lib32 /usr/lib /usr/lib64 /usr/lib32; do ls -l "$d" | grep -iE 'mali|EGL|GLES|gbm|libdrm|SDL2|wayland-client|ld-linux|libc[.-]|libstdc|libasound|libpulse'; done
  sec tools; for t in bash python3 node love gptokeyb godot retroarch PPSSPPSDL evtest curl; do command -v "$t"; done; ls /usr/bin | grep -iE 'ppsspp|gptokeyb|love|godot'
  sec controls; cat /proc/bus/input/devices
  sec sound; cat /proc/asound/cards
  sec power; for f in /sys/class/power_supply/*/capacity /sys/class/power_supply/*/voltage_now /sys/class/power_supply/*/current_now; do echo "$f $(cat "$f")"; done
  sec ports; ls "$dir"
  sec network; ls /sys/class/net
} > "$out" 2>&1
sync
grep -q '^=== network' "$out" && echo "Done: $out" || echo "Could not write $out"
sleep 5
