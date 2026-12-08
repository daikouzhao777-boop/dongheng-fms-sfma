/**
 * 轻量化 LRU 关键点缓存：避免重复分析同一张示例图或频繁切换预设时重复跑 WASM 推理。
 */
export function createPoseResultCache<T>(maxEntries = 16) {
  const limit =
    typeof maxEntries === 'number' && Number.isFinite(maxEntries) && maxEntries >= 1
      ? Math.floor(maxEntries)
      : 16;
  const store = new Map<string, T>();

  function get(key: string): T | undefined {
    if (!store.has(key)) {
      return undefined;
    }
    const value = store.get(key) as T;
    // 命中后移动到队尾以维持最近最少使用顺序
    store.delete(key);
    store.set(key, value);
    return value;
  }

  function set(key: string, value: T): void {
    if (store.has(key)) {
      store.delete(key);
    }
    store.set(key, value);
    while (store.size > limit) {
      const oldestKey = store.keys().next().value;
      if (oldestKey === undefined) break;
      store.delete(oldestKey);
    }
  }

  function has(key: string): boolean {
    return store.has(key);
  }

  function del(key: string): boolean {
    return store.delete(key);
  }

  function clear(): void {
    store.clear();
  }

  function size(): number {
    return store.size;
  }

  return {
    get,
    set,
    has,
    delete: del,
    clear,
    size,
  };
}
