---
name: "SenFish — Gaal Atlantique"
description: "Système de design lumineux et éditorial pour SenFish, harmonisé avec la pirogue sénégalaise gaal.webp (bleu céruléen, vert émeraude, jaune safran, rouge vermillon sur brume marine claire)."
---

## Overview

L'identité visuelle de **SenFish** puise directement ses couleurs et ses repères graphiques dans la photo décorative officielle **`/images/gaal.webp`** (pirogue traditionnelle sénégalaise *gaal* peinte à la main devant un ciel bleu-ardoise lumineux et une mer calme).

- **Ambiance** : lumineuse, claire, épurée et lisible en plein soleil comme en salle de commandement — sans tableaux de bord sombres surchargés.
- **Média décoratif officiel** : `/images/gaal.webp` intégré comme visuel d'accueil (Connexion/Admin), bandeau éditorial (Vérification QR publique, en-tête Pêcheur) et fin liseré multicolore inspiré des bandes peintes de la proue (`#0A6EA8` · `#0D7A43` · `#D99B0C` · `#C42B2B`).
- **Structure** : surfaces claires minérales, bordures fines `1px`, rayons techniques `4px` et chiffres opérationnels en `tabular-nums`.

## Colors (Palette extraite de `gaal.webp`)

```yaml
colors:
  primary: "#0A6EA8"          # Bleu céruléen de la proue de la pirogue
  primary-deep: "#084C75"     # Profondeur atlantique (navigation active, titres forts)
  primary-container: "#E1F0F9"
  on-primary: "#FFFFFF"
  on-primary-container: "#063654"

  secondary: "#D99B0C"        # Jaune safran des drapeaux et étoiles
  secondary-text: "#6E4B00"   # Contraste AA/AAA sur fond clair
  secondary-container: "#FEF5D6"
  on-secondary: "#171C22"

  success: "#0D7A43"          # Vert émeraude des motifs sénégalais
  success-container: "#E1F5EB"
  on-success: "#FFFFFF"
  on-success-container: "#084F2B"

  danger: "#C42B2B"           # Rouge vermillon des drapeaux (SOS, rupture froid, AMP)
  danger-container: "#FCE8E8"
  on-danger: "#FFFFFF"
  on-danger-container: "#7A1616"

  warning: "#B45309"          # Vigilance intermédiaire (houle, silence balise)
  warning-container: "#FEF3C7"
  on-warning-container: "#6E3A04"

  info: "#0E7490"
  info-container: "#DFF4F9"
  on-info-container: "#0A4A5C"

  light:
    background: "#F5F7FB"            # Brume ciel lumineuse
    surface: "#F5F7FB"
    surface-bright: "#FFFFFF"
    surface-container-low: "#EEF2F7" # Gris-bleu pâle
    surface-container: "#E5EAF2"
    surface-container-high: "#DCE3EE"
    on-background: "#171C22"         # Encre noire profonde (motifs proue)
    on-surface: "#171C22"
    on-surface-variant: "#465161"
    outline: "#6E7B8F"
    outline-variant: "#CFD6E3"
```

## Typography

- **Titres & indicateurs** : `Space Grotesk` (`600` / `700`)
- **Texte & interface** : `Commissioner` (`400` / `500` / `600`)
- **Codes lots, GPS, températures, prix, logs** : `Space Mono` (`400` / `700`, `tabular-nums`)

## Layout & Décoration `gaal.webp`

1. **Barre utilitaire supérieure (`56px`)** : logo SenFish, liseré `gaal` (`3px` en bas de la barre : bleu `#0A6EA8`, vert `#0D7A43`, jaune `#D99B0C`, rouge `#C42B2B`), navigation claire par rôle et badge de statut temps réel.
2. **Utilisation de `/images/gaal.webp`** :
   - **Écran Connexion & Administration** : panneau décoratif plein cadre à côté du formulaire de connexion, avec voile dégradé `rgba(8, 76, 117, 0.55) → rgba(23, 28, 34, 0.72)` et accroche SenFish.
   - **Écran Vérification QR Publique (`/trace/:lotCode`)** : bandeau d'en-tête subtil avec `/images/gaal.webp` et voile clair/océan lisible, zéro PII.
   - **Écran Zones de pêche & Marché des prix** : bannière d'en-tête discrète côté pêcheur.
   - **Cartes, SOS & Traçabilité** : surfaces pures `#FFFFFF` / `#F5F7FB` et codes couleurs céruléen/émeraude/safran/vermillon pour ne jamais nuire à la lisibilité opérationnelle.

## Cartographie des 6 Écrans (Stitch `projects/4439944013841590030`)

1. **Cockpit carte maritime** (`1440×900`) — Carte Leaflet littoral Saint-Louis → Kafountine, 5 AMP, bande 6 NM, zones HSI, embarcations SSE, bandeau alertes live.
2. **Centre de crise SOS & pêche illégale** (`1440×900`, `AUTORITE_MARITIME` / `ADMIN`) — Alertes SOS (dernière position connue, `OUVERTE → ACQUITTEE → SECOURS_EN_COURS → RESOLUE | FAUSSE_ALERTE`) & enquêtes INN (`DETECTEE → EN_ENQUETE → CONFIRMEE_INFRACTION | FAUSSE_ALERTE`).
3. **Traçabilité & chaîne du froid** (`1440×900`, `INSPECTEUR_HALIEUTIQUE` / `PECHEUR`) — Lots `SNF-YYYYMMDD-XXXX`, frise machine à états immuable (`405`), courbe thermique Recharts (`+4 °C` frais / `-18 °C` surgelé), alertes rupture, upload MinIO.
4. **Vérification publique par QR code** (`390×844` mobile, `VISITEUR`) — Passeport produit public `/trace/:lotCode` garanti **zéro PII**, bandeau `gaal.webp`.
5. **Zones de pêche & marché des prix** (`1440×900`, `PECHEUR`) — Indice HSI `0..100` (6 espèces, SST, courants, chlorophylle-a, houle) + comparateur 7 débarcadères en FCFA/kg & prévision Holt-Winters 7j/14j.
6. **Connexion & administration** (`1440×900`, `ADMIN`) — Connexion / inscription pêcheur (`gaal.webp` décoratif), flotte (`PIROGUE`/`CHALUTIER`), balises IoT `HMAC-SHA256` (secret affiché 1 fois), seuils `config_thresholds`, journal `audit_logs` immuable.
