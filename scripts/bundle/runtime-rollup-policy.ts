import type { RollupLog } from "rollup";
import type { RuntimeBundleDefinition } from "./runtime_bundle";

export function iifeName(definition: RuntimeBundleDefinition): string {
  if (definition.name === "mermaid") {
    return "KatanaMermaidRuntimeBundle";
  }
  if (definition.name === "drawio") {
    return "KatanaDrawioRuntimeBundle";
  }
  if (definition.name === "zenuml") {
    return "KatanaZenumlRuntimeBundle";
  }
  return "KatanaMathJaxRuntimeBundle";
}

export function handleWarning(warning: RollupLog, warn: (warning: RollupLog) => void): void {
  if (warning.code === "MODULE_LEVEL_DIRECTIVE") {
    return;
  }
  if (isMathJaxModuleWarning(warning)) {
    return;
  }
  warn(warning);
}

function isMathJaxModuleWarning(warning: RollupLog): boolean {
  const id = warning.id;
  if (warning.code === "THIS_IS_UNDEFINED" && id !== undefined) {
    return id.includes("node_modules/@mathjax/src/");
  }
  const ids = warning.ids;
  if (warning.code === "CIRCULAR_DEPENDENCY" && Array.isArray(ids)) {
    return ids.every((entry) => entry.includes("node_modules/@mathjax/src/"));
  }
  return false;
}
