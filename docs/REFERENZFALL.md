# Referenzfall für Werkzeugmaße

Ausgangsstand ist `864801f`. Im einfachen Ablauf die Datei `tests/fixtures/segmentation/real/10_Tasse_h71.jpeg` laden. Die rechte Seite mit automatischem Start und Ende sowie 71 mm gebrannte Höhe wählen. Bei 12 % Schwindung beträgt die Nasshöhe des ganzen Gefäßes 80,68 mm. Einstellungen sind 65 mm Breite, 4,2 mm Dicke, Fase 68, Glättung 10, Druckoptimierung 40 und Formverstärkung 1.

| Größe in mm | Anzeige vorher | STL vorher | STL nach Maßkorrektur |
|---|---:|---:|---:|
| Breite (X) | 65,0 | 72,304 | 64,948 |
| Dicke (Y) | 4,2 | 7,354 | 4,200 |
| Höhe (Z) | 80,7 | 87,687 | 69,356 |

Die Höhe der Schiene entspricht dem automatisch gewählten Ausschnitt. Die STL steht mit der schmalen Seite unten. Der Dateiname nennt Höhe, Breite und Dicke in dieser Reihenfolge.

## Messung wiederholen

Den lokalen statischen Build mit `npm run build:cloudflare` erzeugen und mit `npx wrangler dev --local --port 3006` starten. In einem zweiten Terminal im selben Checkout ausführen:

```sh
node scripts/check-reference-cup.cjs http://127.0.0.1:3006
```

Der Test lädt das Foto über die Oberfläche, wertet alle Dreiecke der heruntergeladenen STL aus und vergleicht die Maße mit Anzeige und Dateiname. Für das Netz der Referenztasse prüft er, ob jede Kante zu genau zwei Dreiecken gehört. Der optionale zweite Parameter legt den Zielordner für die Vergleichsdatei fest. Mit dem in Codex Cloud installierten Chromium gilt `PW_CHROMIUM_PATH=/usr/bin/chromium`.

## Fotoreferenzen für die Kantenfreigabe

- Gerade Wand links an `real/11_Tasse_h63.jpeg`.
- Gerundete Schulter rechts an `real/10_Tasse_h71.jpeg`.
- Mittlere Rille rechts an `bubble/tasse-1.jpg`. Die gebrannte Gesamthöhe ist offen.
- Einfache Schale mit Schatten an `real/03_Schale_h40.jpeg`.

Die Pfade beziehen sich auf `tests/fixtures/segmentation/`. Für die Bildbeurteilung wird das gebrannte Maß mit 0 % Schwindung verwendet. Für die Rillentasse wurde ausschließlich für den Bildvergleich eine vorläufige Referenzhöhe von 71 mm eingesetzt. Die endgültige Toleranz für Lage und Tiefe der Rille wird nach Rückmeldung zum Original festgelegt.

[Vergrößerte Ausschnitte am Originalfoto ansehen](referenzen/Konturvergleich.png)

Die zweite Spalte zeigt das seitliche Profil der MediaPipe-Erkennung mit der bestehenden Subpixel-Aufbereitung. Die dritte Spalte zeigt die auf die Bildkoordinaten zurückgerechnete Arbeitskante bei Glättung 10, Druckoptimierung 40 und Formverstärkung 1. Innerhalb jedes Ausschnitts wurden beide Linien zeilenweise auf gleichen Foto-Y-Koordinaten verglichen.

| Ausschnitt | Messwert vor einer Änderung der Glättung |
|---|---|
| A · Gerade Wand | RMS-Abstand zur jeweils angepassten Geraden 0,035 mm erkannt und 0,028 mm am Werkzeugprofil |
| B · Schulter | Größter horizontaler Versatz der Arbeitskante zur erkannten Kante 0,077 mm |
| C · Rille | Größter horizontaler Versatz 1,87 Bildpixel bei 1500 × 2000 Pixeln |

Diese Zahlen messen die Wirkung der Aufbereitung. Für die Abnahme sind die am Foto freigegebene Sollkante, die gebrannte Höhe der gerillten Tasse sowie die zulässigen Abweichungen für Schulter und Rille offen.
