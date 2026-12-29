#!/usr/bin/env bash
# Read-only, local diagnostics. Does not restart services or write hardware.
set -u
echo '=== Service state ==='
systemctl show plugin_loader.service inputplumber.service \
  --property=Id,ActiveState,SubState,MainPID,Result --no-pager
echo '=== Input devices ==='
cat /proc/bus/input/devices
echo '=== USB device enumeration ==='
lsusb
echo '=== Recent controller/service errors (may require sudo) ==='
journalctl -b -u inputplumber.service -u plugin_loader.service --no-pager -n 120
echo '=== Recent kernel HID/USB/input messages (may require sudo) ==='
journalctl -b -k --no-pager -n 500 | grep -Ei 'hid|usb|input|msi|claw' | tail -n 100

echo "=== A8 board identity ==="
cat /sys/class/dmi/id/board_name /sys/class/dmi/id/board_vendor
echo '=== SteamOS and kernel ==='
grep -E '^(PRETTY_NAME|BUILD_ID|VERSION_ID)=' /etc/os-release
uname -r
echo '=== System InputPlumber ==='
/usr/bin/inputplumber --version
echo '=== Running InputPlumber ==='
pid=$(systemctl show inputplumber.service -p MainPID --value)
if [[ "$pid" =~ ^[1-9][0-9]*$ ]]; then
  readlink "/proc/$pid/exe"
  service=org.shadowblip.InputPlumber
  root=/org/shadowblip/InputPlumber
  bus=(busctl --system --timeout=3 --auto-start=no)
  "${bus[@]}" get-property "$service" "$root/Manager" org.shadowblip.InputManager Version
  while read -r path; do
    [[ "$path" =~ ^/org/shadowblip/InputPlumber/CompositeDevice[0-9]+$ ]] || continue
    iface=org.shadowblip.Input.CompositeDevice
    echo "$path"
    "${bus[@]}" get-property "$service" "$path" "$iface" SourceDevicePaths
    "${bus[@]}" get-property "$service" "$path" "$iface" TargetDevices
    "${bus[@]}" call "$service" "$path" "$iface" GetProfileYaml
  done < <("${bus[@]}" --list tree "$service")
else
  echo 'No running service PID'
fi
echo '=== Recent suspend/resume events ==='
journalctl -b -k --no-pager --grep='PM: (suspend|resume)|ACPI: PM:' -n 30
echo "=== Claw control attributes ==="
for d in /sys/class/hidraw/*/device; do
  if [ -f "$d/mkeys_function" ]; then
    readlink -f "$d"
    cat "$d/mkeys_function" "$d/rumble_intensity_left" "$d/rumble_intensity_right"
  fi
done
echo '=== Installed system defaults (read-only) ==='
for base in /usr/local/share/inputplumber /usr/share/inputplumber; do
  for file in "$base/profiles/default.yaml" "$base/devices/50-msi_claw_a8_bz2e.yaml"; do
    if [ -f "$file" ]; then
      echo "$file"
      cat "$file"
    fi
  done
done
