import { describe, expect, it } from 'vitest'
import { parseQrInput, sanitizeDownloadName } from './qr'

describe('QR input parsing', () => {
  it('reads opaque token from an application scan URL', () => {
    expect(parseQrInput('https://app.example/scan?qr=LAQ-AbCd_123')).toEqual({
      kind: 'qr',
      token: 'LAQ-AbCd_123',
    })
  })

  it('accepts a raw opaque QR token', () => {
    expect(parseQrInput('LAQ-AbCd_123')).toEqual({
      kind: 'qr',
      token: 'LAQ-AbCd_123',
    })
  })

  it('uses asset code as manual fallback', () => {
    expect(parseQrInput(' LAN-2026-00001 ')).toEqual({
      kind: 'asset_code',
      code: 'LAN-2026-00001',
    })
  })

  it('rejects empty input and sanitizes download names', () => {
    expect(parseQrInput('   ')).toBeNull()
    expect(sanitizeDownloadName('LAN / 2026 #1')).toBe('lan-2026-1')
  })
})
