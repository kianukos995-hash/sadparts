import path from "node:path";

/**
 * Packaged Electron cwd is under Program Files.
 * electron/main.cjs sets SADPARTS_DATA to %APPDATA%/…/data.
 * Keep path.join(process.cwd(), "data", …) shape so Turbopack does not trace the whole repo.
 */
export function dataDir() {
  const fromEnv = process.env.SADPARTS_DATA?.trim();
  if (fromEnv) return fromEnv;
  return path.join(process.cwd(), "data");
}

export function dataPath(...parts: string[]) {
  const fromEnv = process.env.SADPARTS_DATA?.trim();
  if (fromEnv) {
    return path.join(/*turbopackIgnore: true*/ fromEnv, ...parts);
  }
  return path.join(process.cwd(), "data", ...parts);
}
