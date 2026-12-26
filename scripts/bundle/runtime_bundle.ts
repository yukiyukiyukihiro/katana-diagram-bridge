export type RuntimeBundleName = "mermaid" | "drawio" | "zenuml" | "mathjax";

export type RuntimeFragmentTransform =
  | "verbatim"
  | "drawio-runtime-adapter-without-installer"
  | "drawio-render-without-auto-call";

export interface RuntimeFragment {
  readonly label: string;
  readonly sourcePath: string;
  readonly transform: RuntimeFragmentTransform;
}

export interface RuntimeFragmentGroup extends RuntimeFragment {
  readonly parts?: readonly RuntimeFragment[];
}

export class RuntimeBundleDefinition {
  readonly fragments: readonly RuntimeFragment[];

  constructor(
    readonly name: RuntimeBundleName,
    readonly outputFile: string,
    fragments: readonly RuntimeFragmentGroup[],
    readonly entrypoint: string,
    readonly bundledEntryPath: string | null = null,
  ) {
    // 通常生成・ソースマップ・入力の追跡は同じ物理ファイル順を使う。
    this.fragments = fragments.flatMap(({ parts, ...first }) => [first, ...(parts ?? [])]);
  }
}

export const RuntimeFragmentFactory = {
  verbatim(label: string, sourcePath: string): RuntimeFragment {
    return {
      label,
      sourcePath,
      transform: "verbatim",
    };
  },

  transformed(
    label: string,
    sourcePath: string,
    transform: RuntimeFragmentTransform,
  ): RuntimeFragment {
    return {
      label,
      sourcePath,
      transform,
    };
  },
};
