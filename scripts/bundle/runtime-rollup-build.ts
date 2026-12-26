import commonjs from "@rollup/plugin-commonjs";
import { nodeResolve } from "@rollup/plugin-node-resolve";
import swc from "@rollup/plugin-swc";
import { type Plugin, type RollupBuild, rollup } from "rollup";
import type { RuntimeBundleDefinition } from "./runtime_bundle";
import { type ClassicGenerationPending, RuntimeRollupEntry } from "./runtime-rollup-entry";
import { handleWarning } from "./runtime-rollup-policy";

export function virtualEntryId(definition: RuntimeBundleDefinition): string {
  return `\0krr-runtime-bundle:${definition.name}.js`;
}

function virtualEntryPlugin(input: string, source: string, map?: string): Plugin {
  return {
    name: "krr-runtime-bundle-entry",
    resolveId(id) {
      if (id === input) {
        return input;
      }
      return null;
    },
    load(id) {
      if (id === input) {
        return map === undefined ? source : { code: source, map };
      }
      return null;
    },
  };
}

export class RuntimeRollupBuild {
  private readonly entry: RuntimeRollupEntry;

  constructor(root: string) {
    this.entry = new RuntimeRollupEntry(root);
  }

  async open(
    definition: RuntimeBundleDefinition,
    inspectionPlugin?: Plugin,
    generation?: ClassicGenerationPending,
  ): Promise<RollupBuild> {
    const input = generation
      ? `krr-classic-generated-wrapper:${definition.name}.js`
      : virtualEntryId(definition);
    const source = await this.entry.entryModule(definition, generation);
    const wrapperMap = generation
      ? new (await import("magic-string")).default(source)
          .generateMap({
            source: `@classic-generated-wrapper/${definition.name}.js`,
            hires: true,
            includeContent: true,
          })
          .toString()
      : undefined;
    return rollup({
      input,
      plugins: [
        virtualEntryPlugin(input, source, wrapperMap),
        commonjs(),
        nodeResolve({
          browser: true,
          extensions: [".mjs", ".js", ".json", ".node", ".ts"],
          preferBuiltins: false,
        }),
        swc({
          include: ["**/*.ts"],
          swc: {
            jsc: {
              parser: {
                syntax: "typescript",
              },
              target: "es2024",
            },
            module: {
              type: "es6",
            },
          },
        }),
        ...(inspectionPlugin === undefined ? [] : [inspectionPlugin]),
      ],
      onwarn: handleWarning,
    });
  }
}
