// Audit gate: fails on any npm advisory, at any severity, that is not in
// audit-accepted.json with a reason. Also fails on stale accepted entries,
// so the list never outlives the advisories it covers.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const accepted = JSON.parse(
  readFileSync(new URL("../audit-accepted.json", import.meta.url), "utf8"),
).accepted;

let raw;
try {
  raw = execFileSync("npm", ["audit", "--json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
} catch (err) {
  // npm audit exits non-zero when it finds advisories; its JSON is still on stdout.
  raw = err.stdout;
}
const report = JSON.parse(raw);
if (report.error) {
  console.error("npm audit failed:", report.error);
  process.exit(1);
}

const found = new Map();
for (const vuln of Object.values(report.vulnerabilities ?? {})) {
  for (const via of vuln.via) {
    if (typeof via !== "object") continue;
    // Every advisory must be identifiable; an unidentifiable one fails the gate.
    const id =
      via.url?.split("/").pop() || `unidentified:${via.source ?? via.name}`;
    const entry = found.get(id) ?? {
      title: via.title,
      severity: via.severity,
      packages: new Set(),
    };
    entry.packages.add(vuln.name);
    found.set(id, entry);
  }
}

let failed = false;
for (const [id, { title, severity, packages }] of found) {
  if (typeof accepted[id] === "string" && accepted[id].trim()) continue;
  failed = true;
  console.error(
    `NOT ACCEPTED ${id} [${severity}] ${title} (${[...packages].join(", ")})`,
  );
}
for (const id of Object.keys(accepted)) {
  if (!found.has(id)) {
    failed = true;
    console.error(`STALE accepted entry ${id}: no longer reported; remove it`);
  }
}
console.log(
  `${found.size} advisories reported, ${Object.keys(accepted).length} accepted.`,
);
process.exit(failed ? 1 : 0);
