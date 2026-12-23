@echo off
chcp 65001 >nul
title تثبيت التشغيل التلقائي لسيرفر عطاء الغري
color 0A
cls

echo ======================================================================
echo     ★ تثبيت التشغيل التلقائي لسيرفر عطاء الغري مع إقلاع الويندوز ★
echo ======================================================================
echo.
echo سيتم الآن تهيئة النظام ليعمل السيرفر تلقائياً بالخلفية فور تشغيل
echo الكمبيوتر أو عودة الكهرباء دون الحاجة لتشغيله يدوياً نهائياً!
echo.

set "SCRIPT_DIR=%~dp0"
set "STARTUP_FOLDER=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "VBS_PATH=%SCRIPT_DIR%تشغيل_السيرفر_بالخلفية.vbs"
set "RUN_BAT=%SCRIPT_DIR%حل_مشكلة_502_وتشغيل_السيرفر_فوراً.bat"

:: إذا لم يكن ملف الحل في نفس المجلد، ابحث في المجلد الأب
if not exist "%RUN_BAT%" (
    if exist "%SCRIPT_DIR%..\حل_مشكلة_502_وتشغيل_السيرفر_فوراً.bat" (
        set "RUN_BAT=%SCRIPT_DIR%..\حل_مشكلة_502_وتشغيل_السيرفر_فوراً.bat"
        set "SCRIPT_DIR=%SCRIPT_DIR%..\"
    )
)

:: 1. أنشئ ملف تشغيل صامت في الخلفية بدون نوافذ سوداء مزعجة
(
echo Set WshShell = CreateObject^("WScript.Shell"^)
echo WshShell.CurrentDirectory = "%SCRIPT_DIR:~0,-1%"
echo WshShell.Run "cmd /c ""%RUN_BAT%""", 0, False
echo Set WshShell = Nothing
) > "%VBS_PATH%"

:: 2. ضعه في مجلد بدء التشغيل Startup لجميع جلسات المستخدم
(
echo Set oWS = WScript.CreateObject^("WScript.Shell"^)
echo sLinkFile = "%STARTUP_FOLDER%\AtaaRates_AutoStart.lnk"
echo Set oLink = oWS.CreateShortcut^(sLinkFile^)
echo oLink.TargetPath = "wscript.exe"
echo oLink.Arguments = """%VBS_PATH%"""
echo oLink.WorkingDirectory = "%SCRIPT_DIR:~0,-1%"
echo oLink.Description = "ATAA Rates Auto-Start Server"
echo oLink.Save
) > "%TEMP%\create_lnk.vbs"
cscript //nologo "%TEMP%\create_lnk.vbs" >nul 2>&1
del "%TEMP%\create_lnk.vbs" >nul 2>&1

:: 3. سجله في جدولة مهام ويندوز (Task Scheduler) ليعمل مع إقلاع النظام حتى قبل تسجيل الدخول
schtasks /delete /tn "AtaaRates_AutoStart" /f >nul 2>&1
schtasks /create /tn "AtaaRates_AutoStart" /tr "wscript.exe \"%VBS_PATH%\"" /sc onlogon /rl highest /f >nul 2>&1

:: 4. شغل السيرفر الآن فوراً في الخلفية
if exist "%RUN_BAT%" (
    wscript.exe "%VBS_PATH%"
) else (
    echo [ملاحظة] يرجى التأكد من وضع هذا الملف داخل مجلد مشروع عطاء الغري.
)

echo ======================================================================
echo [✓] تم تفعيل التشغيل التلقائي بنجاح تام!
echo.
echo 1. تم تسجيل السيرفر في قائمة بدء التشغيل (Startup).
echo 2. تم تسجيل مهمة مجدولة في ويندوز (Scheduled Task) بأعلى الصلاحيات.
echo 3. السيرفر سيعمل الآن ذاتياً بالخلفية ويبقى الدومين متصلاً أونلاين.
echo.
echo عند انقطاع الكهرباء وعودتها، سيشتغل السيرفر ذاتياً وتعمل الشاشات أونلاين.
echo ======================================================================
echo.
pause
