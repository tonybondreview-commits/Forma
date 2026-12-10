# Forma

Webapp per dieta, allenamento e progressi: https://tonybondreview-commits.github.io/Forma/

## App iPhone con Salute (`ios-app/`)

App Expo che mostra la webapp e legge da Salute passi, calorie attive, distanza, sonno e peso ogni volta che si apre.

**Compilare:** GitHub → Actions → "Compila app iPhone" → Run workflow. Alla fine scarica l'artefatto `Forma-ipa` (zip con `Forma.ipa`).
In alternativa collega il repo a Codemagic: usa `codemagic.yaml`.

**Installare:** apri `Forma.ipa` con Sideloadly (Windows/Mac) o AltStore/SideStore, con il tuo Apple ID. Con un Apple ID gratuito l'app va rinnovata ogni 7 giorni.
