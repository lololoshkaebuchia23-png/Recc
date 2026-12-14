import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export interface ZipEntry {
  name: string;
  data: Buffer;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Builds a standard RFC-compliant PKZIP archive (DEFLATE compression + UTF-8 filenames)
 * purely in Node.js with zero external binaries or shell calls.
 */
export function buildZipArchive(entries: ZipEntry[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  // Fixed deterministic DOS timestamp (2026-11-24 12:00:00)
  const dosTime = (12 << 11) | (0 << 5) | 0;
  const dosDate = ((2026 - 1980) << 9) | (11 << 5) | 24;
  const utf8Flag = 0x0800;

  for (const entry of entries) {
    const normalizedName = entry.name.replace(/\\/g, '/').replace(/^\/+/, '');
    const nameBuf = Buffer.from(normalizedName, 'utf8');
    const uncompressed = entry.data;
    const checksum = crc32(uncompressed);
    const compressed = zlib.deflateRawSync(uncompressed, { level: 6 });

    // Store raw if deflate did not shrink small files
    const useDeflate = compressed.length < uncompressed.length;
    const payload = useDeflate ? compressed : uncompressed;
    const method = useDeflate ? 8 : 0;

    // Local File Header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // Local file header signature
    localHeader.writeUInt16LE(20, 4); // Version needed to extract (2.0)
    localHeader.writeUInt16LE(utf8Flag, 6); // UTF-8 filename bit
    localHeader.writeUInt16LE(method, 8); // Compression method
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // Extra field length

    localParts.push(localHeader, nameBuf, payload);

    // Central Directory File Header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // Central directory signature
    centralHeader.writeUInt16LE(20, 4); // Version made by
    centralHeader.writeUInt16LE(20, 6); // Version needed
    centralHeader.writeUInt16LE(utf8Flag, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // Extra length
    centralHeader.writeUInt16LE(0, 32); // Comment length
    centralHeader.writeUInt16LE(0, 34); // Disk number start
    centralHeader.writeUInt16LE(0, 36); // Internal file attributes
    centralHeader.writeUInt32LE(0, 38); // External file attributes
    centralHeader.writeUInt32LE(offset, 42); // Relative offset of local header

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // End of central directory signature
  eocd.writeUInt16LE(0, 4); // Disk number
  eocd.writeUInt16LE(0, 6); // Disk with central dir
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // Comment length

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

/**
 * Injects the desktop-build flag into the packaged index.html BEFORE the game bundle loads,
 * ensuring the "Windows EXE" menu tab is completely hidden inside the standalone Windows game.
 */
export function injectDesktopBuildFlag(html: string): string {
  const flagScript = '<script>window.__KORPUS_DESKTOP_BUILD__=true;</script>';
  if (html.includes('window.__KORPUS_DESKTOP_BUILD__')) {
    return html;
  }
  const headMatch = /<head(\s[^>]*)?>/i.exec(html);
  if (headMatch) {
    const insertAt = headMatch.index + headMatch[0].length;
    return `${html.slice(0, insertAt)}\n    ${flagScript}${html.slice(insertAt)}`;
  }
  return `${flagScript}\n${html}`;
}

/**
 * Generates a clean, auditable C# (.NET 4.0) Windows GUI launcher compiled into native KORPUS-4.exe
 * by Windows' built-in csc.exe compiler (zero external downloads or Admin rights needed).
 */
export function generateLauncherCSharpSource(): string {
  return [
    'using System;',
    'using System.Collections.Generic;',
    'using System.Diagnostics;',
    'using System.IO;',
    'using System.Net;',
    'using System.Net.Sockets;',
    'using System.Text;',
    'using System.Threading;',
    '',
    'namespace Korpus4Desktop {',
    '  internal static class Program {',
    '    private static volatile bool _running = true;',
    '    private static string _appRoot = "";',
    '    private static string _appRootWithSep = "";',
    '',
    '    [STAThread]',
    '    private static void Main() {',
    '      string baseDir = AppDomain.CurrentDomain.BaseDirectory;',
    '      _appRoot = Path.GetFullPath(Path.Combine(baseDir, "app"));',
    '      _appRootWithSep = _appRoot.EndsWith(Path.DirectorySeparatorChar.ToString())',
    '        ? _appRoot',
    '        : _appRoot + Path.DirectorySeparatorChar;',
    '',
    '      if (!File.Exists(Path.Combine(_appRoot, "index.html"))) {',
    '        return;',
    '      }',
    '',
    '      // Loopback-only ephemeral local server (no Administrator privileges required)',
    '      TcpListener listener = new TcpListener(IPAddress.Loopback, 0);',
    '      listener.Start();',
    '      int port = ((IPEndPoint)listener.LocalEndpoint).Port;',
    '      string url = "http://127.0.0.1:" + port + "/";',
    '',
    '      Thread serverThread = new Thread(() => ServeLoop(listener));',
    '      serverThread.IsBackground = true;',
    '      serverThread.Start();',
    '',
    '      string profileDir = Path.Combine(Path.GetTempPath(), "Korpus4DesktopProfile_" + port);',
    '      try {',
    '        Process browser = LaunchStandaloneWindow(url, profileDir);',
    '        if (browser != null) {',
    '          browser.WaitForExit();',
    '        } else {',
    '          Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });',
    '          Thread.Sleep(60000);',
    '        }',
    '      } finally {',
    '        _running = false;',
    '        try { listener.Stop(); } catch { }',
    '        try {',
    '          if (Directory.Exists(profileDir)) Directory.Delete(profileDir, true);',
    '        } catch { }',
    '      }',
    '    }',
    '',
    '    private static Process LaunchStandaloneWindow(string url, string profileDir) {',
    '      string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);',
    '      string pf86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);',
    '      string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);',
    '      string[] candidates = new string[] {',
    '        Path.Combine(pf86, @"Microsoft\\Edge\\Application\\msedge.exe"),',
    '        Path.Combine(pf, @"Microsoft\\Edge\\Application\\msedge.exe"),',
    '        Path.Combine(pf, @"Google\\Chrome\\Application\\chrome.exe"),',
    '        Path.Combine(pf86, @"Google\\Chrome\\Application\\chrome.exe"),',
    '        Path.Combine(local, @"Google\\Chrome\\Application\\chrome.exe"),',
    '      };',
    '',
    '      foreach (string exe in candidates) {',
    '        if (File.Exists(exe)) {',
    '          ProcessStartInfo psi = new ProcessStartInfo();',
    '          psi.FileName = exe;',
    '          psi.Arguments = "--app=\\"" + url + "\\" --user-data-dir=\\"" + profileDir + "\\" --window-size=1366,768 --disable-features=Translate";',
    '          psi.UseShellExecute = false;',
    '          return Process.Start(psi);',
    '        }',
    '      }',
    '      return null;',
    '    }',
    '',
    '    private static void ServeLoop(TcpListener listener) {',
    '      while (_running) {',
    '        try {',
    '          TcpClient client = listener.AcceptTcpClient();',
    '          ThreadPool.QueueUserWorkItem(_ => HandleClient(client));',
    '        } catch {',
    '          if (!_running) break;',
    '        }',
    '      }',
    '    }',
    '',
    '    private static void HandleClient(TcpClient client) {',
    '      using (client) {',
    '        try {',
    '          NetworkStream stream = client.GetStream();',
    '          stream.ReadTimeout = 5000;',
    '          StreamReader reader = new StreamReader(stream, Encoding.ASCII);',
    '          string requestLine = reader.ReadLine();',
    '          if (string.IsNullOrEmpty(requestLine)) return;',
    '',
    '          // Drain headers',
    '          string line;',
    '          while (!string.IsNullOrEmpty(line = reader.ReadLine())) { }',
    '',
    '          string[] parts = requestLine.Split(\' \');',
    '          if (parts.Length < 2) return;',
    '          string rawTarget = parts[1];',
    '          int qIdx = rawTarget.IndexOf(\'?\');',
    '          if (qIdx >= 0) rawTarget = rawTarget.Substring(0, qIdx);',
    '          string relPath = Uri.UnescapeDataString(rawTarget).TrimStart(\'/\');',
    '          if (string.IsNullOrEmpty(relPath)) relPath = "index.html";',
    '          relPath = relPath.Replace(\'/\', Path.DirectorySeparatorChar);',
    '',
    '          string fullPath = Path.GetFullPath(Path.Combine(_appRoot, relPath));',
    '          // Strict directory confinement inside app\\',
    '          if (!fullPath.StartsWith(_appRootWithSep, StringComparison.OrdinalIgnoreCase) || !File.Exists(fullPath)) {',
    '            fullPath = Path.Combine(_appRoot, "index.html");',
    '          }',
    '',
    '          byte[] body = File.ReadAllBytes(fullPath);',
    '          string mime = GetMimeType(Path.GetExtension(fullPath));',
    '          string header = "HTTP/1.1 200 OK\\r\\n" +',
    '            "Content-Type: " + mime + "\\r\\n" +',
    '            "Content-Length: " + body.Length + "\\r\\n" +',
    '            "Cache-Control: no-store\\r\\n" +',
    '            "Connection: close\\r\\n\\r\\n";',
    '          byte[] headerBytes = Encoding.ASCII.GetBytes(header);',
    '          stream.Write(headerBytes, 0, headerBytes.Length);',
    '          stream.Write(body, 0, body.Length);',
    '          stream.Flush();',
    '        } catch {',
    '          // Ignore client disconnect',
    '        }',
    '      }',
    '    }',
    '',
    '    private static string GetMimeType(string ext) {',
    '      switch ((ext ?? "").ToLowerInvariant()) {',
    '        case ".html": return "text/html; charset=utf-8";',
    '        case ".js": return "application/javascript; charset=utf-8";',
    '        case ".mjs": return "application/javascript; charset=utf-8";',
    '        case ".css": return "text/css; charset=utf-8";',
    '        case ".json": return "application/json; charset=utf-8";',
    '        case ".svg": return "image/svg+xml";',
    '        case ".png": return "image/png";',
    '        case ".jpg": return "image/jpeg";',
    '        case ".jpeg": return "image/jpeg";',
    '        case ".webp": return "image/webp";',
    '        case ".woff2": return "font/woff2";',
    '        case ".wasm": return "application/wasm";',
    '        default: return "application/octet-stream";',
    '      }',
    '    }',
    '  }',
    '}',
    '',
  ].join('\r\n');
}

export function generateBuildExeBat(): string {
  return [
    '@echo off',
    'chcp 65001 >nul',
    'cd /d "%~dp0"',
    'echo ======================================================',
    'echo   КОРПУС-4 — Сборка и запуск KORPUS-4.exe для Windows',
    'echo ======================================================',
    'echo.',
    'set "CSC=%WINDIR%\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe"',
    'if not exist "%CSC%" set "CSC=%WINDIR%\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe"',
    'if not exist "%CSC%" (',
    '  echo [Ошибка] Компилятор .NET Framework 4 не найден в системе.',
    '  echo Убедитесь, что используется Windows 10 или Windows 11.',
    '  pause',
    '  exit /b 1',
    ')',
    'echo Компиляция нативного KORPUS-4.exe...',
    '"%CSC%" /nologo /target:winexe /optimize+ /out:"%~dp0KORPUS-4.exe" "%~dp0src\\Korpus4Launcher.cs"',
    'if errorlevel 1 (',
    '  echo [Ошибка] Не удалось собрать KORPUS-4.exe.',
    '  pause',
    '  exit /b 1',
    ')',
    'echo Готово! Создан файл KORPUS-4.exe. Запуск игры...',
    'start "" "%~dp0KORPUS-4.exe"',
    'exit /b 0',
    '',
  ].join('\r\n');
}

export function generateQuickLaunchBat(): string {
  return [
    '@echo off',
    'chcp 65001 >nul',
    'cd /d "%~dp0"',
    'if exist "%~dp0KORPUS-4.exe" (',
    '  start "" "%~dp0KORPUS-4.exe"',
    '  exit /b 0',
    ')',
    'call "%~dp0УСТАНОВИТЬ_KORPUS4_EXE.bat"',
    '',
  ].join('\r\n');
}

export function generateReadmeTxt(): string {
  return [
    'КОРПУС-4 — Версия для Windows (офлайн)',
    '======================================',
    '',
    'Как получить и запустить KORPUS-4.exe:',
    '1. Распакуйте весь архив в любую папку (например, C:\\Games\\KORPUS-4).',
    '2. Запустите файл «УСТАНОВИТЬ_KORPUS4_EXE.bat».',
    '3. Через 1–2 секунды рядом появится готовый исполняемый файл KORPUS-4.exe',
    '   и игра автоматически откроется в отдельном окне без рамок браузера.',
    '4. В дальнейшем запускайте игру напрямую через KORPUS-4.exe',
    '   (можно вынести ярлык на Рабочий стол).',
    '',
    'Особенности сборки:',
    '- Работает полностью офлайн, ничего дополнительно устанавливать не нужно.',
    '- Внутри этой Windows-версии вкладка «Windows EXE» в главном меню скрыта.',
    '- Не удаляйте папку «app» рядом с KORPUS-4.exe — в ней хранятся ресурсы игры.',
    '',
  ].join('\r\n');
}

function collectDistFiles(distDir: string): Array<{ relPath: string; fullPath: string }> {
  const baseResolved = path.resolve(distDir);
  const baseWithSep = baseResolved.endsWith(path.sep) ? baseResolved : `${baseResolved}${path.sep}`;
  const results: Array<{ relPath: string; fullPath: string }> = [];

  const walk = (currentDir: string) => {
    const dirEntries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const dirent of dirEntries) {
      if (dirent.isSymbolicLink()) continue;
      const fullPath = path.resolve(currentDir, dirent.name);
      if (!fullPath.startsWith(baseWithSep)) continue;
      if (dirent.isDirectory()) {
        walk(fullPath);
      } else if (dirent.isFile()) {
        const relPath = path.relative(baseResolved, fullPath).replace(/\\/g, '/');
        results.push({ relPath, fullPath });
      }
    }
  };

  walk(baseResolved);
  results.sort((a, b) => a.relPath.localeCompare(b.relPath));
  return results;
}

/**
 * Packages the compiled production `dist/` build plus the Windows native `.exe` builder & launcher
 * into a self-contained ZIP archive (`KORPUS-4-Windows.zip`).
 */
export function buildWindowsGameZip(distDir: string): Buffer {
  const resolvedDist = path.resolve(distDir);
  const indexFile = path.join(resolvedDist, 'index.html');
  if (!fs.existsSync(indexFile)) {
    throw new Error('Production build dist/index.html not found');
  }

  const rootFolder = 'KORPUS-4-Windows';
  const entries: ZipEntry[] = [
    {
      name: `${rootFolder}/УСТАНОВИТЬ_KORPUS4_EXE.bat`,
      data: Buffer.from(generateBuildExeBat(), 'utf8'),
    },
    {
      name: `${rootFolder}/ЗАПУСТИТЬ_ИГРУ.bat`,
      data: Buffer.from(generateQuickLaunchBat(), 'utf8'),
    },
    {
      name: `${rootFolder}/ИНСТРУКЦИЯ.txt`,
      data: Buffer.from(generateReadmeTxt(), 'utf8'),
    },
    {
      name: `${rootFolder}/src/Korpus4Launcher.cs`,
      data: Buffer.from(generateLauncherCSharpSource(), 'utf8'),
    },
  ];

  const distFiles = collectDistFiles(resolvedDist);
  for (const file of distFiles) {
    let data = fs.readFileSync(file.fullPath);
    if (file.relPath === 'index.html') {
      const html = data.toString('utf8');
      data = Buffer.from(injectDesktopBuildFlag(html), 'utf8');
    }
    entries.push({
      name: `${rootFolder}/app/${file.relPath}`,
      data,
    });
  }

  return buildZipArchive(entries);
}
