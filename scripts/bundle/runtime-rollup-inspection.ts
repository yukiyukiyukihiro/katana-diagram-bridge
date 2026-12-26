import type { OutputAsset, OutputBundle, OutputChunk, PluginContext } from "rollup";

export interface RuntimeRollupModuleInspection {
  readonly id: string;
  readonly code: string | null;
  readonly importedIds: readonly string[];
  readonly dynamicallyImportedIds: readonly string[];
  readonly importers: readonly string[];
  readonly dynamicImporters: readonly string[];
  readonly isEntry: boolean;
  readonly isExternal: boolean;
  readonly isIncluded: boolean | null;
}

export interface RuntimeRollupChunkInspection {
  readonly fileName: string;
  readonly code: string;
  readonly facadeModuleId: string | null;
  readonly isDynamicEntry: boolean;
  readonly isEntry: boolean;
  readonly isImplicitEntry: boolean;
  readonly moduleIds: readonly string[];
  readonly name: string;
  readonly dynamicImports: readonly string[];
  readonly imports: readonly string[];
  readonly modules: OutputChunk["modules"];
  readonly map: OutputChunk["map"];
}

export interface RuntimeRollupSourceMapAssetInspection {
  readonly fileName: string;
  readonly source: string | Uint8Array;
}

export interface RuntimeRollupInspection {
  readonly input: string;
  readonly modules: readonly RuntimeRollupModuleInspection[];
  readonly output: RuntimeRollupChunkInspection;
  readonly sourceMapAsset: RuntimeRollupSourceMapAssetInspection;
}

export interface RuntimeRollupInspectionArtifacts {
  chunk: RuntimeRollupChunkInspection | null;
  sourceMapAsset: RuntimeRollupSourceMapAssetInspection | null;
}

export function collectInspectionModules(
  context: PluginContext,
  modules: RuntimeRollupModuleInspection[],
): void {
  modules.length = 0;
  for (const id of context.getModuleIds()) {
    const info = context.getModuleInfo(id);
    if (info === null) throw new Error(`Runtime bundle module info is missing: ${id}`);
    modules.push({
      id: info.id,
      code: info.code,
      importedIds: [...info.importedIds],
      dynamicallyImportedIds: [...info.dynamicallyImportedIds],
      importers: [...info.importers],
      dynamicImporters: [...info.dynamicImporters],
      isEntry: info.isEntry,
      isExternal: info.isExternal,
      isIncluded: info.isIncluded,
    });
  }
}

export function captureInspectionOutput(
  outputBundle: OutputBundle,
  artifacts: RuntimeRollupInspectionArtifacts,
): void {
  const outputs = Object.values(outputBundle);
  const chunks = outputs.filter((item): item is OutputChunk => item.type === "chunk");
  const assets = outputs.filter((item): item is OutputAsset => item.type === "asset");
  if (chunks.length !== 1 || assets.length !== 1)
    throw new Error("Runtime bundle inspection requires one chunk and one asset");
  const [chunk] = chunks;
  const [sourceMapAsset] = assets;
  if (chunk === undefined || sourceMapAsset === undefined)
    throw new Error("Runtime bundle inspection output is incomplete");
  if (chunk.map === null) throw new Error("Runtime bundle inspection source map is missing");
  if (chunk.sourcemapFileName === null)
    throw new Error("Runtime bundle inspection source map asset name is missing");
  if (sourceMapAsset.fileName !== chunk.sourcemapFileName)
    throw new Error("Runtime bundle inspection source map asset does not match chunk");
  artifacts.chunk = {
    fileName: chunk.fileName,
    code: chunk.code,
    facadeModuleId: chunk.facadeModuleId,
    isDynamicEntry: chunk.isDynamicEntry,
    isEntry: chunk.isEntry,
    isImplicitEntry: chunk.isImplicitEntry,
    moduleIds: [...chunk.moduleIds],
    name: chunk.name,
    dynamicImports: [...chunk.dynamicImports],
    imports: [...chunk.imports],
    modules: chunk.modules,
    map: chunk.map,
  };
  artifacts.sourceMapAsset = {
    fileName: sourceMapAsset.fileName,
    source: sourceMapAsset.source,
  };
}
