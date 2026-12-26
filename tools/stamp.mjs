// Put the app icon and the version information into the Windows exe that Go built.
// Made by joycg (joycg@naver.com) · https://cafe.naver.com/xxxsky · https://youtube.com/joycg
//
//   node tools/stamp.mjs <in.exe> <icon.ico> <out.exe> <version>
//   node tools/stamp.mjs exe/build/VectorForge-raw.exe icons/vectorforge-icon.ico exe/build/VectorForge.exe 1.6.0
//
// Needs: npm install (resedit, pe-library). Go cannot add resources without cgo/rsrc tools,
// and Wine is not needed: resedit edits the PE resource section directly.
import fs from 'node:fs';
import * as ResEdit from 'resedit';
import * as PELibrary from 'pe-library';

const [, , input, iconPath, output, version] = process.argv;
if (!input || !iconPath || !output || !/^\d+\.\d+\.\d+$/.test(version || '')) {
  console.error('usage: node tools/stamp.mjs <in.exe> <icon.ico> <out.exe> <x.y.z>');
  process.exit(2);
}
const exe = PELibrary.NtExecutable.from(fs.readFileSync(input), { ignoreCert: true });
const res = PELibrary.NtExecutableResource.from(exe);

const icon = ResEdit.Data.IconFile.from(fs.readFileSync(iconPath));
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, icon.icons.map((i) => i.data));

const [a, b, c] = version.split('.').map(Number);
const vi = ResEdit.Resource.VersionInfo.createEmpty();
vi.setFileVersion(a, b, c, 0, 1033);
vi.setProductVersion(a, b, c, 0, 1033);
vi.setStringValues({ lang: 1033, codepage: 1200 }, {
  FileDescription: 'VectorForge — image to layered vector paths',
  ProductName: 'VectorForge',
  CompanyName: 'joycg',
  LegalCopyright: 'Made by joycg (joycg@naver.com)',
  Comments: 'https://cafe.naver.com/xxxsky · https://youtube.com/joycg',
  OriginalFilename: 'VectorForge.exe',
  InternalName: 'VectorForge',
  FileVersion: version,
  ProductVersion: version,
});
vi.outputToResourceEntries(res.entries);

res.outputResource(exe);
const out = Buffer.from(exe.generate());
fs.writeFileSync(output, out);
console.log(`stamped ${output} ${out.length} bytes, ${icon.icons.length} icon sizes`);
