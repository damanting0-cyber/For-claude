# 심야 저택

손전등과 탐지기를 나눠 들고 저택에서 탈출하는 2인 1인칭 공포 게임 (휴대폰 세로 화면, 설치 없음).

- `js/map.js` 도면·충돌·길찾기, `js/house.js` 저택 모델, `js/textures.js` 재질, `js/actors.js` 귀신·동료·장비
- `js/game.js` 규칙·귀신 AI·조작·화면, `js/audio.js` 소리 합성, `js/post.js` 후처리, `js/net.js` 두 사람 연결
- 빌드 과정 없음. 정적 서버로 열면 됨 (`npx serve` 등, `file://`은 안 됨)
- 연결: 공용 MQTT 중계로 서로를 찾은 뒤 WebRTC로 직접 연결. 안 되면 중계로 계속함. 내용은 방 코드로 만든 열쇠로 암호화
- 시험용 주소: `?test`(시간을 직접 진행, `window.__m`), `?broker=ws://...`(다른 중계 서버)
- `playtest/` AI가 두 캐릭터를 조종해 보는 시험장 (배포에는 필요 없음)
