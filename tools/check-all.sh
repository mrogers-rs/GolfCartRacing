#!/bin/sh
# runs the course check in four parallel slices
cd "$(dirname "$0")/.." || exit 1
d=$(mktemp -d); r=0; ps=""
for s in 1-10 11-18 19-25 26-32; do node tools/check-courses.mjs $s > "$d/$s" & ps="$ps $!"; done
for p in $ps; do wait "$p" || r=1; done
cat "$d/1-10" "$d/11-18" "$d/19-25" "$d/26-32"; rm -r "$d"; exit $r
