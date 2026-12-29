export function toMs(iso: string | null | undefined): number {
  if (!iso) return 0
  const t = Date.parse(iso)
  return Number.isFinite(t) ? t : 0
}

export function isValidIso(iso: unknown): iso is string {
  return typeof iso === 'string' && iso.length > 0 && Number.isFinite(Date.parse(iso))
}
