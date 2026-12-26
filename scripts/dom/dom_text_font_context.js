const KATANA_TEXT_FONT_WEIGHTS = {
  thin: 100,
  normal: 400,
  bold: 700,
  heavy: 900,
  minimum: 1,
  maximum: 1000,
};
const KATANA_RELATIVE_FONT_WEIGHT_BOUNDARIES = { normal: 350, bold: 550, heavy: 750 };

const KATANA_DEFAULT_TEXT_FONT = {
  family: "trebuchet ms, verdana, arial, sans-serif",
  size: 16,
  weight: KATANA_TEXT_FONT_WEIGHTS.normal,
  italic: false,
  anchor: "start",
  letterSpacing: "normal",
  fontFeatureSettings: "normal",
  fontVariationSettings: "normal",
  nativeAdvanceEligible: true,
  dominantBaseline: "auto",
};

function katanaTextFontContext(node) {
  const css = katanaCssText(node);
  const ancestors = [];
  for (let parent = node.parentNode; parent; parent = parent.parentNode) {
    ancestors.push(parent);
  }
  const inherited = ancestors
    .reverse()
    .reduce((font, parent) => katanaResolveTextFont(parent, font, css), KATANA_DEFAULT_TEXT_FONT);
  return { css, inherited };
}

function katanaOwnTextFontValue(node, name, css) {
  return String(
    katanaCascadedStyleValue(node, name, css) || node.getAttribute?.(name) || "",
  ).trim();
}

function katanaInheritedTextValue(value, inherited, initial) {
  const keyword = value.toLowerCase();
  if (!value || ["inherit", "unset"].includes(keyword)) return inherited;
  return keyword === "initial" ? initial : value;
}

function katanaResolveTextFont(node, inherited, css) {
  if (node.nodeType === 3) return inherited;
  const metrics = katanaResolvedTextFontMetrics(node, inherited, css);
  return {
    ...metrics,
    anchor: katanaInheritedTextValue(
      katanaOwnTextFontValue(node, "text-anchor", css),
      inherited.anchor,
      "start",
    ),
    dominantBaseline: katanaInheritedTextValue(
      katanaOwnTextFontValue(node, "dominant-baseline", css),
      inherited.dominantBaseline,
      "auto",
    ),
    ...katanaTextAdvanceProperties(node, inherited, css),
  };
}

function katanaResolvedTextFontMetrics(node, inherited, css, preserveLegacySize = false) {
  if (node.nodeType === 3) return inherited;
  const value = (name) => katanaOwnTextFontValue(node, name, css);
  const style = katanaInheritedTextValue(
    value("font-style"),
    inherited.italic ? "italic" : "normal",
    "normal",
  );
  const family = katanaInheritedTextValue(
    katanaResolvedTextFamilyValue(node, value("font-family"), css),
    inherited.family,
    KATANA_DEFAULT_TEXT_FONT.family,
  );
  const weight = katanaResolvedTextFontWeight(value("font-weight"), inherited.weight);
  const italic = /^(italic|oblique)(\s|$)/i.test(style);
  return {
    family,
    size: katanaResolvedTextFontSize(value("font-size"), inherited, preserveLegacySize),
    weight,
    italic,
  };
}

function katanaTextAdvanceProperties(node, inherited, css) {
  if (!katanaDiagramNativeTextWidthRuntime()) {
    return {
      letterSpacing: "normal",
      fontFeatureSettings: "normal",
      fontVariationSettings: "normal",
      nativeAdvanceEligible: false,
    };
  }
  const value = (name, key) =>
    katanaInheritedTextValue(katanaOwnTextFontValue(node, name, css), inherited[key], "normal");
  const letterSpacing = value("letter-spacing", "letterSpacing");
  const fontFeatureSettings = value("font-feature-settings", "fontFeatureSettings");
  const fontVariationSettings = value("font-variation-settings", "fontVariationSettings");
  return {
    letterSpacing,
    fontFeatureSettings,
    fontVariationSettings,
    nativeAdvanceEligible: katanaNativeAdvancePropertiesAreDefault(
      letterSpacing,
      fontFeatureSettings,
      fontVariationSettings,
    ),
  };
}

function katanaNativeAdvancePropertiesAreDefault(
  letterSpacing,
  fontFeatureSettings,
  fontVariationSettings,
) {
  return (
    /^(normal|0(?:px)?)$/i.test(letterSpacing.trim()) &&
    /^(normal|)$/i.test(fontFeatureSettings.trim()) &&
    /^(normal|)$/i.test(fontVariationSettings.trim())
  );
}
