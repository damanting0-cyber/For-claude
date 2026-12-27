#!/bin/bash
# 작전 영상 일부 렌더: bash part.sh <번호 0~n-1> <전체 조각 수 n> <출력.mp4>   (여러 컴퓨터·세션에 나눠 맡길 때)
# three.js와 Pretendard는 npm에서 받고, 음성 길이는 win-dur.json을 쓴다. 시험용: LIMIT=프레임 수
set -e
I=$1 N=$2 OUT=$(realpath -m "$3"); SRC=$(cd "$(dirname "$0")" && pwd); W=$(mktemp -d); cd "$W"
mkdir -p www three pret www/work/win
curl -sf https://registry.npmjs.org/three/-/three-0.180.0.tgz | tar xz -C three --strip 1
curl -sf https://registry.npmjs.org/pretendard/-/pretendard-1.3.9.tgz | tar xz -C pret --strip 1
for f in "$SRC"/*; do ln -s "$f" www/; done
ln -s "$W/three/build" www/three; ln -s "$W/pret/dist/public/static" www/font; cp "$SRC/win-dur.json" www/work/win/dur.json
python3 -m http.server 8123 --bind 127.0.0.1 -d www >/dev/null 2>&1 & SV=$!; trap 'kill $SV' EXIT; sleep 1
T=$(python3 - "$SRC" <<'P'
import json,re,sys
s=sys.argv[1];d=json.load(open(s+'/win-dur.json'));w=open(s+'/win.js').read()
o=lambda n:dict((k,float(v)) for k,v in re.findall(r'(\w+):([\d.]+)',re.search(n+r'=\{(.*?)\}',w)[1]))
H,L,g=o('HEAD'),o('TAIL'),float(re.search(r'init,gap:([\d.]+)',w)[1]);t=0
for x in json.load(open(s+'/win.json')):
    u=H.get(x['id'],.2);e=0
    for i in range(len(x['lines'])): u+=d[f"{x['id']}_{i}"];e=u;u+=g+float(x.get('pause',{}).get(str(i),0))
    t+=max(e+L.get(x['id'],.8),x.get('min',0))
print(round(t*30))
P
)
A=$((T*I/N)) B=$((T*(I+1)/N)); [ -n "$LIMIT" ] && B=$((A+LIMIT)); echo "전체 $T, 구간 $A~$B"
export CRF=${CRF:-24}; P=()
for k in 0 1 2 3; do node "$SRC/render.js" $((A+(B-A)*k/4)) $((A+(B-A)*(k+1)/4)) "$W/$k.mp4" win >"$W/$k.log" 2>&1 & P+=($!); done
for p in "${P[@]}"; do wait $p || { cat "$W"/*.log; exit 1; }; done
printf "file '%s'\n" "$W"/{0,1,2,3}.mp4 >l.txt; ffmpeg -v error -y -f concat -safe 0 -i l.txt -c copy "$OUT"
R=$(ffprobe -v error -show_entries stream=nb_frames -of csv=p=0 "$OUT"); [ "$R" = $((B-A)) ] && echo "완료 $OUT 프레임 $R" || { echo "프레임 수 불일치 $R"; exit 1; }
