// Independent dirty sources share one best-effort browser unload warning.
export function createUnsavedWorkGuard(target) {
  const sources = new Set();
  const warn = event => { event.preventDefault(); event.returnValue = ''; };
  return {
    set(source, dirty) {
      const previouslyDirty = sources.size > 0;
      if (dirty) sources.add(source); else sources.delete(source);
      if (previouslyDirty === (sources.size > 0)) return;
      if (sources.size) target?.addEventListener('beforeunload', warn);
      else target?.removeEventListener('beforeunload', warn);
    }
  };
}
export const unsavedWork = createUnsavedWorkGuard(globalThis.window);

// Track complete-session backups, not CSV/image exports or cosmetic UI changes.
export function createPreservationTracker() {
  let identity = null, revision = 0, downloaded = -1, cloud = -1, hasHistory = false;
  return {
    observe(next, realHistory) {
      if (!identity || next.length !== identity.length || next.some((value, index) => !Object.is(value, identity[index]))) {
        revision++; identity = next.slice();
      }
      hasHistory = realHistory;
    },
    get revision() { return revision; },
    get unsaved() { return hasHistory && downloaded !== revision && cloud !== revision; },
    downloaded(value = revision) { downloaded = value; },
    cloudSaved(value = revision) { cloud = value; },
    clearCloud() { cloud = -1; }
  };
}