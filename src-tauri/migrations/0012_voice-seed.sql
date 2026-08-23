-- System-Stimmen wie Merkulys Seed: drei deutsche Azure-Neural-Stimmen.
INSERT INTO voices (name, provider, externe_voice_id, ist_system, erstellt_am)
VALUES
  ('Seraphina (Deutsch, mehrsprachig)', 'azure-speech', 'de-DE-SeraphinaMultilingualNeural', 1, 1755900000000),
  ('Florian (Deutsch, mehrsprachig)', 'azure-speech', 'de-DE-FlorianMultilingualNeural', 1, 1755900000000),
  ('Katja (Deutsch, klassisch)', 'azure-speech', 'de-DE-KatjaNeural', 1, 1755900000000);
