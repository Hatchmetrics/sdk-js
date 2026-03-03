/**
 * Sync SDK_VERSION in packages/core/src/version.ts
 * from packages/core/package.json.
 *
 * Run after `changeset version` to keep version.ts in sync.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

const pkg = JSON.parse(
  readFileSync(resolve(root, "packages/core/package.json"), "utf8"),
);
const version = pkg.version;

const versionFile = resolve(root, "packages/core/src/version.ts");
const content = `/** Current SDK version. Sent with every request as \`x-hatchmetrics-sdk\` header. */\nexport const SDK_VERSION = "${version}"\n\n/** Package name used in SDK headers and warning messages. */\nexport const SDK_NAME = "${pkg.name}"\n`;

writeFileSync(versionFile, content);
console.log(`Synced SDK_VERSION to ${version}`);
