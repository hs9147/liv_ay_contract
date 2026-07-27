// CLI entry for the coverage report. Kept separate from coverage.ts so that
// module is side-effect free and importable from tests — vite-node consumes the
// script path from argv, so there is no reliable "am I the entry module?" check.
import { buildReport, render } from "./coverage";

const report = buildReport();
console.log(process.argv.includes("--json") ? JSON.stringify(report, null, 2) : render(report));
