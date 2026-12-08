:mix
setlocal
set /a sum=0
for %%s in (%~1) do set /a sum+=%%s*%~2
if %sum% gtr 1 (
    call :clamp %sum%
    exit /b
)
set /a y=sum/2
endlocal & set result=%y%
exit /b
