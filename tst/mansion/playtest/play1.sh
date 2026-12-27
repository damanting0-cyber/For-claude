#!/bin/bash
# 한 사람만 조작 (둘 다 보내야 진행됨): play1.sh A '[할 일]' '친구에게 할 말'
python3 -c "import json,sys;print(json.dumps({'steps':json.loads(sys.argv[1]),'say':sys.argv[2] if len(sys.argv)>2 else ''}))" "$2" "$3" | curl -s --noproxy '*' -m 115 -X POST --data-binary @- http://127.0.0.1:8125/$1
