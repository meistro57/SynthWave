// Hand-maintained changelog for the version badge in the header.
// Newest first. Keep entries short — this is a popover, not a release page.
// `version` is the SYNTHWAVE_VERSION (package.json) the release was cut at.

export type ChangelogEntry = {
  version: string;
  date: string;
  title: string;
  notes: string[];
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "0.1.0",
    date: "2026-12-07",
    title: "Song files, pattern imports, piano roll",
    notes: [
      "Song Arranger can now export and import a whole song as one JSON file, patterns included.",
      "Pattern import accepts exported pattern maps, and keeps imported patterns in the library so they can be saved to slots.",
      "Fixed a crash where a pattern with no grid took the whole dashboard down.",
      "Piano roll no longer leaks pointer listeners when a drag ends.",
      "Static GitHub Pages build with the version badge and issue link.",
    ],
  },
];
