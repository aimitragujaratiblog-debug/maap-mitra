# માપ મિત્ર (Maap Mitra)

મોબાઇલ કેમેરાથી કોઈ પણ વસ્તુની **લંબાઈ, ઘેરાવો અને ક્ષેત્રફળ** માપવાની વેબસાઇટ.

## બે રીત
1. **કેમેરાથી માપો (AR)**: Android + Chrome + "Google Play Services for AR" જોઈએ.
   સપાટી પર ગોળ નિશાન દેખાય, ＋ દબાવી બિંદુ મૂકો. 3 કે વધુ બિંદુ હોય તો "આકાર બંધ" કરી ક્ષેત્રફળ મળે.
2. **ફોટાથી માપો**: ફોટામાં ATM કાર્ડ કે A4 કાગળ મૂકો, તેના બે છેડા ટેપ કરો, પછી વસ્તુ માપો. બધા ફોનમાં ચાલે.

## સુવિધા
- એકમ: મિમી, સેમી, મીટર, ઇંચ, ફૂટ, ફૂટ-ઇંચ / ચો.સેમી, ચો.મીટર, ચો.ફૂટ, વાર
- માપ સાચવવા (ફોનમાં જ, login વગર), નામ બદલવું, શેર કરવું
- ગુજરાતી / English
- ફોનમાં app ની જેમ install (PWA), offline પણ ચાલે

## ફાઇલો
| ફાઇલ | કામ |
|---|---|
| `index.html`, `css/style.css` | પેજ અને ડિઝાઇન |
| `js/app.js` | બધી સ્ક્રીન અને બટન |
| `js/ar.js` | લાઇવ કેમેરા (WebXR) માપ |
| `js/photo.js` | ફોટા + રેફરન્સથી માપ |
| `js/geometry.js`, `js/units.js` | ગણિત અને એકમ |
| `js/storage.js`, `js/diagram.js` | સાચવવું અને આકૃતિ |
| `js/i18n.js` | ગુજરાતી/English લખાણ |
| `lib/three.min.js` | 3D માટે Three.js |
| `sw.js`, `manifest.webmanifest` | PWA |

## ચલાવવા માટે
કેમેરા માટે **https** જરૂરી છે, એટલે GitHub Pages કે Netlify (બંને મફત) પર મૂકો.
નવું version મૂકો ત્યારે `sw.js` માં `CACHE` નું નામ બદલો (`maap-mitra-v2`...).

## 📲 Android App (APK)
- ડાઉનલોડ: https://aimitragujaratiblog-debug.github.io/maap-mitra/download/maap-mitra.apk
- `android/` ફોલ્ડરમાં Trusted Web Activity (TWA) app છે: વેબસાઇટ Chrome ની અંદર app ની જેમ ખૂલે, એટલે AR કેમેરા પણ ચાલે.
  (સાદી WebView app માં AR નથી ચાલતું.)
- વેબસાઇટમાં ફેરફાર કરો તો **નવી APK બનાવવાની જરૂર નથી**: app હંમેશાં નવી વેબસાઇટ જ ખોલે છે.
- APK ફરી બનાવવી હોય તો: `android/keystore.properties` (signing key ની માહિતી, GitHub પર **ન** મૂકવી) સાથે
  `cd android && ./gradlew assembleRelease`, પછી `app/build/outputs/apk/release/app-release.apk` ને `download/maap-mitra.apk` તરીકે મૂકો અને `versionCode` વધારો.
- ઉપરની URL પટ્ટી છુપાવવા: `aimitragujaratiblog-debug.github.io` નામની repository બનાવી તેમાં
  `android/assetlinks.json` ને `.well-known/assetlinks.json` તરીકે મૂકો.
