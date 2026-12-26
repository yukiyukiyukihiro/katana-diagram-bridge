import fs from "node:fs";
import path from "node:path";
import { RuntimeBundleDefinition } from "./runtime_bundle";
import type { ClassicRollupGeneration } from "./runtime-bundle-types";

export async function verifyClassicGenerationInputs(
  root: string,
  definitions: readonly RuntimeBundleDefinition[],
  generation: ClassicRollupGeneration,
) {
  const { physicalUnusedSource, RuntimeUnusedOrigin } = await import("./runtime-unused-origin");
  const { sourceMapSchema } = await import("./runtime-unused-source-map");
  const provenance = JSON.parse(generation.normalizedProvenance) as ConstructorParameters<
    typeof RuntimeUnusedOrigin
  >[0];
  const definition = definitions.find((item) => item.name === generation.name);
  if (!definition) throw new Error("classic generation definition missing");
  const { classicGenerationInputPath } = await import("./runtime-rollup-bundler");
  for (const fragment of definition.fragments)
    await classicGenerationInputPath(root, fragment.sourcePath);
  const { RuntimeFragmentLoader } = await import("./runtime-fragment-loader");
  if (
    JSON.stringify(new RuntimeFragmentLoader(root).loadDefinitionWithProvenance(definition)) !==
    JSON.stringify(provenance)
  )
    throw new Error("classic generation canonical normalized provenance differs");
  const raw = new Map(
    provenance.rawInputs.map((input) => [
      input.sourcePath,
      physicalUnusedSource(fs.readFileSync(path.join(root, input.sourcePath))),
    ]),
  );
  new RuntimeUnusedOrigin(provenance, raw);
  const map = sourceMapSchema.parse(JSON.parse(generation.rollup.map));
  for (const [index, name] of map.sources.entries()) {
    if (
      name === `@classic-generated-wrapper/${generation.name}.js` &&
      map.sourcesContent[index] === generation.wrapper.code
    )
      continue;
    const file = await classicGenerationInputPath(root, name);
    if (physicalUnusedSource(fs.readFileSync(file)).code !== map.sourcesContent[index])
      throw new Error("classic generation dependency input differs");
  }
}
