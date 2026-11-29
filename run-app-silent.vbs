Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
appDir = "C:\Users\MANAV\OneDrive\Desktop\priceChart"
WshShell.CurrentDirectory = appDir

electronExe = appDir & "\node_modules\electron\dist\electron.exe"
If fso.FileExists(electronExe) Then
    WshShell.Run """" & electronExe & """ """ & appDir & """", 0, False
Else
    WshShell.Run "cmd /c npm run desktop", 0, False
End If
