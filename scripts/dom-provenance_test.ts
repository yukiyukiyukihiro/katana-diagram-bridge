import { createContext, runInContext } from "node:vm";
import { RuntimeBundleDefinition } from "./bundle/runtime_bundle";
import { RuntimeFragmentLoader } from "./bundle/runtime-fragment-loader";
import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sharedDomBundleFragments } from "./bundle/shared-dom-fragments";
import provenance from "./dom/provenance.json";

test("the package exports the full pinned DOM fragment inventory", () => {
  expect(provenance.fragments).toHaveLength(27);
  expect(new Set(provenance.fragments.map(({ path }) => path)).size).toBe(27);
  for (const fragment of provenance.fragments) {
    const file = fileURLToPath(import.meta.resolve(`katana-diagram-bridge-scripts/dom/${fragment.path}`));
    expect(createHash("sha256").update(fs.readFileSync(file)).digest("hex")).toBe(fragment.sha256);
  }
});

test("bundle fragments retain the verified DOM order and owner-relative source paths", () => {
  const root = path.resolve(import.meta.dir, "..");
  const actual = sharedDomBundleFragments(root);
  expect(actual.map(({ sourcePath }) => sourcePath)).toEqual(
    provenance.fragments.map(({ path: name }) => `scripts/dom/${name}`),
  );
  expect(actual[0]?.label).toBe("browser-globals.js");
  expect(actual.at(-1)?.label).toBe("dom-text-measure.js");
  expect(() => sharedDomBundleFragments(path.join(import.meta.dir, "bundle"))).toThrow(
    "fragment identity differs",
  );
});

test("DOM sources keep separate physical identities through both loading paths", () => {
  const root = path.resolve(import.meta.dir, "..");
  const groups = sharedDomBundleFragments(root);
  const definition = new RuntimeBundleDefinition("mermaid", "dom.js", groups, "");
  const physical = provenance.fragments.flatMap((entry) => [
    entry.path, ...(entry.parts ?? []).map((part) => part.path),
  ]);
  const files = fs.readdirSync(path.join(import.meta.dir, "dom")).filter((file) => file.endsWith(".js"));
  expect(physical.toSorted()).toEqual(files.toSorted());
  expect(definition.fragments.map((item) => item.sourcePath)).toEqual(
    physical.map((name) => `scripts/dom/${name}`),
  );
  const loader = new RuntimeFragmentLoader(root);
  const withMap = loader.loadDefinitionWithProvenance(definition);
  expect(withMap.code).toBe(loader.loadDefinition(definition));
  expect(withMap.rawInputs.map((item) => item.sourceSha256)).toEqual(
    provenance.fragments.flatMap((entry) => [
      entry.sha256, ...(entry.parts ?? []).map((part) => part.sha256),
    ]),
  );
});

test("standalone layout keeps the circle and ellipse helpers used by the browser", () => {
  const context = createContext({});
  const file = fileURLToPath(import.meta.resolve("katana-diagram-bridge-scripts/dom/dom_layout.js"));
  runInContext(fs.readFileSync(file, "utf8"), context);
  for (const attributes of [{ r: 2 }, { rx: 2, ry: 3 }]) {
    const box = runInContext(`katanaRoundShapeBox({
      namespaceURI: "http://www.w3.org/2000/svg",
      getAttribute(name) { return ${JSON.stringify(attributes)}[name]; }
    })`, context);
    const ry = attributes.ry ?? 2;
    expect({ ...box }).toEqual({ x: -2, y: -ry, width: 4, height: 2 * ry, w: 4, h: 2 * ry });
  }
});
