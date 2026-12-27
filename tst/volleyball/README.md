# 9인제 룰 배구 강의 영상 (10인 3-3-4 대형, 중학교 3학년)

| 영상 | 내용 | 자막 |
|---|---|---|
| `volleyball-receive-9.mp4` (약 4분 20초) | 강한 서브·스파이크 리시브: 수비 위치 → 4단계 기본기 → 5가지 상황 | `volleyball-receive-9.srt` |
| `volleyball-attack-9.mp4` (약 3분 50초) | 공격 구사법: 배치 → 도움닫기·타격·착지 → 6가지 공격 → 상황별 선택 | `volleyball-attack-9.srt` |
| `volleyball-win-9.mp4` (2분 50초) | 상대 에이스를 막고 득점하는 팀 작전: 서브 → 두 명 블로킹 → 수비 위치 → 받아 올리기 → 양쪽·후위공격 → 실전 랠리 | `volleyball-win-9.srt` |
| `reels-receive-9.mp4` (39초) | 인스타 릴스용 세로(1080×1920): 리시브 잘못된 예 ↔ 바른 예 9개 | 화면에 포함 |
| `reels-attack-9.mp4` (35초) | 인스타 릴스용 세로(1080×1920): 공격 잘못된 예 ↔ 바른 예 8개 | 화면에 포함 |

1920×1080, 30fps, 한국어 내레이션·자막 포함.
동작마다 **잘못된 예(왼쪽) ↔ 바른 예(오른쪽)** 느린 화면 비교가 들어 있습니다(수비 9개, 공격 8개).

대형: 앞줄 3(가운데가 세터) · 가운뎃줄 3(가운데가 중위 센터) · 뒷줄 4.
작전 영상은 우리 팀 규칙(서브 1회, 블로킹은 접촉 횟수에 세지 않음, 자리 돌기 없음, 블로킹 오버네트 반칙)을 전제로 합니다.
네트 높이는 화면상 2.38m로 그렸으니, 실제 대회 요강의 중학부 높이를 확인하세요.

## 다시 만들기

- 내레이션은 `tts.py` 기본 속도(1.05)로 합성하고, 화면 배속은 없습니다(`main.js`의 `TEMPO=1`).
- 릴스는 `src/reel.js`이며, 렌더러 인자에 `'defense&reel=1'`·`'attack&reel=1'`을 줍니다.

- 작전 영상을 나눠 렌더: `bash src/part.sh <번호> <조각 수> <out.mp4>` (필요한 파일은 스스로 받음). 조각을 이어 붙인 뒤 음성을 합칩니다.
- 작전 영상은 `src/win.json`(대본)·`src/win.js`(장면)이며, 브라우저 콘솔의 `audit()`이 순간이동·선수 겹침·네트 넘김을 검사합니다(빈 배열이면 정상).
- `src/script.json`·`src/attack.json` 대본, `src/defense.js`·`src/attack.js` 장면, `src/compare.js` 잘못된 예 비교 장면, `src/reel.js` 릴스 화면, `src/main.js` 공통 엔진, `src/rig.js` 관절 리그, `src/poses.js` 자세, `src/gym.js` 경기장
- 음성: `python src/tts.py <supertonic-3 모델 폴더> <work/defense|work/attack> <대본.json>` (`dur.json`도 함께 생성)
- 렌더: `node src/render.js <시작> <끝> <out.mp4> <defense|attack|win>` (전체 프레임 수 = `meta.json`의 `total` × 30)
- 정적 서버(`http://127.0.0.1:8123`)가 `src/`를 `/`로, three.js 0.180의 `build/`를 `/three/`로, Pretendard OTF를 `/font/`로, 음성 폴더의 상위(`work/`)를 `/work/`로 제공해야 합니다.
- 음성·효과음 믹스: `python src/mix.py <meta.json> <음성 폴더> <out.wav> <out.srt>` (`meta.json`은 렌더러 페이지의 `meta()` 반환값)

글꼴: Pretendard (SIL OFL 1.1)
