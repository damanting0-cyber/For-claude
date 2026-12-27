#!/bin/bash
# 두 사람을 함께 조작: play.sh '[A가 할 일]' '[B가 할 일]'   예) play.sh '[{"turn":30},{"move":"f","t":2}]' '[]'
python3 -c "import json,sys;print(json.dumps({'A':{'steps':json.loads(sys.argv[1])},'B':{'steps':json.loads(sys.argv[2])}}))" "$1" "${2:-[]}" | curl -s --noproxy '*' -m 115 -X POST --data-binary @- http://127.0.0.1:8125/T
