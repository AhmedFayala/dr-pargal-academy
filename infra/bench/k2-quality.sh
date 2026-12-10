#!/usr/bin/env bash
set -euo pipefail

# Usage: k2-quality.sh <source> <height> <bitrate_kbps> <outdir>
src="$1"; height="$2"; br="$3"; out="$4"
mkdir -p "$out"
host_ff=/usr/bin/ffmpeg
vmaf_ff=/root/.hermes/tools/ffmpeg-9.0.1-linux-x64/bin/ffmpeg

# 60 s unencrypted sample with the production encoder settings.
"$host_ff" -hide_banner -loglevel error -y -ss 300 -t 60 -i "$src" \
  -vf "scale=-2:${height}:flags=lanczos" \
  -c:v libx264 -preset veryfast -b:v "${br}k" -maxrate "$((br * 11 / 10))k" -bufsize "$((br * 2))k" \
  -g 180 -keyint_min 180 -sc_threshold 0 -force_key_frames "expr:gte(t,n_forced*6)" \
  -pix_fmt yuv420p -threads 4 -an "$out/sample-${height}.mp4"

# VMAF against the source segment, both at the rung resolution.
"$vmaf_ff" -hide_banner -loglevel error -y -ss 300 -t 60 -i "$src" -i "$out/sample-${height}.mp4" \
  -lavfi "[0:v]scale=-2:${height}:flags=lanczos[ref];[1:v]scale=-2:${height}:flags=lanczos[dist];[dist][ref]libvmaf=log_fmt=json:log_path=$out/vmaf-${height}.json" \
  -f null - 2> "$out/vmaf-${height}.err" || true

# A still frame for text-legibility inspection.
"$host_ff" -hide_banner -loglevel error -y -ss 10 -i "$out/sample-${height}.mp4" -frames:v 1 "$out/frame-${height}.png"

echo "height=$height"
if [ -f "$out/vmaf-${height}.json" ]; then
  python3 - "$out/vmaf-${height}.json" <<'PY'
import json,sys
d=json.load(open(sys.argv[1]))
print("vmaf_mean=", d.get("pooled_metrics",{}).get("vmaf",{}).get("mean"))
PY
else
  echo "vmaf=UNKNOWN"
fi
ls -lh "$out/sample-${height}.mp4" "$out/frame-${height}.png"
