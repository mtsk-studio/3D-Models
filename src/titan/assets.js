import equipmentURL from './equipment.bin?url'
const links = import.meta.glob('./Titan_*.bin', { query: '?url', import: 'default', eager: true })
export function openAssets(signal) {
  async function fetchData(url) {
    const response = await fetch(url, { signal })
    if (!response.ok) throw Error('TITAN data unavailable: ' + response.status)
    return response.arrayBuffer()
  }
  return {
    fetchPack: () => fetchData(equipmentURL),
    fetchDownload: (name) => fetchData(links['./' + name + '.bin']),
  }
}
