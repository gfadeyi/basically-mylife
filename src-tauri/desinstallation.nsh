; Désinstallation : retire l'entrée « Lancer avec Windows » (sinon Windows chercherait un exe disparu à chaque session).
!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Basically myLife"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Basically myLife"
!macroend
