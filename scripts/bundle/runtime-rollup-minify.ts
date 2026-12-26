import { minify } from "terser";
import type { RuntimeBundleDefinition } from "./runtime_bundle";
import type { ClassicGenerationMappedSource } from "./runtime-bundle-types";
import { terserReservedRuntimeEntryNames } from "./runtime-entry-names";

export interface MinifyObservation {
  readonly content?: string;
  readonly receive: (source: ClassicGenerationMappedSource) => void;
}

export async function minifyRuntime(
  definition: RuntimeBundleDefinition,
  code: string,
  mangle: boolean,
  observation?: MinifyObservation,
): Promise<string> {
  const result = await minify(code, {
    compress: {
      passes: 2,
      toplevel: true,
    },
    format: {
      comments: false,
    },
    keep_classnames: true,
    keep_fnames: true,
    mangle: mangle
      ? {
          reserved: terserReservedRuntimeEntryNames(),
          toplevel: true,
        }
      : false,
    module: false,
    sourceMap: observation
      ? {
          includeSources: true,
          ...(observation.content === undefined ? {} : { content: observation.content }),
        }
      : false,
    toplevel: true,
  });
  if (result.code === undefined) {
    throw new Error(`Runtime bundle minify output is missing: ${definition.name}`);
  }
  if (observation) {
    if (typeof result.map !== "string") throw new Error("classic Terser map missing");
    const { classicGenerationSource } = await import("./runtime-classic-generation");
    observation.receive(
      classicGenerationSource(result.code, result.map) as ClassicGenerationMappedSource,
    );
  }
  return result.code;
}
