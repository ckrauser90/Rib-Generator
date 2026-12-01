# Rib-Generator vom aktuellen Stand bis zum ersten Verkauf

Arbeitsplan vom 1. Dezember 2026. Geprüfte Codebasis ist [`fix/iphone-guided-camera` bei `864801f`](https://github.com/ckrauser90/Rib-Generator/tree/864801f6905f374cbb28f6dd890e6241483c958d). Der Standardbranch `main` stand bei `823c908`. Ein Kästchen wird erst abgehakt, wenn das zugehörige Ergebnis vorliegt.

Zuerst werden Maße und Arbeitskante geprüft. Vor dem Trockentest folgen die automatische Linienverfeinerung und die punktgenaue Korrektur am Foto. Nach dem eigenen Trockentest folgen der erste Druck, der Versuch an der Scheibe und die Verkaufsprobe. Website und Domain schließen den Plan ab.

## 1. Einen Referenzfall festhalten · Entwicklung

- [ ] Vom geprüften Commit einen Arbeitsbranch ableiten. Vor dem Release dokumentieren, welcher Branch künftig veröffentlicht wird, und die veralteten Einstiegshinweise im Repo anpassen.
- [ ] Die [71-mm-Tasse](../tests/fixtures/segmentation/real/10_Tasse_h71.jpeg) für einen reproduzierbaren Versuch verwenden. Foto, gewählte Seite, Höhe, Schwindung und Einstellungen zusammen mit Vergleichs-STL und Commit festhalten. Ergänzend eine schlichte Schale und ein schwieriges Foto mit Schatten oder Rille wählen.
- [ ] Die vorhandenen Befehle `npm run test:unit`, `npm run test:e2e`, `npm run test:vision` und `npm run build:cloudflare` für die Ausgangsversion prüfen. Der letzte Befehl erzeugt einen lokalen Build.

**Schritt 1 ist abgeschlossen, wenn** sich ein Fehler mit demselben Foto und denselben Einstellungen vor und nach einer Änderung vergleichen lässt.

## 2. Die Größenangaben verlässlich machen · Entwicklung

- [ ] Gebrannte Gefäßhöhe, schwindungskorrigiertes Nassmaß und tatsächliche Werkzeugaußenmaße beschriften. Bei angenommenen 12 % Gesamtschwindung ergeben 71 mm / 0,88 eine Nasshöhe von 80,68 mm für das ganze Gefäß. Für einen Ausschnitt den Maßstab des ganzen Gefäßes beibehalten. Einen Ausschnitt von halber Höhe als Prüffall anlegen.
- [ ] Bei eingestellten 4,2 mm soll das fertige Werkzeug einschließlich Fasen 4,2 mm dick sein. Fase und Extrusion gemeinsam berechnen. Die Arbeitskante und die Grifflochgeometrie separat prüfen. Eine globale Skalierung des fertigen Werkzeugs würde auch beides verändern.
- [ ] Fertig-Ansicht und Dateiname auf die Außenmaße derselben finalen Geometrie stützen. In der bestehenden Exportausrichtung zeigt der Slicer Breite auf X, Dicke auf Y und Höhe auf Z.
- [ ] Den binären Download im Test unabhängig einlesen. Außenmaße müssen auf die angezeigte Dezimalstelle gerundet zu Ansicht und Dateiname passen. Varianten links/rechts, volle/gekürzte Kante, 0/12 % Schwindung und kleine/große Fase abdecken. Die Kontaktkante gesondert gegen das freigegebene Profil prüfen.

Die Stellen für diese Änderung sind [Extrusion und Export](../lib/rib-tool-geometry.ts), [Fertig-Ansicht](../app/components/easy/DoneStep.tsx), [Download](../app/page-handlers.ts), [Dateiname](../app/stl-file-name.ts), [STL-Test](../tests/stl-content.spec.ts) und [Easy-Flow-Test](../tests/easy-flow.spec.ts). Der Easy-Flow-Test erwartet derzeit einen festen Dateinamen aus den Einstellwerten.

## 3. Die erkannte Linie verfeinern · Entwicklung

Ziel ist eine ruhige Arbeitskante an der gedruckten Schiene. Eine gerade Becherwand soll glatt verlaufen, eine bewusst gedrehte Rille zwischen zwei Wölbungen soll sich im Werkzeug wiederfinden.

- [ ] Die bestehende Glättung zuerst an drei Referenzen beurteilen. Eine gerade Wand mit Pixelstufen, die gerundete Schulter der 71-mm-Tasse und eine [gerillte Tasse](../tests/fixtures/segmentation/bubble/tasse-1.jpg) wählen. Am Originalfoto gemeinsam festlegen, wo die Linie verlaufen soll. Bei einer schwer beurteilbaren Stelle die Referenz als unsicher kennzeichnen.
- [ ] Erkannte Kontur und geplante Arbeitskante auf dem vergrößerten Foto per Vorher-/Nachher-Umschalter vergleichen. Die bereits vorhandene Subpixel-Erkennung und den Kerbenschutz verwenden. Nur dort nachjustieren, wo die Beispielkurven sichtbare Fehler zeigen. Im einfachen Ablauf automatisch eine konservativ verfeinerte Linie vorschlagen.
- [ ] Mit bekannter Testkontur die drei Fälle getrennt messen. Auf der Geraden die Abweichung zur Sollgeraden vor und nach der Glättung vergleichen. An Schulter und Rille Position und Tiefe der markierten Merkmale prüfen. Zulässige Abweichungen für diese Merkmale vor der Änderung in Millimetern am skalierten Referenzprofil festhalten. Links und rechts sowie bei zwei Bildauflösungen prüfen.
- [ ] Die bestätigte Linie im Foto mit der 2D-Arbeitskante und dem Kontaktprofil der fertig exportierten STL auf gleicher Skala vergleichen. Für diesen Vergleich die optionale Formverstärkung auf Faktor 1 setzen. Eine Abweichung durch die Fase bis zur tatsächlichen Kontaktkante nachverfolgen.

Im Repo sind die [bisherige Glättung](./UI-AND-CONTOUR.md), der [Kerbenschutz](../lib/curve-fitting.ts) und [Tests für gerade Wände, Lippen und Rillen](../tests/unit/curve-fitting.spec.ts) vorhanden.

**Abnahme vor der Handkorrektur:** Auf der Geraden werden die Stufen kleiner. Schulter und Rille bleiben innerhalb der für das Referenzprofil vereinbarten Toleranzen. Die drei Vergleiche liegen als Bild und Messwert vor.

## 4. Die Linie am Foto von Hand korrigieren · Entwicklung

- [ ] Im vorhandenen Pro-Modus **Linie verfeinern** anbieten. Für einen kleinen Versatz einen Punkt auf der Linie greifen und im vergrößerten Foto an die sichtbare Gefäßkante ziehen. Die benachbarte Kontur schließt ohne neue Knicke an. Eine vorhandene scharfe Rille lässt sich beim Bearbeiten des Nachbarbereichs fixieren.
- [ ] Wenn die Linie einem Schatten folgt, **Abschnitt nachzeichnen** wählen. Anfang und Ende markieren, dazwischen mit Maus oder Finger der sichtbaren Gefäßkante folgen, vorher und nachher vergleichen und die Änderung übernehmen oder verwerfen. Am Handy zeigt die Lupe die Stelle oberhalb des Fingers.
- [ ] Die automatische Rohkontur als Referenz erhalten. Änderungen an Foto und Seite binden. Rückgängig und Zurücksetzen anbieten. Beim Moduswechsel soll dieselbe bestätigte Version erhalten bleiben. Beim neuen Foto dürfen frühere Korrekturen nicht übernommen werden.
- [ ] 2D-Vorschau, 3D-Vorschau und Export auf das bestätigte Arbeitsprofil beziehen. Darstellungs- und Geometriedaten im Code weiterhin getrennt behandeln. Einen Reflex an der Schulter ausbessern und die benachbarte echte Rille erhalten. Unveränderte Teile des Profils außerhalb der Übergänge numerisch vergleichen.
- [ ] Maus und Touch, Zoom, Abbruch, Rückgängig, Seitenwechsel, Moduswechsel und anschließenden Export testen. Wird kein Abschnitt bearbeitet, muss der einfache Ablauf weiterhin in drei Schritten funktionieren.

Die Änderung betrifft [Konturbearbeitung im Easy-Modus](../app/components/easy/ContourStep.tsx), [Profilaufbereitung](../app/tool-profile-workflow.ts), [Vorschaugeometrie](../app/tool-geometry-workflow.ts) und [Exportaufbereitung](../app/export-workflow.ts).

**Der persönliche Trockentest beginnt, sobald** die Linienverfeinerung an den drei Referenzen abgenommen ist und in derselben Version sowohl eine automatisch verfeinerte als auch eine von Hand korrigierte Linie bis zum STL-Download geprüft sind. Maßtest, lokaler Build und die für diese Änderungen relevanten Unit-, Browser- und Bildtests sind grün.

## 5. Persönlicher Trockentest · Projektinhaber, ca. 20–30 Minuten

| Durchgang | Aufgabe | Was festgehalten wird |
|---|---|---|
| A · Desktop | 71-mm-Referenzfoto laden, 12 % setzen, automatische Kante freigeben, STL herunterladen und bei 100 % in Millimetern im Slicer öffnen. | Soll- und Istmaße in der richtigen Achsenreihenfolge, Slicer-Screenshot, eventuelle Reparaturmeldung. |
| B · Echtes Smartphone | Eigenen Becher seitlich fotografieren, gemessene Höhe setzen, Seite mit freier Silhouette wählen, Start/Ende korrigieren, Datei auf dem Gerät speichern. Auch Galerie als zweiten Aufnahmeweg testen. | Gerät/Browser, benötigte Hilfe, Zeit bis zur STL, verständliche oder unklare Stelle. |
| C · Linienverfeinerung | An der gerillten Tasse zwischen erkannter und verfeinerter Linie umschalten. An der Schulter einen Punkt nachziehen. Wo die Linie am Schatten vorbeiläuft, einen kurzen Abschnitt neu zeichnen. Rückgängig ausprobieren, die gewünschte Fassung übernehmen und exportieren. | Vorher-/Nachher-Bild und Exportversion. Prüfen, ob die kleine Rille neben der Korrektur sichtbar bleibt, die Übergänge sauber sind und die Kontaktkante im Slicer denselben Verlauf zeigt. |

- [ ] Testversion mit `?test=1` öffnen. Das [vorhandene Protokoll](../app/test-log.ts) kann Fotos enthalten. Für die eigene Auswertung lokal aufbewahren. Beobachtungen zu Maß und Passform separat eintragen.
- [ ] Für den Druck **eine** eindeutig bezeichnete STL auswählen. Messfehler, verlorene Korrektur oder ein Download, der erst nach Anleitung gelingt, gehen mit Bild und Reproduktionsschritten zurück an Schritt 2 (Maße), 3 (automatische Linie) oder 4 (Handkorrektur).

**Zum Druck freigeben, wenn** der eigene Smartphone-Durchlauf ohne Hilfe gelingt, die geprüfte Kante im richtigen Export steht und die Außenmaße im Slicer mit der Anzeige übereinstimmen.

## 6. Erste Schablone drucken · Projektinhaber

- [ ] Eine Drehschiene aus dem freigegebenen Export bei 100 % drucken. Dateiname, Material, Drucker, Ausrichtung, Druckdauer und Einstellungen notieren. Bei einer automatischen Reparatur erst Ursache und Auswirkung prüfen.
- [ ] Am kalten Druck mit Messschieber Höhe, Breite, Dicke und ein Griffloch prüfen. Als Startwert für die Beurteilung ±0,5 mm bei den Außenmaßen verwenden. Das ist ein Pilotwert für den Drucker. Die Genauigkeit des STL-Exports wird separat in Schritt 2 geprüft.
- [ ] Die im Trockentest markierten Stellen am Druck wiederfinden. An einer glatten Wand auf fühlbare Stufen prüfen, an einer Rille die ausgeprägte Kontur kontrollieren und den Griff mit nassen Händen beurteilen. Für einen direkten Trockenvergleich mit einem gebrannten Original eine gesonderte 0-%-Kontur verwenden. Die vergrößerte 12-%-Schiene gehört ans nasse Werkstück.

**Zum Werkstattversuch gehören** das beschriftete Werkzeug, das Maßprotokoll und die Freigabe des Drucks. Bei einem Größenfehler zuerst Datei, Einheit, Slicer-Skalierung und Druckergebnis auseinanderhalten.

## 7. An der Drehscheibe prüfen · Atelier

- [ ] Mit dem geplanten Ton zwei bis drei Stücke drehen. Vorher festlegen, welche Partie die Schiene formen soll und welche Abweichung für diese Serie akzeptabel ist.
- [ ] Höhe, Rand- und Bauchdurchmesser am Original, am nassen Stück und nach dem Brand vergleichen. Festhalten, wo die Kante anliegt, hakt oder Ton aufschiebt. Material, Charge und tatsächlich beobachtete Schwindung notieren.
- [ ] Stimmen Außenmaße, aber die Schulter sitzt falsch, zuerst Referenzfoto, Kontur und Fase überprüfen. Weicht das ganze gebrannte Stück gleichmäßig ab, Schwindung und Prozess prüfen. Bei einer Korrektur dieselbe Vorlage wiederholen.

**Der Verkaufsversuch beginnt, wenn** die Person an der Scheibe die Schiene für die nächste Charge wiederverwenden würde. Vorher-/Nachher-Fotos und das Einverständnis zur späteren Nutzung der Bilder sind dokumentiert, falls diese Bilder veröffentlicht werden sollen.

## 8. Einen Auftrag vollständig erproben · Produkt und Betrieb

- [ ] Mit drei bis fünf externen Studios testen, die ein eigenes Musterstück haben. Mindestens einen echten Kaufwunsch zum genannten Preis und die tatsächlich nötige Hilfestellung erfassen. Digitale Datei und physisches Werkzeug getrennt auswerten.
- [ ] Lieferumfang, Preis, Nutzungsrechte, Lieferländer und Support festlegen. Druckzeit, Ausschuss, Verpackung, Porto, Zahlungsgebühr und persönliche Minuten je Auftrag kalkulieren. Für eine erste internationale Auslieferung englische Anleitung und einen echten Testdownload vorsehen.
- [ ] Einen Gastkauf im Zahlungs-Testmodus durchspielen. Vor dem Checkout die freigegebene Profilversion festhalten. Zahlung serverseitig bestätigen, genau diese Datei bereitstellen und Bestellmail mit erneut nutzbarem Download zustellen. Doppeltes Zahlungsereignis, Abbruch, verlorene Mail und Erstattung testen.
- [ ] Bei gedruckten Bestellungen Lieferadresse, Fertigung, Qualitätskontrolle, Versand und Ersatz bei Fehldruck einmal durchspielen. Für den Verkauf Verantwortlichkeiten, Rechnungsablauf, Steuern, Verbraucherinformationen, Datenschutz und gegebenenfalls Anforderungen an Verpackung/Produkt je Startmarkt prüfen.
- [ ] Für den Start Gastbestellungen vorsehen. Ob sich Kundenkonten, Projektarchiv, bezahlte Pro-Funktionen und weitere Werkzeugtypen lohnen, anhand der Pilotaufträge entscheiden.

**Die Verkaufsprobe ist bestanden, wenn** ein Testkunde vom eigenen Foto bis zur richtigen Datei oder zum Paket kommen kann. Fehlgeschlagene Bestellungen haben einen funktionierenden Supportweg. Der Preis deckt die gemessenen variablen Kosten.

## 9. Website im Webbaukasten bauen, Domain bestellen und starten · Projektinhaber und Entwicklung

- [ ] Markenname final entscheiden, mögliche Namenskonflikte und Domain unmittelbar vor Bestellung erneut prüfen. Erst nach der Kaufentscheidung die Domain auf das eigene Konto registrieren. Zugang, Verlängerung und eine Kontaktadresse einrichten.
- [ ] Im Webbaukasten eine eigene Kundensite mit festgelegter Template-Version aufsetzen. Der Baukasten liefert die Verkaufsseite, der Generator bleibt die eigenständige Anwendung. Als einfacher Start führt die Hauptdomain zur Website, eine Subdomain ins Tool. Deutsch und Englisch einschließlich Fehlermeldungen, Checkout-Hinweisen und Druckanleitung durchgehen.
- [ ] Echte Fotos von Gefäß, Werkzeug an der Scheibe und Ergebnis einbauen. Preise für Datei und Druck, Versandgebiete, Beispiel, FAQ, Support und erforderliche Pflichtseiten ergänzen. Der Hauptbutton führt unmittelbar zum Foto-Einstieg. Kundenzugänge und redaktionelles Adminportal getrennt behandeln.
- [ ] Auf der finalen Domain HTTPS, Navigation, mobile Fotoaufnahme, Download, Bezahlbestätigung, Bestellmail und einen vollständigen Live-Kauf mit kleinem Testauftrag prüfen. Eine funktionierende Vorversion zum Zurückrollen bereithalten.
- [ ] Zum Start eine reale Vorher-/Nachher-Fallstudie und einen direkten Link für interessierte Pilotstudios vorbereiten. In den ersten zehn Bestellungen Kaufart, Abbrüche, Nacharbeit und Supportminuten auswerten. Vor Ausbau um Stempel oder weitere Produkte über die Nachfrage entscheiden.

**Der Start ist abgeschlossen, wenn** ein außenstehender Kunde auf der öffentlichen Website in seiner Sprache bestellen, die richtige Datei oder Schiene erhalten und bei einem Problem Hilfe erreichen kann.

## Kurzes Abnahmeprotokoll

| Datum / Commit | Gerät oder Drucker | Foto / Seite / Schwindung | erwartetes Ergebnis | beobachtetes Ergebnis | Entscheidung / nächster Versuch |
|---|---|---|---|---|---|
| | | | | | |

**Als Erstes** die 71-mm-Tasse als Referenzfall festhalten und einen Test anlegen, der die Differenz zwischen eingetragenen Maßen und fertigem, verrundetem Export reproduziert.
