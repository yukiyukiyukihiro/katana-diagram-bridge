Object.defineProperty(KatanaStyle.prototype, "cssText", {
  get() {
    return Object.entries(this.values)
      .filter(([key]) => key.startsWith("--") || !/[A-Z]/.test(key))
      .map(
        ([key, value]) => `${key}: ${value}${this.getPropertyPriority(key) ? " !important" : ""}`,
      )
      .join("; ");
  },
  set(value) {
    katanaReplaceStyleCssText(this, value, true);
  },
});

Object.defineProperty(KatanaStyle.prototype, "length", {
  get() {
    return Object.keys(this.values).filter((key) => key.startsWith("--") || !/[A-Z]/.test(key))
      .length;
  },
});

KatanaStyle.prototype.item = function item(index) {
  return (
    Object.keys(this.values).filter((key) => key.startsWith("--") || !/[A-Z]/.test(key))[
      Number(index)
    ] ?? ""
  );
};

const katanaSetAttributeBase = KatanaNode.prototype.setAttribute;
function katanaSyncOwnerStyleAttribute(style, createAttribute) {
  const owner = style.ownerNode;
  if (style.suppressOwnerSync || !owner || (!createAttribute && !owner.hasAttribute("style")))
    return;
  katanaSetAttributeBase.call(owner, "style", style.cssText);
}

function katanaReplaceStyleCssText(style, value, reflectOwner) {
  const previousSuppression = style.suppressOwnerSync === true;
  style.suppressOwnerSync = true;
  try {
    for (const key of Object.keys(style.values)) style.removeProperty(key);
    style.values = {};
    style.priorities = {};
    katanaApplyCssText(style, value);
  } finally {
    style.suppressOwnerSync = previousSuppression;
  }
  if (reflectOwner) katanaSyncOwnerStyleAttribute(style, true);
}

KatanaNode.prototype.setAttribute = function setAttribute(name, value) {
  katanaSetAttributeBase.call(this, name, value);
  if (String(name).toLowerCase() === "style") {
    katanaReplaceStyleCssText(this.style, value, false);
  }
};

function katanaStyleHasProperty(style, name) {
  const key = String(name);
  const camel = katanaStyleCamelName(key);
  return (
    [key, katanaStyleKebabName(key), camel].some((candidate) =>
      Object.hasOwn(style.values, candidate),
    ) || Object.hasOwn(style, camel)
  );
}
