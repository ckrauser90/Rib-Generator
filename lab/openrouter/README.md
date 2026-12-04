# Konturlabor

Die Testseite ermittelt beim Laden eines Gefäßfotos die Arbeitskante im Browser. „Andere Seite“ wechselt die Gefäßwand. Im Profi-Modus lassen sich einzelne Abschnitte anpassen. „Passt, weiter“ bestätigt das Profil für diesen Versuch.

Die Erkennung passt Geraden und Bögen an das Wandprofil an. Kurze Übergangskurven verbinden benachbarte Abschnitte mit passenden Tangenten. Bei ausgeprägten Richtungswechseln zwischen zwei Flanken bleibt die Spitze erhalten. Ein Farbwechsel im Gefäßinneren kann die Korrektur eines kleinen nach außen gerichteten Ausschlags stützen, wenn die Wand oberhalb und unterhalb gut zusammenpasst.

## Bereitstellen

Im Repository-Stamm mit installierten Projektabhängigkeiten und angemeldetem Cloudflare-Konto:

```sh
npx wrangler deploy --config lab/openrouter/wrangler.jsonc
```

Der Worker heißt rib-kontur-labor. Die Testoberfläche läuft ohne Testpasswort und arbeitet lokal. Der separate API-Endpunkt aus dem OpenRouter-Versuch ist weiterhin durch seine Secrets geschützt.
