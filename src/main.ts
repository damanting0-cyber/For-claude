import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './style.css'
import type { Drive } from './drive.ts'
import { showDrive } from './view.ts'

const root = document.querySelector<HTMLElement>('#app')!
let opened = false

function open(drive: Drive, isDemo = false) {
  if (opened) return
  opened = true
  showDrive(root, drive, isDemo)
}

async function start() {
  // 텔레그램 라이브러리는 용량이 커서 화면이 뜬 뒤에 불러옵니다.
  const { showLogin } = await import('./login.ts')
  showLogin(root, open, async () => {
    const { createDemoDrive } = await import('./demo.ts')
    open(createDemoDrive(), true)
  })
}

start()
