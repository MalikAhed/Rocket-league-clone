// Static hosting serves the .bin fallback as a raw file. Read its compressed
// sibling where supported so browsers transfer the same bytes as the local server.
export async function loadBinaryAsset(url, options) {
  const compressed = typeof DecompressionStream === 'function';
  let response = await fetch(compressed ? url + '.gz' : url, options);
  if (compressed && (response.status === 404 || response.status === 410)) {
    response = await fetch(url, options);
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    return response.arrayBuffer();
  }
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  // Some hosts apply HTTP gzip themselves. Fetch already decoded that layer.
  // A gzip file can still be HTTP-encoded, so inspect the payload's signature.
  if (!compressed || !response.body) return response.arrayBuffer();
  const reader = response.body.getReader();
  let header = new Uint8Array();
  while (header.length < 2) {
    const { value, done } = await reader.read();
    if (done) break;
    const joined = new Uint8Array(header.length + value.length);
    joined.set(header);
    joined.set(value, header.length);
    header = joined;
  }
  const stream = new ReadableStream({
    start(controller) { controller.enqueue(header); },
    async pull(controller) {
      const { value, done } = await reader.read();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    cancel(reason) { return reader.cancel(reason); },
  });
  const gzip = header[0] === 0x1f && header[1] === 0x8b;
  return new Response(gzip ? stream.pipeThrough(new DecompressionStream('gzip')) : stream).arrayBuffer();
}
