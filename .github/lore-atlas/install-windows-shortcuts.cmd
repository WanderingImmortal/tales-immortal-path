@echo off
setlocal DisableDelayedExpansion
if /i "%~1"=="launch" goto run
if /i "%~1"=="stop" goto run

set "LORE_ATLAS_SHORTCUT_TARGET=%~f0"
powershell.exe -NoProfile -NonInteractive -Command "$ErrorActionPreference = 'Stop'; $shell = New-Object -ComObject WScript.Shell; $desktop = [Environment]::GetFolderPath('DesktopDirectory'); if (-not $desktop) { throw 'Windows could not locate your Desktop folder.' }; foreach ($item in @(@{name='Lore Atlas'; mode='launch'}, @{name='Stop Lore Atlas'; mode='stop'})) { $shortcut = $shell.CreateShortcut((Join-Path $desktop ($item.name + '.lnk'))); $shortcut.TargetPath = $env:LORE_ATLAS_SHORTCUT_TARGET; $shortcut.Arguments = $item.mode; $shortcut.WorkingDirectory = Split-Path -LiteralPath $env:LORE_ATLAS_SHORTCUT_TARGET; $shortcut.WindowStyle = 7; $shortcut.Save() }"
if errorlevel 1 (
    echo Could not create the Lore Atlas shortcuts. Check the error above and try again.
) else (
    echo Installed Lore Atlas and Stop Lore Atlas on your desktop.
)
pause
exit /b

:run
node.exe -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 goto missing_node
node.exe "%~dp0launcher.mjs" "%~1"
if errorlevel 1 goto launcher_failed
exit /b 0

:missing_node
powershell.exe -NoProfile -NonInteractive -Command "Add-Type -AssemblyName System.Windows.Forms; [void][System.Windows.Forms.MessageBox]::Show('Install Node.js 24 or newer from nodejs.org and make sure the installer adds Node.js to PATH. Sign out and back in if the shortcut still cannot find Node.js.', 'Wandering Immortal Lore Atlas', 'OK', 'Error')"
if not errorlevel 1 exit /b 1
echo Lore Atlas requires Node.js 24 or newer on PATH. Install it from nodejs.org, then try again.
pause
exit /b 1

:launcher_failed
echo The Lore Atlas launcher could not finish. Read the error above, then try again.
pause
exit /b 1
