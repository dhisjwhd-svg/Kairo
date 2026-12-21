const REQUIRED_METHODS = ["search", "details", "episodes", "resolve"];

export class ModuleRegistry {
  constructor() {
    this.adapters = new Map();
  }

  register(adapter) {
    if (!adapter || !adapter.manifest) throw new Error("A source manifest is required.");
    const manifest = adapter.manifest;
    if (!/^[a-z0-9][a-z0-9-]{2,63}$/.test(manifest.id || "")) {
      throw new Error("The source ID must use 3–64 lowercase letters, numbers or hyphens.");
    }
    if (!manifest.name || !manifest.version) throw new Error("The source name and version are required.");
    for (const method of REQUIRED_METHODS) {
      if (typeof adapter[method] !== "function") throw new Error("Source is missing " + method + "().");
    }
    if (this.adapters.has(manifest.id)) throw new Error("That source ID is already registered.");
    this.adapters.set(manifest.id, Object.freeze(adapter));
    return adapter;
  }

  get(id) {
    return this.adapters.get(id) || null;
  }

  list() {
    return [...this.adapters.values()].map((adapter) => adapter.manifest);
  }
}