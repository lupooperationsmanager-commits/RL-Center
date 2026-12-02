; This script is not the development beta installer.
; The Windows workflow compiles the beta with electron-builder NSIS:
; apps/desktop/electron-builder.yml produces RL-center-beta-setup.exe.
; That installer does not reference or modify an RL Career Hub installation.
; Uninstall does not delete %APPDATA%\RL center, where saves live.

!define PRODUCT_NAME "RL center"
!define APP_ID "com.rlcenter.app"
OutFile "RL-center-setup-unsigned.exe"
InstallDir "$LOCALAPPDATA\RL center"
RequestExecutionLevel user

Page directory
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Section "Install"
  SetOutPath "$INSTDIR"
  File /r "..\apps\desktop\dist\*.*"
  File /r "..\apps\desktop\dist-electron\*.*"
  CreateShortcut "$SMPROGRAMS\RL center.lnk" "$INSTDIR\RL center.exe"
  CreateShortcut "$DESKTOP\RL center.lnk" "$INSTDIR\RL center.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_ID}" "DisplayName" "${PRODUCT_NAME}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_ID}" "UninstallString" "$INSTDIR\Uninstall.exe"
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_ID}" "NoModify" 1
SectionEnd

Section "Uninstall"
  Delete "$SMPROGRAMS\RL center.lnk"
  Delete "$DESKTOP\RL center.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_ID}"
SectionEnd
