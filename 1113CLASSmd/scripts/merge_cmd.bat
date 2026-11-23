@echo off
setlocal DisableDelayedExpansion
if "%~2"=="" (echo Usage: %~nx0 file1.txt file2.txt 1>&2 & exit /b 1)
if not exist "%~1" (echo File not found: %~1 1>&2 & exit /b 1)
if not exist "%~2" (echo File not found: %~2 1>&2 & exit /b 1)
set "F1=%~f1"
set "F2=%~f2"
setlocal EnableDelayedExpansion

for /f %%N in ('find /v /c "" ^< "!F1!"') do set "N1=%%N"
for /f %%N in ('find /v /c "" ^< "!F2!"') do set "N2=%%N"
set "MAX=!N1!"
if !N2! GTR !N1! set "MAX=!N2!"

9<"!F1!" 8<"!F2!" (
    for /l %%I in (1,1,!MAX!) do (
        if %%I LEQ !N1! (
            set "LINE="
            <&9 set /p "LINE="
            echo(!LINE!
        )
        if %%I LEQ !N2! (
            set "LINE="
            <&8 set /p "LINE="
            echo(!LINE!
        )
    )
)
exit /b 0
