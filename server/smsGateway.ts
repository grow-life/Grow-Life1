export type SmsProviderName = 'twilio' | 'msg91' | 'sandbox';

export interface SmsGatewayStatus {
  provider: SmsProviderName;
  liveSmsEnabled: boolean;
  sandboxPreviewAllowed: boolean;
}

export interface SendOtpSmsResult {
  delivered: boolean;
  provider: SmsProviderName;
  providerMessageId?: string;
}

function getTwilioConfig() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim() || '';
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim() || '';
  const fromNumber = process.env.TWILIO_FROM_NUMBER?.trim() || '';
  const messagingServiceSid = process.env.TWILIO_MESSAGING_SERVICE_SID?.trim() || '';
  const configured = Boolean(accountSid && authToken && (fromNumber || messagingServiceSid));
  return { configured, accountSid, authToken, fromNumber, messagingServiceSid };
}

function getMsg91Config() {
  const authKey = process.env.MSG91_AUTH_KEY?.trim() || '';
  const templateId = process.env.MSG91_TEMPLATE_ID?.trim() || '';
  const senderId = process.env.MSG91_SENDER_ID?.trim() || 'GRWLIF';
  const configured = Boolean(authKey && templateId);
  return { configured, authKey, templateId, senderId };
}

export function resolveSmsProvider(): SmsProviderName {
  const explicit = process.env.OTP_PROVIDER?.trim().toLowerCase();
  const twilio = getTwilioConfig();
  const msg91 = getMsg91Config();

  if (explicit === 'twilio') return twilio.configured ? 'twilio' : 'sandbox';
  if (explicit === 'msg91') return msg91.configured ? 'msg91' : 'sandbox';
  if (explicit === 'sandbox') return 'sandbox';

  if (twilio.configured) return 'twilio';
  if (msg91.configured) return 'msg91';
  return 'sandbox';
}

export function getSmsGatewayStatus(): SmsGatewayStatus {
  const provider = resolveSmsProvider();
  const liveSmsEnabled = provider === 'twilio' || provider === 'msg91';
  const allowPreviewFlag = process.env.OTP_ALLOW_SANDBOX_PREVIEW?.trim().toLowerCase();
  const sandboxPreviewAllowed = !liveSmsEnabled && allowPreviewFlag !== 'false';
  return {
    provider,
    liveSmsEnabled,
    sandboxPreviewAllowed,
  };
}

export async function sendOtpViaSmsGateway(
  phoneE164: string,
  otp: string,
): Promise<SendOtpSmsResult> {
  const explicit = process.env.OTP_PROVIDER?.trim().toLowerCase();
  const twilio = getTwilioConfig();
  const msg91 = getMsg91Config();

  if (explicit === 'twilio' && !twilio.configured) {
    throw new Error('TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER are required for OTP_PROVIDER=twilio.');
  }
  if (explicit === 'msg91' && !msg91.configured) {
    throw new Error('MSG91_AUTH_KEY and MSG91_TEMPLATE_ID are required for OTP_PROVIDER=msg91.');
  }

  const provider = resolveSmsProvider();
  if (provider === 'sandbox') {
    return { delivered: true, provider: 'sandbox' };
  }

  if (provider === 'twilio') {
    if (!/^AC[a-zA-Z0-9]{10,64}$/.test(twilio.accountSid)) {
      throw new Error('Invalid TWILIO_ACCOUNT_SID format.');
    }
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
      twilio.accountSid,
    )}/Messages.json`;
    const bodyParams = new URLSearchParams();
    bodyParams.set('To', phoneE164);
    if (twilio.messagingServiceSid) {
      bodyParams.set('MessagingServiceSid', twilio.messagingServiceSid);
    } else {
      bodyParams.set('From', twilio.fromNumber);
    }
    bodyParams.set(
      'Body',
      `Your Grow-Life Care verification OTP is ${otp}. Valid for 5 minutes. Do not share this code with anyone.`,
    );

    const basicAuth = Buffer.from(`${twilio.accountSid}:${twilio.authToken}`, 'utf8').toString(
      'base64',
    );
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: bodyParams.toString(),
    });
    const rawText = await resp.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
    } catch {
      parsed = {};
    }
    if (!resp.ok) {
      const msg =
        typeof parsed.message === 'string'
          ? parsed.message
          : `Twilio SMS gateway rejected request (${resp.status}).`;
      throw new Error(msg);
    }
    return {
      delivered: true,
      provider: 'twilio',
      providerMessageId: typeof parsed.sid === 'string' ? parsed.sid : undefined,
    };
  }

  // MSG91 OTP v5 REST API (Indian DLT-compliant mobile without leading '+')
  const mobileDigits = phoneE164.replace(/\D/g, '');
  const endpoint = 'https://control.msg91.com/api/v5/otp';
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      authkey: msg91.authKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      template_id: msg91.templateId,
      mobile: mobileDigits,
      otp,
      sender: msg91.senderId,
      otp_expiry: 5,
    }),
  });
  const rawText = await resp.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
  } catch {
    parsed = {};
  }
  if (!resp.ok || parsed.type === 'error') {
    const msg =
      typeof parsed.message === 'string'
        ? parsed.message
        : `MSG91 SMS gateway rejected request (${resp.status}).`;
    throw new Error(msg);
  }
  return {
    delivered: true,
    provider: 'msg91',
    providerMessageId: typeof parsed.request_id === 'string' ? parsed.request_id : undefined,
  };
}
