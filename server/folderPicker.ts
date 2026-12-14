import { spawn } from 'node:child_process';

/**
 * Opens the native Windows "Select folder" dialog (the modern IFileOpenDialog,
 * not the old tree view) on the user's desktop and resolves with the chosen
 * absolute path, or null if they cancel.
 *
 * Browsers cannot reveal real folder paths, so the local server does this on
 * the page's behalf. Windows only.
 */

// C# interop for IFileOpenDialog with FOS_PICKFOLDERS. Method order must match
// the COM vtable (IModalWindow -> IFileDialog), at least up to GetResult.
const CSHARP = `
using System;
using System.Runtime.InteropServices;

public static class ForgeFolderPicker {
  [ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")] class FileOpenDialogRCW {}

  [ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IFileOpenDialog {
    [PreserveSig] int Show(IntPtr parent);
    void SetFileTypes(uint cFileTypes, IntPtr rgFilterSpec);
    void SetFileTypeIndex(uint iFileType);
    void GetFileTypeIndex(out uint piFileType);
    void Advise(IntPtr pfde, out uint pdwCookie);
    void Unadvise(uint dwCookie);
    void SetOptions(uint fos);
    void GetOptions(out uint pfos);
    void SetDefaultFolder(IShellItem psi);
    void SetFolder(IShellItem psi);
    void GetFolder(out IShellItem ppsi);
    void GetCurrentSelection(out IShellItem ppsi);
    void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string pszName);
    void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string pszName);
    void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
    void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string pszText);
    void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string pszLabel);
    void GetResult(out IShellItem ppsi);
  }

  [ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IShellItem {
    void BindToHandler(IntPtr pbc, ref Guid bhid, ref Guid riid, out IntPtr ppv);
    void GetParent(out IShellItem ppsi);
    void GetDisplayName(uint sigdnName, [MarshalAs(UnmanagedType.LPWStr)] out string ppszName);
  }

  const uint FOS_PICKFOLDERS = 0x20, FOS_FORCEFILESYSTEM = 0x40, FOS_PATHMUSTEXIST = 0x800;
  const uint SIGDN_FILESYSPATH = 0x80058000;

  public static string Pick(IntPtr owner, string title) {
    var dlg = (IFileOpenDialog)new FileOpenDialogRCW();
    dlg.SetOptions(FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_PATHMUSTEXIST);
    dlg.SetTitle(title);
    dlg.SetOkButtonLabel("Select folder");
    if (dlg.Show(owner) != 0) return null; // cancelled
    IShellItem item;
    dlg.GetResult(out item);
    string path;
    item.GetDisplayName(SIGDN_FILESYSPATH, out path);
    return path;
  }
}
`;

// A tiny invisible top-most window owns the dialog so it opens in front of the
// browser instead of hiding behind it.
const POWERSHELL = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @'
${CSHARP}
'@
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.FormBorderStyle = 'None'
$owner.Opacity = 0
$owner.StartPosition = 'CenterScreen'
$owner.Width = 1; $owner.Height = 1
$owner.Show(); $owner.Activate()
try {
  $picked = [ForgeFolderPicker]::Pick($owner.Handle, 'Choose a project folder')
  if ($picked) { [Console]::Out.Write($picked) }
} finally { $owner.Close() }
`;

const TIMEOUT_MS = 5 * 60 * 1000;
let open = false;

export class PickerBusyError extends Error {}
export class PickerUnsupportedError extends Error {}

export function pickFolderNative(): Promise<string | null> {
  if (process.platform !== 'win32') return Promise.reject(new PickerUnsupportedError('The folder picker is only available on Windows'));
  if (open) return Promise.reject(new PickerBusyError('A folder dialog is already open'));
  open = true;

  return new Promise((resolve, reject) => {
    const encoded = Buffer.from(POWERSHELL, 'utf16le').toString('base64');
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded], {
      windowsHide: true,
    });
    let out = '';
    let err = '';
    child.stdout.setEncoding('utf8').on('data', d => { out += d; });
    child.stderr.setEncoding('utf8').on('data', d => { err += d; });

    const timer = setTimeout(() => child.kill(), TIMEOUT_MS);
    const done = () => { clearTimeout(timer); open = false; };

    child.on('error', e => { done(); reject(e); });
    child.on('close', code => {
      done();
      if (code !== 0) return reject(new Error(err.trim().split('\n')[0] || `Folder dialog exited with code ${code}`));
      resolve(out.trim() || null);
    });
  });
}
