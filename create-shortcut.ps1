$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut("$env:USERPROFILE\Desktop\SadParts.lnk")
$Shortcut.TargetPath = "C:\Users\PC\Desktop\7 навыков +моя работа\sadparts\Run-SadParts.bat"
$Shortcut.WorkingDirectory = "C:\Users\PC\Desktop\7 навыков +моя работа\sadparts"
$Shortcut.Description = "Запуск приложения SadParts (Автозапчасти)"
$Shortcut.Save()
Write-Host "Ярлык создан на Рабочем столе"
