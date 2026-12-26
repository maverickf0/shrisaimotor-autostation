$WshShell = New-Object -ComObject WScript.Shell
$DesktopPath = "C:\Users\MANAV\OneDrive\Desktop"

# Clean up older shortcut names if present
$OldShortcuts = @("AutoParts PriceMaster.lnk", "Srisaimotor.lnk")
foreach ($old in $OldShortcuts) {
    $p = Join-Path $DesktopPath $old
    if (Test-Path $p) {
        Remove-Item -Path $p -Force
    }
}

$ShortcutPath = Join-Path $DesktopPath "Shrisaimotor.lnk"
$Shortcut = $WshShell.CreateShortcut($ShortcutPath)

# Point directly to the native Electron executable with app directory argument
$ElectronExe = "C:\Users\MANAV\OneDrive\Desktop\priceChart\node_modules\electron\dist\electron.exe"
$AppDir = "C:\Users\MANAV\OneDrive\Desktop\priceChart"

if (Test-Path $ElectronExe) {
    $Shortcut.TargetPath = $ElectronExe
    $Shortcut.Arguments = """$AppDir"""
} else {
    $Shortcut.TargetPath = "$AppDir\Launch-Desktop-App.bat"
}

$Shortcut.WorkingDirectory = $AppDir
$Shortcut.Description = "Shrisaimotor AutoStation - Shop Operating System"

# Custom high-resolution icon
$IconPath = "$AppDir\assets\icon_v2.ico"
if (Test-Path $IconPath) {
    $Shortcut.IconLocation = "$IconPath,0"
}
$Shortcut.Save()

Write-Output "Direct Desktop Shortcut created: $(Test-Path $ShortcutPath)"
