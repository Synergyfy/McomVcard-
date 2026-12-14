import { decryptMcomToken, encryptMcomToken } from './mcom-crypto.util'

describe('MCOM token envelope (SEC-22)', () => {
  const originalEncryptionKey = process.env.MCOM_TOKEN_ENCRYPTION_KEY
  const originalJwtSecret = process.env.JWT_SECRET

  afterEach(() => {
    if (originalEncryptionKey === undefined) delete process.env.MCOM_TOKEN_ENCRYPTION_KEY
    else process.env.MCOM_TOKEN_ENCRYPTION_KEY = originalEncryptionKey
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET
    else process.env.JWT_SECRET = originalJwtSecret
  })

  it('round-trips a token with an explicit secret', () => {
    const token = 'central-refresh-token-with-unicode-£-and-symbols'
    const encrypted = encryptMcomToken(token, 'a-strong-secret')

    expect(encrypted).not.toContain(token)
    expect(encrypted.split(':')).toHaveLength(3)
    expect(decryptMcomToken(encrypted, 'a-strong-secret')).toBe(token)
  })

  it('produces a different ciphertext for every encryption (random IV)', () => {
    const a = encryptMcomToken('same-value', 'a-strong-secret')
    const b = encryptMcomToken('same-value', 'a-strong-secret')

    expect(a).not.toBe(b)
    expect(decryptMcomToken(a, 'a-strong-secret')).toBe('same-value')
    expect(decryptMcomToken(b, 'a-strong-secret')).toBe('same-value')
  })

  it('fails to decrypt with the wrong key', () => {
    const encrypted = encryptMcomToken('secret-token', 'key-one')

    expect(() => decryptMcomToken(encrypted, 'key-two')).toThrow()
  })

  it('fails fast when no key is configured', () => {
    delete process.env.MCOM_TOKEN_ENCRYPTION_KEY
    delete process.env.JWT_SECRET

    expect(() => encryptMcomToken('token')).toThrow(/must be configured/)
  })
})
