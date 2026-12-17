Unicode true
Name "RL center"
OutFile "RL-center-setup-unsigned.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\RL center"
SetCompressor /SOLID lzma
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
Section "Install"
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File /r "..\release\RL center\*"
  CreateShortcut "$SMPROGRAMS\RL center.lnk" "$INSTDIR\RL center.exe" "" "$INSTDIR\RL center.ico"
  CreateShortcut "$DESKTOP\RL center.lnk" "$INSTDIR\RL center.exe" "" "$INSTDIR\RL center.ico"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.rlcenter.app" "DisplayName" "RL center"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.rlcenter.app" "DisplayIcon" "$INSTDIR\RL center.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.rlcenter.app" "UninstallString" '$\"$INSTDIR\Uninstall.exe$\"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.rlcenter.app" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.rlcenter.app" "NoRepair" 1
SectionEnd
Section "Uninstall"
  SetShellVarContext current
  StrCmp $INSTDIR "$LOCALAPPDATA\Programs\RL center" +2
  Abort
  Delete "$SMPROGRAMS\RL center.lnk"
  Delete "$DESKTOP\RL center.lnk"
  !include "remove-package.nsh"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.rlcenter.app"
SectionEnd
