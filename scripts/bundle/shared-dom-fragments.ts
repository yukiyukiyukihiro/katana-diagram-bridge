import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { canonicalRegularFile } from "katana-render-validation/native-build/file-records";
import { z } from "zod";
import {
  RuntimeFragmentFactory,
  type RuntimeFragment,
  type RuntimeFragmentGroup,
} from "./runtime_bundle";

const digest = z.string().regex(/^[a-f0-9]{64}$/u);
const input = z.strictObject({
  path: z.string().regex(/^[a-z0-9_]+\.js$/u),
  sha256: digest,
});
const origin = input.extend({
  source: z.string().min(1),
  sourceSha256: digest.optional(),
});
const provenanceSchema = z.strictObject({
  sourceCommit: z.string().regex(/^[a-f0-9]{40}$/u),
  sourceInventory: z.string().min(1),
  fragments: z.array(z.union([
    origin,
    origin.extend({ parts: z.array(input).nonempty(), assembledSha256: digest }),
  ])).length(27),
});

export function sharedDomBundleFragments(ownerRoot: string): RuntimeFragmentGroup[] {
  if (!path.isAbsolute(ownerRoot) || fs.realpathSync(ownerRoot) !== ownerRoot) {
    throw new Error("shared DOM owner root must be canonical");
  }
  const domRoot = path.resolve(import.meta.dir, "../dom");
  const provenance = canonicalRegularFile(path.join(domRoot, "provenance.json"), "shared DOM provenance");
  const { fragments } = provenanceSchema.parse(JSON.parse(fs.readFileSync(provenance, "utf8")));
  const seen = new Set<string>();

  function read({ path: name, sha256 }: z.infer<typeof input>) {
    if (seen.has(name)) throw new Error("shared DOM fragment inventory is duplicated");
    seen.add(name);
    const physical = canonicalRegularFile(path.join(domRoot, name), "shared DOM input");
    const relative = path.relative(ownerRoot, physical).split(path.sep).join("/");
    const bytes = fs.readFileSync(physical);
    if (
      !relative || relative === ".." || relative.startsWith("../") ||
      path.posix.isAbsolute(relative) || path.win32.isAbsolute(relative) ||
      createHash("sha256").update(bytes).digest("hex") !== sha256
    ) {
      throw new Error(`shared DOM fragment identity differs: ${name}`);
    }
    const fragment = RuntimeFragmentFactory.verbatim(name.replaceAll("_", "-"), relative);
    return { bytes, fragment };
  }

  return fragments.map((entry) => {
    const head = read(entry);
    if (!("parts" in entry)) return head.fragment;

    const hash = createHash("sha256").update(head.bytes);
    const parts: RuntimeFragment[] = [];
    for (const part of entry.parts) {
      const { bytes, fragment } = read(part);
      hash.update("\n").update(bytes);
      parts.push(fragment);
    }
    if (hash.digest("hex") !== entry.assembledSha256) {
      throw new Error(`shared DOM assembly differs: ${entry.path}`);
    }
    return { ...head.fragment, parts };
  });
}
