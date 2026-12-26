Unicode true
RequestExecutionLevel user
ManifestDPIAware true
Name "Notation Labs Setup"
OutFile "${OUTPUT_FILE}"
SetCompressor /SOLID lzma
VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey "ProductName" "Notation Labs"
VIAddVersionKey "ProductVersion" "${APP_VERSION}"
VIAddVersionKey "FileDescription" "Notation Labs Setup"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "LegalCopyright" "notation.LABS contributors"

!include "LogicLib.nsh"
!include "FileFunc.nsh"
!include "${__FILEDIR__}\webview2.nsh"
!define APP_KEY "Software\${ELECTRON_GUID}"
!define NATIVE_UNINSTALL "Software\Microsoft\Windows\CurrentVersion\Uninstall\${ELECTRON_GUID}"
!define PREVIOUS_NATIVE_UNINSTALL "Software\Microsoft\Windows\CurrentVersion\Uninstall\NotationLabsTauri"

Page instfiles

Section
  !insertmacro EnsureWebView2
  SetRegView 64
  ReadRegStr $INSTDIR HKCU "${APP_KEY}" "InstallLocation"
  ${If} $INSTDIR == ""
    SetRegView 32
    ReadRegStr $INSTDIR HKCU "${APP_KEY}" "InstallLocation"
  ${EndIf}
  StrCpy $3 0
  ${If} $INSTDIR == ""
    ${GetParameters} $1
    ClearErrors
    ${GetOptions} $1 "/UPDATE" $2
    ${IfNot} ${Errors}
      Goto failed
    ${EndIf}
    SetRegView 64
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Notation Labs"
    IfFileExists "$INSTDIR\Notation Labs.exe" failed
    CreateDirectory "$INSTDIR"
    StrCpy $3 1
  ${EndIf}

  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File /oname=notation-labs-update.exe "${NATIVE_FILE}"
  ClearErrors
  ExecWait '"$PLUGINSDIR\notation-labs-update.exe" --install-windows-successor "$INSTDIR"' $0
  ${If} ${Errors}
  ${OrIf} $0 != 0
    Goto failed
  ${EndIf}
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall Notation Labs.exe"
  WriteRegStr HKCU "${APP_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${NATIVE_UNINSTALL}" "DisplayName" "Notation Labs"
  WriteRegStr HKCU "${NATIVE_UNINSTALL}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${NATIVE_UNINSTALL}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${NATIVE_UNINSTALL}" "UninstallString" '"$INSTDIR\Uninstall Notation Labs.exe"'
  WriteRegStr HKCU "${NATIVE_UNINSTALL}" "QuietUninstallString" '"$INSTDIR\Uninstall Notation Labs.exe" /S'
  ReadRegStr $1 HKCU "${PREVIOUS_NATIVE_UNINSTALL}" "UninstallString"
  ${If} $1 == '"$INSTDIR\Uninstall Notation Labs.exe"'
    DeleteRegKey HKCU "${PREVIOUS_NATIVE_UNINSTALL}"
  ${EndIf}
  ${If} $3 == 1
    CreateShortcut "$SMPROGRAMS\Notation Labs.lnk" "$INSTDIR\Notation Labs.exe"
  ${EndIf}
  SetOutPath "$INSTDIR"
  Exec '"$INSTDIR\Notation Labs.exe"'
  SetErrorLevel 0
  Goto done

  failed:
    SetErrorLevel 1
    MessageBox MB_OK|MB_ICONSTOP "Notation Labs could not install the update. Close the app and try again." /SD IDOK
    Abort
  done:
SectionEnd

Section "Uninstall"
  SetRegView 64
  ReadRegStr $1 HKCU "${APP_KEY}" "InstallLocation"
  ${If} $1 != $INSTDIR
    SetRegView 32
  ${EndIf}
  Delete "$INSTDIR\Notation Labs.exe"
  ${If} ${FileExists} "$INSTDIR\Notation Labs.exe"
    SetErrorLevel 1
    MessageBox MB_OK|MB_ICONSTOP "Close Notation Labs, then run the uninstaller again." /SD IDOK
    Abort
  ${EndIf}
  Delete "$INSTDIR\Uninstall Notation Labs.exe"
  Delete "$SMPROGRAMS\Notation Labs.lnk"
  DeleteRegKey HKCU "${APP_KEY}"
  DeleteRegKey HKCU "${NATIVE_UNINSTALL}"
  RMDir "$INSTDIR"
SectionEnd
