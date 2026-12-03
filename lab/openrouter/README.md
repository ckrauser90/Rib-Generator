# KI-Konturtest

Separater Cloudflare Worker für einen Bildvergleich. Bei der Beispieltasse und bei eigenen Fotos ermittelt MediaPipe die Maske ab der Bildmitte. Die Profilberechnung und die Seitenwahl verwenden die Funktionen des Generators. Ein Tipp ins Gefäß setzt den Erkennungspunkt neu. „Andere Seite“ wechselt die Arbeitskante. „Einmal mit KI prüfen“ sendet das verkleinerte JPEG mit eingezeichneter Kante und deren Punktkoordinaten an OpenRouter. Das Modell kann begründete gerade Ersatzabschnitte vorschlagen. Die gelbe Überlagerung lässt sich ausblenden.

## Bereitstellen

Im Repository-Stamm mit installiertem Projektpaket und einem angemeldeten Cloudflare-Konto ausführen:

```sh
npx wrangler deploy --config lab/openrouter/wrangler.jsonc
npx wrangler secret put OPENROUTER_API_KEY --config lab/openrouter/wrangler.jsonc
npx wrangler secret put TEST_PASSWORD --config lab/openrouter/wrangler.jsonc
```

Die beiden Werte auf Nachfrage eingeben. Alternativ im Dashboard unter Workers & Pages → rib-kontur-labor → Settings → Variables and Secrets jeweils als **Secret** hinzufügen. TEST_PASSWORD ist ein eigenes langes Testpasswort für die Seite. OPENROUTER_API_KEY ist der auf openrouter.ai angelegte Schlüssel. Ein eigenes Ausgabenlimit am OpenRouter-Schlüssel begrenzt das Testbudget. Ohne beide Secrets meldet die API „Dem Testworker fehlen die Secrets“.

Die von Wrangler ausgegebene Worker-Adresse öffnet direkt die Testseite. Ein Klick erzeugt höchstens eine Anfrage ohne automatische Wiederholung. Anbieter und Modell werden in wrangler.jsonc festgelegt. Die Oberfläche zeigt den zurückgemeldeten Betrag aus usage.cost in USD. Fehlt der Betrag, bleibt er als unbekannt gekennzeichnet.

Zum Beenden den Worker rib-kontur-labor im Cloudflare-Konto löschen und den Testschlüssel bei OpenRouter widerrufen. Der Versuch ist vollständig in diesem Ordner enthalten.
