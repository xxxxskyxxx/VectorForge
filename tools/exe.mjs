// VectorForge exe build — made by joycg (joycg@naver.com) · https://cafe.naver.com/xxxsky · https://youtube.com/joycg
//
// node tools/exe.mjs           exe/build/VectorForge.exe  (Windows program with icon and version info)
// node tools/exe.mjs native    exe/build/vf-linux or vf-test.exe  (the same server for this machine, for the tests)
//
// Works the same from Windows, macOS and Linux (no shell syntax): pages are built first, then Go
// cross-compiles without cgo, then tools/stamp.mjs adds the icon and the version from package.json.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const native = process.argv[2] === 'native';
// Go's Windows installer puts it here; a shell opened before the install does not have it on PATH yet
const winGo = 'C:\\Program Files\\Go\\bin';
const env = { ...process.env };
if (process.platform === 'win32' && existsSync(winGo)) env.PATH = winGo + ';' + (env.PATH || env.Path || '');
const run = (cmd, args, opt = {}) => execFileSync(cmd, args, { stdio: 'inherit', cwd: root, env, ...opt });

run(process.execPath, ['build.js']);
mkdirSync(join(root, 'exe/build'), { recursive: true });
if (native) {
  const out = process.platform === 'win32' ? 'build/vf-test.exe' : 'build/vf-linux';
  run('go', ['build', '-o', out, '.'], { cwd: join(root, 'exe') });
  console.log('built exe/' + out);
} else {
  run('go', ['build', '-trimpath', '-ldflags', '-s -w -H windowsgui', '-o', 'build/VectorForge-raw.exe', '.'],
    { cwd: join(root, 'exe'), env: { ...env, GOOS: 'windows', GOARCH: 'amd64', CGO_ENABLED: '0' } });
  run(process.execPath, ['tools/stamp.mjs', 'exe/build/VectorForge-raw.exe', 'icons/vectorforge-icon.ico', 'exe/build/VectorForge.exe', version]);
}
