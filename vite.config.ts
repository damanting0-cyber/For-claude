import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** 빌드 결과물 목록과 해시를 서비스워커에 넣어 오프라인 실행과 자동 업데이트를 지원한다. */
function precache(): Plugin {
  let out = '';
  return {
    name: 'precache',
    apply: 'build',
    configResolved(c) {
      out = join(c.root, c.build.outDir);
    },
    // docs/ 안에는 다른 앱(게임) 폴더도 있어서 통째로 비우지 않고 앱의 결과물만 지운다.
    buildStart() {
      rmSync(join(out, 'assets'), { recursive: true, force: true });
    },
    closeBundle() {
      const walk = (d: string): string[] =>
        readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
      // 게임 폴더는 앱의 오프라인 저장 목록에 넣지 않는다
      const own = (f: string) => !/\//.test(relative(out, f)) || /^(assets|licenses)\//.test(relative(out, f));
      const files = walk(out).filter((f) => own(f) && !f.endsWith('sw.js') && !f.endsWith('.nojekyll')).sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(relative(out, f)).update(readFileSync(f));
      const sw = join(out, 'sw.js');
      const list = files.map((f) => './' + relative(out, f).replaceAll('\\', '/'));
      writeFileSync(
        sw,
        readFileSync(sw, 'utf8')
          .replace('__VERSION__', hash.digest('hex').slice(0, 12))
          .replace('/*__FILES__*/', list.map((f) => JSON.stringify(f)).join(', ')),
      );
    },
  };
}

export default defineConfig({
  base: './', // 하위 경로(GitHub Pages 등) 어디에 올려도 동작
  // GitHub Pages가 브랜치에서 바로 읽을 수 있는 폴더
  build: { outDir: 'docs', emptyOutDir: false, assetsInlineLimit: 0, target: ['es2021', 'safari15.4'] },
  plugins: [precache()],
});
