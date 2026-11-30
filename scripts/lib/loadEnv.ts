// Side-effect import: list it first so the modules imported after it see
// .env, the way `import "dotenv/config"` did.
import { loadEnvFiles } from "./env";

loadEnvFiles([".env"]);
