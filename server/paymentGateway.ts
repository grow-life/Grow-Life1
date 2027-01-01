import crypto from 'node:crypto';
import type { UserProfile } from '../src/types/grow-life.ts';

export type PaymentProviderName = 'razorpay' | 'cashfree' | 'sandbox';
export type CashfreeEnv = 'sandbox' | 'production';

export interface PaymentGatewayCapabilities {
  provider: PaymentProviderName;
  livePaymentsEnabled: boolean;
  razorpayKeyId: string | null;
  cashfreeEnv: CashfreeEnv | null;
}

export interface GatewayOrderCreationResult {
  provider: PaymentProviderName;
  providerOrderId?: string;
  paymentSessionId?: string;
  razorpayKeyId?: string;
  cashfreeEnv?: CashfreeEnv;
}

export interface GatewayVerificationProof {
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  cashfreeOrderId?: string;
}

export interface GatewayVerificationOutcome {
  verified: boolean;
  providerPaymentId?: string;
  paymentMethodLabel?: string;
  errorMessage?: string;
  statusCode?: number;
}

function getRazorpayConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '';
  return {
    configured: Boolean(keyId && keySecret),
    keyId,
    keySecret,
    webhookSecret,
  };
}

function getCashfreeConfig() {
  const appId = process.env.CASHFREE_APP_ID?.trim() || '';
  const secretKey = process.env.CASHFREE_SECRET_KEY?.trim() || '';
  const rawEnv = process.env.CASHFREE_ENV?.trim().toLowerCase();
  const env: CashfreeEnv = rawEnv === 'production' ? 'production' : 'sandbox';
  const baseUrl =
    env === 'production'
      ? 'https://api.cashfree.com/pg'
      : 'https://sandbox.cashfree.com/pg';
  return {
    configured: Boolean(appId && secretKey),
    appId,
    secretKey,
    env,
    baseUrl,
  };
}

export function resolvePaymentProvider(): PaymentProviderName {
  const explicit = process.env.PAYMENT_PROVIDER?.trim().toLowerCase();
  const rzp = getRazorpayConfig();
  const cf = getCashfreeConfig();

  if (explicit === 'razorpay') return rzp.configured ? 'razorpay' : 'sandbox';
  if (explicit === 'cashfree') return cf.configured ? 'cashfree' : 'sandbox';
  if (explicit === 'sandbox') return 'sandbox';

  if (rzp.configured) return 'razorpay';
  if (cf.configured) return 'cashfree';
  return 'sandbox';
}

export function getPaymentGatewayCapabilities(): PaymentGatewayCapabilities {
  const provider = resolvePaymentProvider();
  const rzp = getRazorpayConfig();
  const cf = getCashfreeConfig();
  return {
    provider,
    livePaymentsEnabled: provider === 'razorpay' || provider === 'cashfree',
    razorpayKeyId: provider === 'razorpay' ? rzp.keyId : null,
    cashfreeEnv: provider === 'cashfree' ? cf.env : null,
  };
}

function timingSafeHexOrUtf8Equal(aStr: string, bStr: string): boolean {
  const a = Buffer.from(aStr, 'utf8');
  const b = Buffer.from(bStr, 'utf8');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function createPaymentGatewayOrder(params: {
  internalOrderId: string;
  amountInr: number;
  amountPaise: number;
  kind: 'subscription' | 'booking' | 'wallet_topup';
  user: UserProfile;
}): Promise<GatewayOrderCreationResult> {
  const explicit = process.env.PAYMENT_PROVIDER?.trim().toLowerCase();
  const rzp = getRazorpayConfig();
  const cf = getCashfreeConfig();

  if (explicit === 'razorpay' && !rzp.configured) {
    throw new Error('RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be set when PAYMENT_PROVIDER=razorpay.');
  }
  if (explicit === 'cashfree' && !cf.configured) {
    throw new Error('CASHFREE_APP_ID and CASHFREE_SECRET_KEY must be set when PAYMENT_PROVIDER=cashfree.');
  }

  const provider = resolvePaymentProvider();
  if (provider === 'sandbox') {
    return { provider: 'sandbox' };
  }

  if (provider === 'razorpay') {
    const basicAuth = Buffer.from(`${rzp.keyId}:${rzp.keySecret}`, 'utf8').toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: params.amountPaise,
        currency: 'INR',
        receipt: params.internalOrderId,
        notes: {
          growLifeOrderId: params.internalOrderId,
          userId: params.user.id,
          kind: params.kind,
        },
      }),
    });
    const rawText = await resp.text();
    let parsed: Record<string, any> = {};
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, any>) : {};
    } catch {
      parsed = {};
    }
    if (!resp.ok || typeof parsed.id !== 'string') {
      const errMsg =
        parsed.error?.description ||
        parsed.error?.reason ||
        `Razorpay Orders API rejected order (${resp.status}).`;
      throw new Error(errMsg);
    }
    return {
      provider: 'razorpay',
      providerOrderId: parsed.id,
      razorpayKeyId: rzp.keyId,
    };
  }

  // Cashfree Payment Gateway Orders API v2023-08-01
  const cleanPhone = params.user.phone.replace(/^\+91/, '').replace(/\D/g, '').slice(-10) || '9876543210';
  const appUrl = process.env.APP_URL?.trim();
  const notifyUrl =
    appUrl && /^https:\/\//i.test(appUrl)
      ? `${appUrl.replace(/\/+$/, '')}/api/payments/webhook/cashfree`
      : undefined;

  const resp = await fetch(`${cf.baseUrl}/orders`, {
    method: 'POST',
    headers: {
      'x-client-id': cf.appId,
      'x-client-secret': cf.secretKey,
      'x-api-version': '2023-08-01',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      order_id: params.internalOrderId,
      order_amount: Number(params.amountInr.toFixed(2)),
      order_currency: 'INR',
      customer_details: {
        customer_id: params.user.id.replace(/[^a-zA-Z0-9_-]/g, '_'),
        customer_name: params.user.name || 'Grow-Life Member',
        customer_phone: cleanPhone,
      },
      order_note: `Grow-Life ${params.kind}`,
      ...(notifyUrl ? { order_meta: { notify_url: notifyUrl } } : {}),
    }),
  });
  const rawText = await resp.text();
  let parsed: Record<string, any> = {};
  try {
    parsed = rawText ? (JSON.parse(rawText) as Record<string, any>) : {};
  } catch {
    parsed = {};
  }
  if (!resp.ok || typeof parsed.payment_session_id !== 'string') {
    const errMsg =
      typeof parsed.message === 'string'
        ? parsed.message
        : `Cashfree Orders API rejected order (${resp.status}).`;
    throw new Error(errMsg);
  }
  return {
    provider: 'cashfree',
    providerOrderId: String(parsed.cf_order_id || params.internalOrderId),
    paymentSessionId: parsed.payment_session_id,
    cashfreeEnv: cf.env,
  };
}

export function verifyRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  keySecret?: string;
}): boolean {
  const secret = params.keySecret ?? getRazorpayConfig().keySecret;
  if (!secret || !params.razorpayOrderId || !params.razorpayPaymentId || !params.razorpaySignature) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest('hex');
  return timingSafeHexOrUtf8Equal(params.razorpaySignature.trim(), expected);
}

export async function verifyGatewayOrderCompletion(params: {
  provider: PaymentProviderName;
  internalOrderId: string;
  providerOrderId?: string;
  amountInr: number;
  proof: GatewayVerificationProof;
}): Promise<GatewayVerificationOutcome> {
  if (params.provider === 'sandbox') {
    return { verified: true };
  }

  if (params.provider === 'razorpay') {
    const rzpOrderId = (params.proof.razorpayOrderId || '').trim();
    const rzpPaymentId = (params.proof.razorpayPaymentId || '').trim();
    const rzpSignature = (params.proof.razorpaySignature || '').trim();

    if (!rzpOrderId || !rzpPaymentId || !rzpSignature) {
      return {
        verified: false,
        statusCode: 400,
        errorMessage: 'Razorpay payment_id, order_id, and signature are required to verify checkout.',
      };
    }
    if (params.providerOrderId && rzpOrderId !== params.providerOrderId) {
      return {
        verified: false,
        statusCode: 400,
        errorMessage: 'Razorpay order ID does not match the created order.',
      };
    }
    const valid = verifyRazorpayPaymentSignature({
      razorpayOrderId: rzpOrderId,
      razorpayPaymentId: rzpPaymentId,
      razorpaySignature: rzpSignature,
    });
    if (!valid) {
      return {
        verified: false,
        statusCode: 400,
        errorMessage: 'Razorpay payment signature verification failed.',
      };
    }
    return {
      verified: true,
      providerPaymentId: rzpPaymentId,
      paymentMethodLabel: 'Razorpay Checkout',
    };
  }

  // Cashfree server-side verification via GET /pg/orders/{order_id}/payments
  const cf = getCashfreeConfig();
  if (!cf.configured) {
    return {
      verified: false,
      statusCode: 503,
      errorMessage: 'Cashfree gateway credentials are not configured on server.',
    };
  }

  const lookupOrderId = params.internalOrderId;
  const resp = await fetch(
    `${cf.baseUrl}/orders/${encodeURIComponent(lookupOrderId)}/payments`,
    {
      method: 'GET',
      headers: {
        'x-client-id': cf.appId,
        'x-client-secret': cf.secretKey,
        'x-api-version': '2023-08-01',
      },
    },
  );
  const rawText = await resp.text();
  let parsed: unknown = [];
  try {
    parsed = rawText ? JSON.parse(rawText) : [];
  } catch {
    parsed = [];
  }
  if (!resp.ok) {
    return {
      verified: false,
      statusCode: 502,
      errorMessage: `Unable to verify Cashfree order status (${resp.status}).`,
    };
  }

  const paymentsList = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as Record<string, unknown>)?.data)
      ? ((parsed as Record<string, unknown>).data as unknown[])
      : [];

  const successful = paymentsList.find((item: any) => {
    const status = String(item?.payment_status || '').toUpperCase();
    const amt = Number(item?.payment_amount ?? item?.order_amount ?? 0);
    return status === 'SUCCESS' && amt + 0.01 >= params.amountInr;
  }) as Record<string, any> | undefined;

  if (!successful) {
    return {
      verified: false,
      statusCode: 402,
      errorMessage: 'Payment has not completed on Cashfree yet. Complete checkout and retry verification.',
    };
  }

  const paymentGroup = typeof successful.payment_group === 'string' ? successful.payment_group : 'Cashfree';
  return {
    verified: true,
    providerPaymentId: String(successful.cf_payment_id || `cf_pay_${lookupOrderId.slice(-8)}`),
    paymentMethodLabel: `Cashfree (${paymentGroup.toUpperCase()})`,
  };
}

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer | string,
  headerSignature: string | undefined,
): boolean {
  const secret = getRazorpayConfig().webhookSecret;
  if (!secret || !headerSignature) return false;
  const payload = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8');
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return timingSafeHexOrUtf8Equal(headerSignature.trim(), expected);
}

export function verifyCashfreeWebhookSignature(
  rawBody: Buffer | string,
  timestampHeader: string | undefined,
  signatureHeader: string | undefined,
): boolean {
  const secret = getCashfreeConfig().secretKey;
  if (!secret || !timestampHeader || !signatureHeader) return false;
  const payloadStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;
  const signedPayload = `${timestampHeader}${payloadStr}`;
  const expected = crypto.createHmac('sha256', secret).update(signedPayload, 'utf8').digest('base64');
  return timingSafeHexOrUtf8Equal(signatureHeader.trim(), expected);
}
