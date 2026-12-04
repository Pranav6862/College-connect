/**
 * concurrency.js — bounded parallel requests.
 *
 * mapConcurrent(items, limit, task) runs `task` for every item but keeps at most
 * `limit` requests in flight, so loading a workspace cannot open 13 parallel
 * connections and exhaust the server pool.
 */
// Per-operation concurrency, with stable result ordering and no cross-user cache.
export async function mapConcurrent(items, limit, task) {
  if (!Number.isInteger(limit) || limit < 1)
    throw new Error("Invalid concurrency limit");
  const output = new Array(items.length);
  let next = 0;
  let failure;
  async function worker() {
    while (!failure && next < items.length) {
      const index = next++;
      try {
        output[index] = await task(items[index], index);
      } catch (error) {
        failure = error;
        throw error;
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
  return output;
}
