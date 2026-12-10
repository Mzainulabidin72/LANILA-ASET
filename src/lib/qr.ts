export function parseQrInput(raw: string): { kind: 'qr'; token: string } | { kind: 'asset_code'; code: string } | null {
  const text = raw.trim()
  if (!text) return null

  try {
    const url = new URL(text)
    const token = url.searchParams.get('qr')
    if (token) return { kind: 'qr', token }
  } catch {
    // Bukan URL; diperlakukan sebagai kode aset atau token QR mentah.
  }

  if (/^LAQ-[A-Za-z0-9_-]+$/.test(text)) return { kind: 'qr', token: text }
  return { kind: 'asset_code', code: text }
}

export function sanitizeDownloadName(value: string): string {
  return value.replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'aset'
}

export function downloadQrSvg(container: HTMLElement, fileName: string): void {
  const svg = container.querySelector('svg')
  if (!svg) throw new Error('Pratinjau QR tidak tersedia.')
  const source = new XMLSerializer().serializeToString(svg)
  const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${sanitizeDownloadName(fileName)}-qr.svg`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export async function downloadQrPng(container: HTMLElement, fileName: string): Promise<void> {
  const svg = container.querySelector('svg')
  if (!svg) throw new Error('Pratinjau QR tidak tersedia.')
  const source = new XMLSerializer().serializeToString(svg)
  const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('Gambar QR gagal dibuat.'))
      img.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 1024
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas tidak tersedia.')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const png = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => b ? resolve(b) : reject(new Error('PNG gagal dibuat.')), 'image/png'))
    const pngUrl = URL.createObjectURL(png)
    const link = document.createElement('a')
    link.href = pngUrl
    link.download = `${sanitizeDownloadName(fileName)}-qr.png`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(pngUrl)
  } finally {
    URL.revokeObjectURL(url)
  }
}
