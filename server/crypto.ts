import crypto from 'node:crypto';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const PAYMENT_SECRET =
  process.env.PAYMENT_WEBHOOK_SECRET && process.env.PAYMENT_WEBHOOK_SECRET.length >= 16
    ? process.env.PAYMENT_WEBHOOK_SECRET
    : crypto.randomBytes(32).toString('hex');

const RAW_HIPAA_KEY = process.env.HIPAA_ENCRYPTION_KEY?.trim();
const HIPAA_KEY: Buffer =
  RAW_HIPAA_KEY && RAW_HIPAA_KEY.length >= 16
    ? crypto.scryptSync(RAW_HIPAA_KEY, 'grow-life-hipaa-salt-v1', 32)
    : crypto.randomBytes(32);

export const HIPAA_KEY_FINGERPRINT = crypto
  .createHash('sha256')
  .update(HIPAA_KEY)
  .digest('hex')
  .slice(0, 16);

export interface EncryptedBlob {
  ciphertext: string;
  ivHex: string;
  authTagHex: string;
  keyFingerprint: string;
  algorithm: 'aes-256-gcm';
}

export function encryptPHI(plaintext: string): EncryptedBlob {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', HIPAA_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    ciphertext: encrypted.toString('base64'),
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
    keyFingerprint: HIPAA_KEY_FINGERPRINT,
    algorithm: 'aes-256-gcm',
  };
}

export function decryptPHI(blob: {
  ciphertext: string;
  ivHex: string;
  authTagHex: string;
}): string {
  const iv = Buffer.from(blob.ivHex, 'hex');
  const authTag = Buffer.from(blob.authTagHex, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', HIPAA_KEY, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(blob.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export interface SessionTokenPayload {
  uid: string;
  role: 'patient' | 'staff' | 'admin';
  phone: string;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionTokenPayload, 'exp'>): string {
  const fullPayload: SessionTokenPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionTokenPayload;
    if (!parsed || typeof parsed.uid !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function hashOtpCode(phone: string, otp: string): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${phone}:${otp}`)
    .digest('hex');
}

export function signPaymentOrder(orderId: string, amountPaise: number, userId: string): string {
  return crypto
    .createHmac('sha256', PAYMENT_SECRET)
    .update(`${orderId}|${amountPaise}|${userId}`)
    .digest('hex');
}

export function verifyPaymentOrderSignature(
  orderId: string,
  amountPaise: number,
  userId: string,
  signature: string,
): boolean {
  if (!signature || typeof signature !== 'string') return false;
  const expected = signPaymentOrder(orderId, amountPaise, userId);
  const a = Buffer.from(signature, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export interface ConsentQrTokenPayload {
  kind: 'grow_life_consent_qr';
  visitId: string;
  consentId: string;
  side: 'patient' | 'staff';
  signerUserId: string;
  exp: number;
}

export function signConsentQrToken(
  payload: Omit<ConsentQrTokenPayload, 'kind' | 'exp'>,
  ttlMs = 1000 * 60 * 30,
): string {
  const fullPayload: ConsentQrTokenPayload = {
    kind: 'grow_life_consent_qr',
    ...payload,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`consent-qr:${encoded}`)
    .digest('base64url');
  return `GRWLQR1.${encoded}.${sig}`;
}

export function verifyConsentQrToken(token: string): ConsentQrTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== 'GRWLQR1') return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`consent-qr:${encoded}`)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as ConsentQrTokenPayload;
    if (
      !parsed ||
      parsed.kind !== 'grow_life_consent_qr' ||
      typeof parsed.visitId !== 'string' ||
      typeof parsed.consentId !== 'string' ||
      (parsed.side !== 'patient' && parsed.side !== 'staff') ||
      typeof parsed.signerUserId !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface IdentityQrTokenPayload {
  kind: 'grow_life_id_qr';
  uid: string;
  role: 'patient' | 'staff' | 'admin';
  phone: string;
  nonce: string;
  iat: number;
  exp: number;
}

export function signIdentityQrToken(
  payload: Omit<IdentityQrTokenPayload, 'kind' | 'nonce' | 'iat' | 'exp'>,
  ttlMs = 1000 * 60 * 60 * 24,
): { token: string; expiresAt: string } {
  const now = Date.now();
  const exp = now + ttlMs;
  const fullPayload: IdentityQrTokenPayload = {
    kind: 'grow_life_id_qr',
    ...payload,
    nonce: crypto.randomBytes(6).toString('hex'),
    iat: now,
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`id-qr:${encoded}`)
    .digest('base64url');
  return {
    token: `GRWLID1.${encoded}.${sig}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

export function verifyIdentityQrToken(token: string): IdentityQrTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== 'GRWLID1') return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`id-qr:${encoded}`)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as IdentityQrTokenPayload;
    if (
      !parsed ||
      parsed.kind !== 'grow_life_id_qr' ||
      typeof parsed.uid !== 'string' ||
      (parsed.role !== 'patient' && parsed.role !== 'staff' && parsed.role !== 'admin') ||
      typeof parsed.phone !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isValidEcdsaP256Spki(publicKeySpkiBase64: string): boolean {
  if (!publicKeySpkiBase64 || typeof publicKeySpkiBase64 !== 'string') return false;
  if (publicKeySpkiBase64.length < 60 || publicKeySpkiBase64.length > 512) return false;
  try {
    const der = Buffer.from(publicKeySpkiBase64, 'base64');
    const keyObj = crypto.createPublicKey({ key: der, format: 'der', type: 'spki' });
    return (
      keyObj.asymmetricKeyType === 'ec' &&
      keyObj.asymmetricKeyDetails?.namedCurve === 'prime256v1'
    );
  } catch {
    return false;
  }
}

export function verifyEcdsaP256Signature(
  publicKeySpkiBase64: string,
  payload: string,
  signatureBase64: string,
): boolean {
  if (!publicKeySpkiBase64 || !payload || !signatureBase64) return false;
  try {
    const der = Buffer.from(publicKeySpkiBase64, 'base64');
    const keyObj = crypto.createPublicKey({ key: der, format: 'der', type: 'spki' });
    if (
      keyObj.asymmetricKeyType !== 'ec' ||
      keyObj.asymmetricKeyDetails?.namedCurve !== 'prime256v1'
    ) {
      return false;
    }
    const sigBuf = Buffer.from(signatureBase64, 'base64');
    const dataBuf = Buffer.from(payload, 'utf8');
    const dsaEncoding = sigBuf.length === 64 ? 'ieee-p1363' : 'der';
    return crypto.verify('sha256', dataBuf, { key: keyObj, dsaEncoding }, sigBuf);
  } catch {
    return false;
  }
}

