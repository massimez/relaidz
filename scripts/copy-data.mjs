import { cpSync, mkdirSync } from "node:fs";

mkdirSync("dist/geo/data", { recursive: true });
cpSync("src/geo/data", "dist/geo/data", { recursive: true });

mkdirSync("dist/adapters/ecotrack", { recursive: true });
cpSync(
  "src/adapters/ecotrack/ecotrack-carriers.json",
  "dist/adapters/ecotrack/ecotrack-carriers.json"
);
