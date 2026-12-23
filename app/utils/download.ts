/** Enregistre un fichier créé dans la page. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function fileNameFor(title: string, extension: string): string {
  const slug = title.normalize('NFKD').replace(/[\u0300-\u036F]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
  return `${slug || 'tierlist'}.${extension}`
}

/** « 820 KB », « 7.9 MB », « 44 MB ». */
export function formatBytes(bytes: number): string {
  if (bytes < 1000 * 1000) return `${Math.max(1, Math.round(bytes / 1000))} KB`
  const mb = bytes / (1000 * 1000)
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`
}
