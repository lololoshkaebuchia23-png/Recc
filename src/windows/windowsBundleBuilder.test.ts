import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isWindowsDesktopBuild } from '../game/desktopEnv';
import {
  buildWindowsGameZip,
  buildZipArchive,
  crc32,
  generateBuildExeBat,
  generateLauncherCSharpSource,
  injectDesktopBuildFlag,
} from './windowsBundleBuilder';

test('isWindowsDesktopBuild detects desktop build flag and hides Windows tab only in desktop builds', () => {
  assert.equal(isWindowsDesktopBuild({}), false);
  assert.equal(isWindowsDesktopBuild({ location: { search: '' } }), false);
  assert.equal(isWindowsDesktopBuild({ location: { search: '?autostart=1' } }), false);
  assert.equal(isWindowsDesktopBuild({ __KORPUS_DESKTOP_BUILD__: true }), true);
  assert.equal(isWindowsDesktopBuild({ location: { search: '?desktop=1' } }), true);
});

test('injectDesktopBuildFlag injects window.__KORPUS_DESKTOP_BUILD__=true once inside <head>', () => {
  const sample = '<!doctype html><html><head><title>КОРПУС-4</title></head><body></body></html>';
  const injected = injectDesktopBuildFlag(sample);
  assert.ok(injected.includes('<script>window.__KORPUS_DESKTOP_BUILD__=true;</script>'));
  assert.ok(injected.indexOf('window.__KORPUS_DESKTOP_BUILD__=true') < injected.indexOf('</head>'));
  // Idempotent on second call
  assert.equal(injectDesktopBuildFlag(injected), injected);
});

test('buildZipArchive produces valid PKZIP structure with correct CRC32 and EOCD', () => {
  assert.equal(crc32(Buffer.from('123456789', 'ascii')), 0xcbf43926);

  const zip = buildZipArchive([
    { name: 'folder/hello.txt', data: Buffer.from('Привет, КОРПУС-4!', 'utf8') },
    { name: 'folder/app.js', data: Buffer.from('console.log("ok");'.repeat(40), 'utf8') },
  ]);

  // Local file header magic PK\x03\x04
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  // End of central directory magic PK\x05\x06 at tail
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  // Entry count = 2
  assert.equal(zip.readUInt16LE(zip.length - 12), 2);
});

test('buildWindowsGameZip bundles dist files with injected desktop flag and safe loopback C# EXE launcher', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'korpus4-win-test-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'assets'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, 'index.html'),
      '<!doctype html><html><head><title>КОРПУС-4</title></head><body><script type="module" src="/assets/main.js"></script></body></html>',
      'utf8'
    );
    fs.writeFileSync(path.join(tmpDir, 'assets', 'main.js'), 'console.log("game");', 'utf8');

    const zip = buildWindowsGameZip(tmpDir);
    assert.ok(zip.length > 500);
    assert.equal(zip.readUInt32LE(0), 0x04034b50);
    assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
    // 4 launcher/readme files + 2 dist files = 6 entries
    assert.equal(zip.readUInt16LE(zip.length - 12), 6);

    const zipText = zip.toString('utf8');
    assert.ok(zipText.includes('KORPUS-4-Windows/УСТАНОВИТЬ_KORPUS4_EXE.bat'));
    assert.ok(zipText.includes('KORPUS-4-Windows/src/Korpus4Launcher.cs'));
    assert.ok(zipText.includes('KORPUS-4-Windows/app/index.html'));
    assert.ok(zipText.includes('KORPUS-4-Windows/app/assets/main.js'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const cs = generateLauncherCSharpSource();
  assert.ok(cs.includes('IPAddress.Loopback'), 'Launcher must bind strictly to 127.0.0.1 loopback');
  assert.ok(cs.includes('fullPath.StartsWith(_appRootWithSep'), 'Launcher must confine served files inside app\\');
  assert.ok(cs.includes('--app=\\"'), 'Launcher must open standalone borderless app window');

  const bat = generateBuildExeBat();
  assert.ok(bat.includes('csc.exe'));
  assert.ok(bat.includes('/target:winexe'));
  assert.ok(bat.includes('KORPUS-4.exe'));
});
