; Unsigned NSIS script for RL center.
; This file has not been compiled or installed on Windows.
; It must not be described as a tested installer until that happens.
; It does not reference or modify an RL Career Hub installation.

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
