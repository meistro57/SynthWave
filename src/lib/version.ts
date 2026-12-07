// Canonical version source: the single "version" field in package.json.
// Kept in one place so the header, layout, and any About surface read the
// same value without duplication or drift.
import pkg from "../../package.json";

export const SYNTHWAVE_VERSION: string = pkg.version;

export const ISSUES_URL =
  "https://github.com/meistro57/SynthWave/issues/new";
