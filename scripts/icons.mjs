// Bundle adjacent icons together so browsing one page needs one small chunk.
import { icons } from "lucide-react";
import { mkdirSync, writeFileSync } from "node:fs";

const dir = new URL("../lib/generated-icons/", import.meta.url);
mkdirSync(dir, { recursive: true });
const names = Object.keys(icons).sort();
const size = 28;
const loaders = [];
for (let i = 0; i < names.length; i += size) {
  const file = "pack" + i / size;
  const batch = names.slice(i, i + size);
  writeFileSync(
    new URL(file + ".ts", dir),
    "export { " + batch.join(", ") + ' } from "lucide-react";\n',
  );
  loaders.push('() => import("./' + file + '")');
}
writeFileSync(
  new URL("names.ts", dir),
  "export const names: string[] = " +
    JSON.stringify(names) +
    ";\nexport const pageSize = " +
    size +
    ";\n",
);
writeFileSync(
  new URL("loaders.ts", dir),
  'import type { LucideIcon } from "lucide-react";\nexport const loaders: Array<() => Promise<Record<string, LucideIcon>>> = [\n' +
    loaders.join(",\n") +
    "\n];\n",
);
