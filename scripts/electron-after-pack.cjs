const { cpSync, existsSync, mkdirSync } = require("node:fs");
const path = require("node:path");

/**
 * electron-builder often drops nested node_modules from extraResources.
 * Copy Next standalone node_modules into the packaged app resources.
 */
exports.default = async function afterPack(context) {
  const src = path.join(context.packager.projectDir, ".next", "standalone", "node_modules");
  const dest = path.join(context.appOutDir, "resources", "standalone", "node_modules");
  if (!existsSync(src)) {
    console.warn("afterPack: missing .next/standalone/node_modules");
    return;
  }
  if (!existsSync(path.dirname(dest))) {
    mkdirSync(path.dirname(dest), { recursive: true });
  }
  cpSync(src, dest, { recursive: true });
  console.log(`afterPack: copied standalone node_modules → ${dest}`);
};
