INSERT INTO "exercises" ("slug", "name", "body_part", "category", "pattern")
VALUES
  ('single-leg-seated-leg-curl', 'Single-Leg Seated Leg Curl', 'lower', 'hinge', 'seated-leg-curl'),
  ('single-leg-extension', 'Single-Leg Extension', 'lower', 'squat', 'leg-extension')
ON CONFLICT ("slug") DO NOTHING;
