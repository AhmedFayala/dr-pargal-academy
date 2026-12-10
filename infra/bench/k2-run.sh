#!/usr/bin/env bash
set -euo pipefail

# Usage: k2-run.sh <source> <outdir> <height> <bitrate_kbps> <preset>
src="$1"; out="$2"; height="$3"; br="$4"; preset="${5:-veryfast}"
mkdir -p "$out"
keyfile="$out/enc.key"
keyinfo="$out/key.info"
head -c 16 /dev/urandom > "$keyfile"
printf 'https://app.ahmedsaleh.pro/v1/playback/keys/bench?pt=bench\n%s\n' "$keyfile" > "$keyinfo"

/usr/bin/time -v -o "$out/time.txt" \
  systemd-run --scope --quiet --collect \
    -p CPUQuota=350% -p MemoryMax=4G -p MemorySwapMax=0 \
    ffmpeg -hide_banner -loglevel error -y -i "$src" \
      -vf "scale=-2:${height}:flags=lanczos" \
      -c:v libx264 -preset "$preset" -b:v "${br}k" -maxrate "$((br * 11 / 10))k" -bufsize "$((br * 2))k" \
      -g 180 -keyint_min 180 -sc_threshold 0 -force_key_frames "expr:gte(t,n_forced*6)" \
      -pix_fmt yuv420p -threads 4 \
      -c:a aac -b:a 128k -ac 2 -ar 48000 \
      -f hls -hls_time 6 -hls_playlist_type vod -hls_segment_type mpegts \
      -hls_flags independent_segments \
      -hls_key_info_file "$keyinfo" \
      -hls_segment_filename "$out/seg-%05d.ts" \
      "$out/index.m3u8"

echo "rung=$height bitrate=$br"
grep -E 'Elapsed|Maximum resident' "$out/time.txt" || true
echo "segments=$(find "$out" -name 'seg-*.ts' | wc -l)"
du -sh "$out" | awk '{print "size="$1}'
