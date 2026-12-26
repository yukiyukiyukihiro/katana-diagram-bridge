import { createHash } from "node:crypto";
import { z } from "zod";
import type { RuntimeDefinitionProvenance } from "./runtime-source-provenance";
import { Lines, type Link, mapIndex, sourceMapSchema } from "./runtime-unused-source-map";
import {
  buildInputFrames,
  buildNormalizedFrames,
  type NormalizedFrame,
  type OriginFrame,
} from "./runtime-unused-origin-frames";
import { indexAssemblyOrigins, mapPoint, resolveUnusedSpan } from "./runtime-unused-origin-mapping";

export const unusedDiagnosticSchema = z.object({
  severity: z.enum(["warning", "error", "information"]),
  category: z.string(),
  message: z.string(),
  location: z.object({
    path: z.string(),
    start: z.object({ line: z.number().int().positive(), column: z.number().int().positive() }),
    end: z.object({ line: z.number().int().positive(), column: z.number().int().positive() }),
  }),
});
export type UnusedDiagnostic = z.infer<typeof unusedDiagnosticSchema>;
export type RawUnusedSource = Readonly<{ code: string; sha256: string }>;
export type UnusedStage = "normalized" | "assembled";
export interface UnusedRawOrigin {
  sourcePath: string;
  sourceSha256: string;
  occurrence: number;
  start: number;
  end: number;
}
export class RuntimeUnusedOrigin {
  readonly assembled: string;
  private readonly assembly: Map<number, Link | null>;
  private readonly normalization: Map<number, Link | null>;
  private readonly frames: OriginFrame[];
  private readonly normalizedFrames: NormalizedFrame[];
  private readonly assemblyOrigins: Map<number, Link & { occurrence: number }>;
  private readonly lines: Record<UnusedStage, Lines>;
  constructor(
    readonly provenance: RuntimeDefinitionProvenance,
    readonly raw: ReadonlyMap<string, RawUnusedSource>,
  ) {
    const normalization = sourceMapSchema.parse(JSON.parse(provenance.normalizationMap));
    if (
      normalization.sources.join("\0") !== "@runtime/assembled" ||
      normalization.sourcesContent.length !== 1
    )
      throw new Error("unknown normalization input");
    const assembled = normalization.sourcesContent[0];
    if (assembled === undefined) throw new Error("missing assembled input");
    this.assembled = assembled;
    this.lines = { normalized: new Lines(provenance.code), assembled: new Lines(assembled) };
    const sources = new Map([...raw].map(([name, source]) => [name, new Lines(source.code)]));
    sources.set(
      provenance.entrypoint.source,
      new Lines(
        assembled.slice(
          provenance.entrypoint.assembledRange.start,
          provenance.entrypoint.assembledRange.end,
        ),
      ),
    );
    this.assembly = mapIndex(
      sourceMapSchema.parse(JSON.parse(provenance.assemblyMap)),
      this.lines.assembled,
      sources,
    );
    this.normalization = mapIndex(
      normalization,
      this.lines.normalized,
      new Map([["@runtime/assembled", this.lines.assembled]]),
    );
    this.frames = this.inputFrames();
    this.normalizedFrames = this.normalizedInputFrames();
    this.assemblyOrigins = this.indexAssemblyOrigins();
  }
  private inputFrames(): OriginFrame[] {
    return buildInputFrames(this.provenance, this.raw, this.assembled);
  }
  private normalizedInputFrames(): NormalizedFrame[] {
    return buildNormalizedFrames(this.provenance, this.assembled, this.provenance.code);
  }
  private indexAssemblyOrigins(): Map<number, Link & { occurrence: number }> {
    return indexAssemblyOrigins(
      this.assembly,
      this.provenance.generatedSpans,
      this.frames,
      this.raw,
      this.assembled,
    );
  }
  private point(offset: number, stage: UnusedStage): Link & { occurrence: number } {
    return mapPoint(
      offset,
      stage,
      this.normalization,
      this.assemblyOrigins,
      this.normalizedFrames,
      this.provenance,
      this.lines,
      this.raw,
    );
  }
  resolve(diagnostic: UnusedDiagnostic, stage: UnusedStage): UnusedRawOrigin {
    return resolveUnusedSpan(this.lines[stage], diagnostic, (offset) => this.point(offset, stage), this.raw);
  }

  coverage(stage: UnusedStage) {
    const flags = this.frames.map((frame) => new Uint8Array(frame.input.rawLength));
    const table = stage === "normalized" ? this.normalization : this.assembly;
    for (const offset of table.keys()) {
      try {
        const point = this.point(offset, stage);
        const selected = flags[point.occurrence];
        if (selected) selected[point.offset] = 1;
      } catch {
        /* 未帰属点はcoveredへ昇格せず残す。 */
      }
    }
    return this.frames.map((frame, index) => {
      const units = flags[index];
      if (!units) throw new Error("missing coverage frame");
      let mapped = 0;
      for (const unit of units) mapped += unit;
      return {
        occurrence: frame.input.occurrence,
        sourcePath: frame.input.sourcePath,
        sourceSha256: frame.input.sourceSha256,
        rawUtf16: units.length,
        mappedUtf16: mapped,
        uncoveredUtf16: units.length - mapped,
        transformOut: frame.input.transformRemovals,
      };
    });
  }
}

export function physicalUnusedSource(bytes: Uint8Array): RawUnusedSource {
  return {
    code: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes),
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}
