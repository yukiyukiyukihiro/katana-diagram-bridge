Object.defineProperties(KatanaNode.prototype, {
  childNodes: katanaDomBackedProperty("_childNodes", []),
  parentNode: katanaDomBackedProperty("_parentNode", null),
  attributes: katanaDomBackedProperty("_attributes", []),
  nodeType: katanaDomBackedProperty("_nodeType", 1),
  nodeName: katanaDomBackedProperty("_nodeName", ""),
});

function katanaDomBackedProperty(field, fallback) {
  return {
    configurable: true,
    get() {
      return this[field] ?? fallback;
    },
    set(value) {
      this[field] = value;
    },
  };
}

function katanaFirstQuerySelectorResult(node, selector) {
  return node.querySelectorAll(selector)[0] ?? null;
}

function katanaNamespaceTagDescendants(root, namespaceURI, localName) {
  const matches = [];
  katanaCollectNamespaceTagDescendants(root, namespaceURI, localName, matches);
  return matches;
}

function katanaCollectNamespaceTagDescendants(node, namespaceURI, localName, matches) {
  for (const child of node.children) {
    if (katanaMatchesNamespaceTag(child, namespaceURI, localName)) {
      matches.push(child);
    }
    katanaCollectNamespaceTagDescendants(child, namespaceURI, localName, matches);
  }
}

function katanaMatchesNamespaceTag(node, namespaceURI, localName) {
  return [
    node.nodeType === 1,
    katanaMatchesNamespace(node.namespaceURI, namespaceURI),
    katanaMatchesLocalName(node, localName),
  ].every(Boolean);
}

function katanaMatchesNamespace(nodeNamespace, namespaceURI) {
  return namespaceURI === "*" || nodeNamespace === namespaceURI;
}

function katanaMatchesLocalName(node, localName) {
  return localName === "*" || node.serializedName === localName;
}

function katanaRawNodeName(tagName) {
  return String(tagName || "");
}

function katanaPreservesNodeCase(namespaceURI) {
  return [
    katanaNamespaceIncludes(namespaceURI, "svg"),
    katanaNamespaceIncludes(namespaceURI, "xml"),
  ].includes(true);
}

function katanaNamespaceIncludes(namespaceURI, value) {
  return String(namespaceURI || "").includes(value);
}

function katanaSerializedNodeName(rawName, preservesCase) {
  return preservesCase ? rawName : rawName.toLowerCase();
}

function katanaTagNodeName(rawName, preservesCase) {
  return preservesCase || rawName.startsWith("#") ? rawName : rawName.toUpperCase();
}

function katanaNodeType(tagName) {
  return tagName === "#text" ? 3 : 1;
}

function katanaUpsertAttribute(node, normalized) {
  const attribute = node.attributeMap[normalized];
  if (attribute) {
    return attribute;
  }
  return katanaCreateAttribute(node, normalized);
}

function katanaCreateAttribute(node, normalized) {
  const attribute = { name: normalized, nodeName: normalized, value: "" };
  node.attributeMap[normalized] = attribute;
  node.attributes.push(attribute);
  return attribute;
}

function katanaSyncIdAttribute(node, normalized, value) {
  if (normalized === "id") {
    node.id = String(value);
  }
}

function katanaSyncClassAttribute(node, normalized, value) {
  if (normalized === "class") {
    node.className = String(value);
  }
}
