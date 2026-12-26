import type { OutputBundle, OutputChunk, Plugin, RollupOutput } from "rollup";
import type { RuntimeBundleDefinition } from "./runtime_bundle";
import type {
  ClassicGenerationMappedSource,
  ClassicGenerationObserver,
  ClassicRollupGeneration,
} from "./runtime-bundle-types";
import { RuntimeRollupBuild, virtualEntryId } from "./runtime-rollup-build";
import type { ClassicGenerationPending } from "./runtime-rollup-entry";
import {
  type RuntimeRollupInspection,
  type RuntimeRollupInspectionArtifacts,
  type RuntimeRollupModuleInspection,
  captureInspectionOutput,
  collectInspectionModules,
} from "./runtime-rollup-inspection";
import { minifyRuntime, type MinifyObservation } from "./runtime-rollup-minify";
import { iifeName } from "./runtime-rollup-policy";

export { classicGenerationInputPath, classicPhysicalMap } from "./runtime-rollup-classic-map";
export type {
  RuntimeRollupChunkInspection,
  RuntimeRollupInspection,
  RuntimeRollupModuleInspection,
  RuntimeRollupSourceMapAssetInspection,
} from "./runtime-rollup-inspection";

export class RuntimeRollupBundler {
  private readonly build: RuntimeRollupBuild;

  constructor(private readonly root: string) {
    this.build = new RuntimeRollupBuild(root);
  }

  async bundle(
    definition: RuntimeBundleDefinition,
    observer?: ClassicGenerationObserver,
  ): Promise<string> {
    if (observer && definition.bundledEntryPath !== null)
      throw new Error("classic evidence cannot describe a module bundle");
    const generation: ClassicGenerationPending | undefined = observer
      ? { name: definition.name }
      : undefined;
    const bundle = await this.build.open(definition, undefined, generation);
    let body: string;
    try {
      const result = await bundle.generate({
        format: "iife",
        name: iifeName(definition),
        dir: this.root,
        sourcemap: generation ? "hidden" : false,
        strict: false,
      });
      const rollupCode = this.outputCode(definition, result.output);
      let observation: MinifyObservation | undefined;
      if (generation) {
        const chunk = result.output.find((item): item is OutputChunk => item.type === "chunk");
        if (!chunk?.map) throw new Error("classic Rollup map missing");
        const { classicGenerationSource } = await import("./runtime-classic-generation");
        generation.rollup = classicGenerationSource(
          rollupCode,
          chunk.map.toString(),
        ) as ClassicGenerationMappedSource;
        observation = {
          content: chunk.map.toString(),
          receive: (source) => {
            generation.final = source;
          },
        };
      }
      const code = await minifyRuntime(definition, rollupCode, true, observation);
      body = code.replace(/\r\n/g, "\n").trimEnd();
    } finally {
      await bundle.close();
    }
    if (observer && generation) {
      const { verifyClassicRollupGeneration } = await import("./runtime-classic-generation");
      observer(verifyClassicRollupGeneration(generation as ClassicRollupGeneration));
    }
    return body;
  }

  async inspect(definition: RuntimeBundleDefinition): Promise<RuntimeRollupInspection> {
    const modules: RuntimeRollupModuleInspection[] = [];
    const artifacts: RuntimeRollupInspectionArtifacts = { chunk: null, sourceMapAsset: null };
    const bundle = await this.build.open(
      definition,
      this.inspectionPlugin(modules, artifacts),
    );
    try {
      await bundle.generate({
        format: "iife",
        name: iifeName(definition),
        dir: this.root,
        sourcemap: true,
        strict: false,
      });
      if (artifacts.chunk === null || artifacts.sourceMapAsset === null)
        throw new Error(`Runtime bundle inspection output is incomplete: ${definition.name}`);
      return {
        input: virtualEntryId(definition),
        modules,
        output: artifacts.chunk,
        sourceMapAsset: artifacts.sourceMapAsset,
      };
    } finally {
      await bundle.close();
    }
  }

  private inspectionPlugin(
    modules: RuntimeRollupModuleInspection[],
    artifacts: RuntimeRollupInspectionArtifacts,
  ): Plugin {
    return {
      name: "krr-runtime-bundle-inspection",
      generateBundle(_options, outputBundle: OutputBundle) {
        collectInspectionModules(this, modules);
        captureInspectionOutput(outputBundle, artifacts);
      },
    };
  }

  private outputCode(definition: RuntimeBundleDefinition, output: RollupOutput["output"]): string {
    const chunk = output.find((item): item is OutputChunk => item.type === "chunk");
    if (chunk === undefined) {
      throw new Error(`Runtime bundle output is missing: ${definition.name}`);
    }
    return chunk.code;
  }
}
