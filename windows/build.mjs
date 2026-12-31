// Χτίζει το dist/Doc2MD-<έκδοση>/Doc2MD.exe (από Windows, Linux ή Mac). Θέλει Go και Node:
//   npm install --no-save resedit
//   node windows/build.mjs
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as ResEdit from 'resedit';

const VERSION = '2.0.0';
const root = fileURLToPath(new URL('..', import.meta.url)), dir = `${root}dist/Doc2MD-${VERSION}/`, out = dir + 'Doc2MD.exe';
mkdirSync(dir, { recursive: true });
execFileSync('go', ['build', '-trimpath', '-ldflags', '-s -w -H windowsgui', '-o', out, './windows'], {
  cwd: root, stdio: 'inherit', env: { ...process.env, GOOS: 'windows', GOARCH: 'amd64', CGO_ENABLED: '0' },
});

// εικονίδιο, έκδοση και manifest (καθαρή εικόνα σε οθόνες υψηλής ανάλυσης)
const exe = ResEdit.NtExecutable.from(readFileSync(out)), res = ResEdit.NtExecutableResource.from(exe), v = VERSION.split('.').map(Number);
const ico = ResEdit.Data.IconFile.from(readFileSync(root + 'app_icon.ico'));
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, ico.icons.map(i => i.data));
const vi = ResEdit.Resource.VersionInfo.createEmpty();
vi.setFileVersion(v[0], v[1], v[2], 0, 1033); vi.setProductVersion(v[0], v[1], v[2], 0, 1033);
vi.setStringValues({ lang: 1033, codepage: 1200 }, {
  ProductName: 'Doc2MD', FileDescription: 'Doc2MD - Kidmedia', CompanyName: 'Kidmedia', OriginalFilename: 'Doc2MD.exe',
  LegalCopyright: '© Christos Bitsis, MIT License', FileVersion: VERSION, ProductVersion: VERSION,
});
vi.outputToResourceEntries(res.entries);
const manifest = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
<assemblyIdentity type="win32" name="Kidmedia.Doc2MD" version="${VERSION}.0" processorArchitecture="amd64"/>
<dependency><dependentAssembly><assemblyIdentity type="win32" name="Microsoft.Windows.Common-Controls" version="6.0.0.0" processorArchitecture="*" publicKeyToken="6595b64144ccf1df" language="*"/></dependentAssembly></dependency>
<trustInfo xmlns="urn:schemas-microsoft-com:asm.v3"><security><requestedPrivileges><requestedExecutionLevel level="asInvoker" uiAccess="false"/></requestedPrivileges></security></trustInfo>
<compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1"><application><supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}"/></application></compatibility>
<application xmlns="urn:schemas-microsoft-com:asm.v3"><windowsSettings><dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true/pm</dpiAware><dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2, PerMonitor</dpiAwareness></windowsSettings></application>
</assembly>`;
res.entries.push({ type: 24, id: 1, lang: 1033, codepage: 1200, bin: new TextEncoder().encode(manifest).buffer });
res.outputResource(exe);
const bin = Buffer.from(exe.generate());
writeFileSync(out, bin);
// οι άδειες πάνε πάντα μαζί με το πρόγραμμα
copyFileSync(root + 'LICENSE', dir + 'LICENSE.txt'); copyFileSync(root + 'THIRD-PARTY-NOTICES.txt', dir + 'THIRD-PARTY-NOTICES.txt');
console.log(`${out}  ${(bin.length / 1e6).toFixed(1)} MB`);
