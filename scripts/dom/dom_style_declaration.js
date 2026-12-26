class KatanaStyle {
  constructor() {
    this.values = {};
  }
  setProperty(name, value) {
    this.values[String(name)] = String(value);
  }
  getPropertyValue(name) {
    return this.values[String(name)] ?? "";
  }
  removeProperty(name) {
    const value = this.getPropertyValue(name);
    delete this.values[String(name)];
    return value;
  }
  set mixBlendMode(value) {
    this.setProperty("mix-blend-mode", value);
  }
  get mixBlendMode() {
    return this.getPropertyValue("mix-blend-mode");
  }
  get cssText() {
    return Object.entries(this.values)
      .map(([key, value]) => `${key}: ${value};`)
      .join(" ");
  }
  clone() {
    const cloned = new KatanaStyle();
    cloned.values = { ...this.values };
    return cloned;
  }
}

class KatanaCSSRule {
  constructor(cssText) {
    const source = String(cssText);
    const match = source.match(/^\s*([^{}]+?)\s*\{([\s\S]*)\}\s*$/);
    this.selectorText = match?.[1]?.trim() ?? "";
    this.style = new KatanaStyle();
    this.rawCssText = source;
    if (match) {
      katanaApplyCssText(this.style, match[2]);
    }
  }
  get cssText() {
    if (this.selectorText.length === 0) {
      return this.rawCssText;
    }
    return `${this.selectorText} { ${this.style.cssText} }`;
  }
}

class KatanaCSSStyleSheet {
  constructor() {
    this.cssRules = [];
  }
  insertRule(rule, index = this.cssRules.length) {
    const insertIndex = katanaCssRuleInsertIndex(index, this.cssRules.length);
    this.cssRules.splice(insertIndex, 0, new KatanaCSSRule(rule));
    return insertIndex;
  }
  replaceSync(cssText) {
    this.cssRules = katanaStyleSheetRuleTexts(cssText).map((it) => new KatanaCSSRule(it));
  }
}

function katanaCssRuleInsertIndex(index, length) {
  const parsed = Number(index);
  if (!Number.isFinite(parsed)) {
    return length;
  }
  return Math.max(0, Math.min(Math.trunc(parsed), length));
}

function katanaStyleSheetRuleTexts(cssText) {
  const source = String(cssText ?? "").trim();
  if (source.length === 0) {
    return [];
  }
  return source.match(/[^{}]+\{[^{}]*\}/g) ?? [source];
}

globalThis.CSSStyleSheet = KatanaCSSStyleSheet;

globalThis.getComputedStyle = (node) => ({
  getPropertyValue(name) {
    return node?.style?.getPropertyValue?.(name) ?? "";
  },
});
