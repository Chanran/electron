const { app, BrowserWindow } = require('electron');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

app
  .whenReady()
  .then(async () => {
    const window = new BrowserWindow({ show: false });
    await window.loadURL('data:text/html,<button>Accessibility test</button>');
    const before = app.accessibilitySupportEnabled;
    const handle = BigInt(`0x${Buffer.from(window.getNativeWindowHandle()).reverse().toString('hex')}`);
    const script = `
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class WindowMessage {
  [DllImport("user32.dll", SetLastError = true)]
  public static extern IntPtr SendMessageTimeout(IntPtr hwnd, uint msg,
    UIntPtr wParam, IntPtr lParam, uint flags, uint timeout, out UIntPtr result);
}
'@
$ErrorActionPreference = 'Stop'
# Hold the same session-local mutex that Electron checks for Narrator.
$reader = [Threading.Mutex]::new($false, 'NarratorRunning')
try {
  $result = [UIntPtr]::Zero
  $sent = [WindowMessage]::SendMessageTimeout([IntPtr]${handle}, 0x003D,
    [UIntPtr]::Zero, [IntPtr](-4), 2, 4000, [ref]$result)
  if ($sent -eq [IntPtr]::Zero) { throw 'Failed to send WM_GETOBJECT' }
} finally {
  $reader.Dispose()
}
`;
    await promisify(execFile)(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
      { timeout: 15_000, windowsHide: true }
    );
    console.log(JSON.stringify({ before, after: app.accessibilitySupportEnabled }));
    app.quit();
  })
  .catch((error) => {
    console.error(error);
    app.exit(1);
  });
