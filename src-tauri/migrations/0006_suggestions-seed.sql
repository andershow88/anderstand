-- Startbestand der Vorschlags-Chips (aus Merkulys AdminParameter übernommen, Merkuly → Bütti).
INSERT INTO suggestions (bereich, text, reihenfolge, aktiv) VALUES
	('chat', 'Formuliere diese E-Mail freundlicher', 0, 1),
	('chat', 'Fasse diesen Text zusammen', 1, 1),
	('chat', 'Erkläre mir einen Begriff', 2, 1),
	('chat', 'Übersetze ins Englische', 3, 1),
	('url', 'Analysiere diese Webseite', 0, 1),
	('url', 'Fasse den Inhalt einer URL zusammen', 1, 1),
	('url', 'Prüfe die Seite auf Risiken', 2, 1),
	('url', 'Extrahiere die wichtigsten Fakten', 3, 1),
	('bild', 'Erzeuge ein modernes Dashboard-Mockup', 0, 1),
	('bild', 'Erstelle ein Icon im Anderstand-Stil', 1, 1),
	('bild', 'Visualisiere eine Prozessgrafik', 2, 1),
	('bild', 'Erzeuge ein realistisches Produktbild', 3, 1);
