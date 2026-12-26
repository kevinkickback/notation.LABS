Unicode true
RequestExecutionLevel user
ManifestDPIAware true
Name "Notation Labs Transition Setup"
OutFile "${OUTPUT_FILE}"
SetCompressor /SOLID lzma
ShowInstDetails show

!include "LogicLib.nsh"
!include "FileFunc.nsh"
!include "${__FILEDIR__}\webview2.nsh"

Page instfiles

Section
  !insertmacro EnsureWebView2
  SetRegView 64
  ReadRegStr $0 HKCU "Software\${ELECTRON_GUID}" "InstallLocation"
  ${If} $0 == ""
    SetRegView 32
    ReadRegStr $0 HKCU "Software\${ELECTRON_GUID}" "InstallLocation"
  ${EndIf}
  ${If} $0 == ""
    Goto failed
  ${EndIf}
  IfFileExists "$0\Notation Labs.exe" 0 failed

  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File /oname=notation-labs-transition.exe "${NATIVE_FILE}"
  ClearErrors
  ExecWait '"$PLUGINSDIR\notation-labs-transition.exe" --install-windows-transition "$0"' $1
  ${If} ${Errors}
  ${OrIf} $1 != 0
    Goto failed
  ${EndIf}
  SetErrorLevel 0
  ${GetParameters} $2
  ClearErrors
  ${GetOptions} $2 "--force-run" $3
  ${IfNot} ${Errors}
    SetOutPath "$0"
    Exec '"$0\Notation Labs.exe"'
  ${EndIf}
  Goto done

  failed:
    SetErrorLevel 1
    MessageBox MB_OK|MB_ICONSTOP "Notation Labs could not complete the transition. Your Electron installation and library remain available. Close the app and make sure the Electron bridge version is installed before retrying." /SD IDOK
    Abort
  done:
SectionEnd
