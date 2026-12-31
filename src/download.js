// Pages can gzip assets. The browser returns decoded chunks, so use the original
// file size from the catalog, not the compressed Content-Length header.
export async function readTransfer(response, total, onProgress, kind = 'GLB', chunks) {
  if (!response.ok) throw Error(kind + ' request failed: HTTP ' + response.status)
  const mismatch = () => Error('The ' + kind + ' does not match its published size')
  if (!response.body?.getReader) {
    const data = await response.arrayBuffer()
    if (data.byteLength !== total) throw mismatch()
    onProgress(total)
    return data
  }
  const bytes = new Uint8Array(total)
  const reader = response.body.getReader()
  let loaded = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (loaded + value.byteLength > total) {
        await reader.cancel()
        throw mismatch()
      }
      bytes.set(value, loaded)
      loaded += value.byteLength
      chunks?.(bytes, loaded)
      if (loaded < total) onProgress(loaded)
    }
  } finally {
    reader.releaseLock()
  }
  if (loaded !== total) throw mismatch()
  onProgress(total)
  return bytes.buffer
}

export function transferLabel(loaded, total) {
  const scale = total >= 1e6 ? 1e6 : 1000
  const unit = scale === 1e6 ? ' MB' : ' KB'
  const format = (n) => (n / scale).toFixed(scale === 1e6 ? 2 : 1) + unit
  return {
    amount: format(loaded) + ' / ' + format(total),
    percent: Math.floor((loaded / total) * 100) + '%',
  }
}

// Restore the exact binary representation of each accessor. The table at
// the end contains geometry lanes, then optional shared byte ranges.
export function restoreModel(buffer, meta, base) {
  if (!meta.tableBytes) return buffer
  const lanes = meta.laneBytes || 0
  if (
    lanes % 12 ||
    lanes > meta.tableBytes ||
    meta.tableBytes % 12 ||
    buffer.byteLength !== meta.bytes + meta.tableBytes
  )
    throw Error('Invalid model table')
  const target = new Uint8Array(buffer, 0, meta.bytes)
  const table = new DataView(buffer, meta.bytes)
  let scratch = new Uint8Array(0)
  for (let i = 0; i < lanes; i += 12) {
    const offset = table.getUint32(i, true),
      length = table.getUint32(i + 4, true),
      stride = table.getUint32(i + 8, true)
    if (!stride || stride > 64 || length % stride || offset + length > target.length)
      throw Error('Invalid geometry block')
    if (scratch.length < length) scratch = new Uint8Array(length)
    scratch.set(target.subarray(offset, offset + length))
    let index = 0
    for (let lane = 0; lane < stride; lane++) {
      let previous = 0
      for (let j = offset + lane; j < offset + length; j += stride) {
        previous = (previous + scratch[index++]) & 255
        target[j] = previous
      }
    }
  }
  for (let i = lanes; i < table.byteLength; i += 12) {
    const source = table.getUint32(i, true),
      offset = table.getUint32(i + 4, true),
      count = table.getUint32(i + 8, true)
    if (!base || source + count > base.length) throw Error('Missing shared bytes')
    target.set(base.subarray(source, source + count), offset)
  }
  return buffer.transferToFixedLength?.(meta.bytes) ?? buffer.slice(0, meta.bytes)
}

export function transferSize(meta) {
  return meta.streamBytes && typeof DecompressionStream === 'function' ? meta.streamBytes : meta.bytes
}

export async function fetchModel(
  url,
  meta,
  signal,
  onProgress,
  base,
  streamFetch = fetch,
  chunks,
  onFallback,
) {
  if (meta.streamBytes && typeof DecompressionStream === 'function') {
    const path = './stream/' + meta.id + '.bin?v=' + (meta.streamVersion || meta.version)
    try {
      const response = await streamFetch(path, { signal })
      if (!response.ok || !response.body) throw Error('Stream unavailable')
      let received = 0
      const count = new TransformStream({
        transform(chunk, controller) {
          received += chunk.byteLength
          onProgress(received)
          controller.enqueue(chunk)
        },
      })
      const stream = response.body.pipeThrough(count).pipeThrough(new DecompressionStream('gzip'))
      const data = await readTransfer(
        new Response(stream),
        meta.bytes + (meta.tableBytes || 0),
        () => {},
        'GLB',
        chunks,
      )
      if (received !== meta.streamBytes) throw Error('Unexpected stream size')
      return restoreModel(data, meta, base ? new Uint8Array(await base) : null)
    } catch (error) {
      signal.throwIfAborted()
      onFallback?.()
      // A stale cache or missing compression support must not block the GLB.
      console.warn('Falling back to ' + meta.filename, error)
    }
  }
  return readTransfer(await fetch(url, { signal }), meta.bytes, (n) =>
    onProgress(Math.round((transferSize(meta) * n) / meta.bytes)),
  )
}
