!define WEBVIEW2_CLIENT "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"

; The Edge Runtime uses the 32-bit HKLM registry view and HKCU.
!macro EnsureWebView2
  SetRegView 32
  ReadRegStr $R0 HKLM "${WEBVIEW2_CLIENT}" "pv"
  ${If} $R0 == ""
  ${OrIf} $R0 == "0.0.0.0"
    ReadRegStr $R0 HKCU "${WEBVIEW2_CLIENT}" "pv"
  ${EndIf}
  ${If} $R0 == ""
  ${OrIf} $R0 == "0.0.0.0"
    DetailPrint "Installing Microsoft Edge WebView2 Runtime"
    InitPluginsDir
    SetOutPath "$PLUGINSDIR"
    File /oname=MicrosoftEdgeWebView2Setup.exe "${WEBVIEW2_BOOTSTRAPPER}"
    ClearErrors
    ExecWait '"$PLUGINSDIR\MicrosoftEdgeWebView2Setup.exe" /silent /install' $R0
    ${If} ${Errors}
    ${OrIf} $R0 != 0
      SetErrorLevel 1
      MessageBox MB_OK|MB_ICONSTOP "Could not install Microsoft Edge WebView2 Runtime. Check your internet connection and try again." /SD IDOK
      Abort
    ${EndIf}
  ${EndIf}
!macroend
