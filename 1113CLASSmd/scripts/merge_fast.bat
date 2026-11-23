@echo off
setlocal DisableDelayedExpansion
if "%~2"=="" (echo Usage: %~nx0 file1.txt file2.txt 1>&2 & exit /b 1)
if not exist "%~1" (echo File not found: %~1 1>&2 & exit /b 1)
if not exist "%~2" (echo File not found: %~2 1>&2 & exit /b 1)
set "MERGE_FILE1=%~f1"
set "MERGE_FILE2=%~f2"

powershell.exe -NoProfile -NonInteractive -Command ^
  "$a=$null; $b=$null; try { $a=[IO.File]::OpenText($env:MERGE_FILE1); $b=[IO.File]::OpenText($env:MERGE_FILE2); while ($true) { $x=$a.ReadLine(); $y=$b.ReadLine(); if ($null -eq $x -and $null -eq $y) { break }; if ($null -ne $x) { [Console]::WriteLine($x) }; if ($null -ne $y) { [Console]::WriteLine($y) } } } finally { if ($a) { $a.Dispose() }; if ($b) { $b.Dispose() } }"
exit /b %errorlevel%
