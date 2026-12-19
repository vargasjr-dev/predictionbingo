-- Run as the owner in Neon. Replace the email. Save the returned key in a password manager.
-- Repeating this rotates the key, immediately invalidating the previous one.
WITH secret AS MATERIALIZED (
  SELECT encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex') AS key
), granted AS (
  INSERT INTO bingo.users (name, email, is_admin, admin_key_hash)
  SELECT 'Administrator', lower(trim('replace-me@example.com')), true,
    encode(sha256(convert_to(key, 'UTF8')), 'hex') FROM secret
  ON CONFLICT (email) DO UPDATE SET is_admin = true, admin_key_hash = excluded.admin_key_hash
  RETURNING id
)
SELECT granted.id, secret.key AS admin_key FROM granted CROSS JOIN secret;
