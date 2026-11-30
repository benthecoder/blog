// The one place server code reads required secrets. A missing variable fails
// at the call that needs it, by name, instead of surfacing as a confusing
// driver error deep inside a request. No "server-only" import: scripts use it.
type RequiredEnvName =
  | "POSTGRES_URL"
  | "SPOTIFY_CLIENT_ID"
  | "SPOTIFY_CLIENT_SECRET"
  | "SPOTIFY_REFRESH_TOKEN";

export function requireEnv(name: RequiredEnvName): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not set`);
  return value;
}
