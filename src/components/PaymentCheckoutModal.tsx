import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Lock,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';

export interface PaymentOrderSummary {
  orderId: string;
  amountInr: number;
  amountPaise: number;
  kind: 'subscription' | 'booking' | 'wallet_topup';
  signature: string;
  label: string;
  provider?: 'razorpay' | 'cashfree' | 'sandbox';
  providerOrderId?: string;
  paymentSessionId?: string;
  razorpayKeyId?: string;
  cashfreeEnv?: 'sandbox' | 'production';
}

interface PaymentCheckoutModalProps {
  open: boolean;
  order: PaymentOrderSummary | null;
  authToken: string;
  customerName?: string;
  customerPhone?: string;
  onClose: () => void;
  onPaymentSuccess: (result: {
    orderId: string;
    paymentId: string;
    amountInr: number;
    paymentMethod: string;
  }) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on?: (event: string, cb: (resp: any) => void) => void;
    };
    Cashfree?: (options: { mode: 'sandbox' | 'production' }) => {
      checkout: (options: {
        paymentSessionId: string;
        redirectTarget?: '_modal' | '_self' | '_blank';
      }) => Promise<{ error?: { message?: string }; paymentDetails?: unknown }>;
    };
  }
}

const scriptLoadCache = new Map<string, Promise<void>>();

function loadExternalCheckoutScript(url: string): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Checkout SDK requires a browser environment.'));
  }
  const existing = scriptLoadCache.get(url);
  if (existing) return existing;

  const promise = new Promise<void>((resolve, reject) => {
    const existingEl = document.querySelector(`script[src="${url}"]`) as HTMLScriptElement | null;
    if (existingEl && existingEl.dataset.loaded === 'true') {
      resolve();
      return;
    }
    const script = existingEl || document.createElement('script');
    script.src = url;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => {
      scriptLoadCache.delete(url);
      reject(new Error('Could not load payment gateway script. Check network connectivity.'));
    };
    if (!existingEl) {
      document.body.appendChild(script);
    }
  });
  scriptLoadCache.set(url, promise);
  return promise;
}

export const PaymentCheckoutModal: React.FC<PaymentCheckoutModalProps> = ({
  open,
  order,
  authToken,
  customerName,
  customerPhone,
  onClose,
  onPaymentSuccess,
}) => {
  const [method, setMethod] = useState<'UPI' | 'Card' | 'NetBanking'>('UPI');
  const [upiId, setUpiId] = useState('patient@okaxis');
  const [cardLast4, setCardLast4] = useState('4219');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setError(null);
      setProcessing(false);
    }
  }, [open, order?.orderId]);

  if (!open || !order) return null;

  const provider = order.provider || 'sandbox';
  const isRazorpay = provider === 'razorpay';
  const isCashfree = provider === 'cashfree';

  const verifyOrderOnServer = async (payload: Record<string, unknown>) => {
    const res = await fetch('/api/payments/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        orderId: order.orderId,
        signature: order.signature,
        ...payload,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Could not confirm your payment. Please try again.');
    }
    onPaymentSuccess({
      orderId: data.orderId,
      paymentId: data.paymentId,
      amountInr: data.amountInr,
      paymentMethod: data.paymentMethod,
    });
  };

  const handleLaunchRazorpay = async () => {
    if (!order.razorpayKeyId || !order.providerOrderId) {
      setError('Razorpay order metadata is incomplete.');
      return;
    }
    setProcessing(true);
    setError(null);
    try {
      await loadExternalCheckoutScript('https://checkout.razorpay.com/v1/checkout.js');
      if (!window.Razorpay) {
        throw new Error('Razorpay Checkout SDK did not initialize.');
      }
      const rzp = new window.Razorpay({
        key: order.razorpayKeyId,
        amount: order.amountPaise,
        currency: 'INR',
        name: 'Grow-Life Health Services',
        description: order.label,
        order_id: order.providerOrderId,
        prefill: {
          name: customerName || undefined,
          contact: customerPhone || undefined,
        },
        theme: {
          color: '#059669',
        },
        modal: {
          ondismiss: () => {
            setProcessing(false);
          },
        },
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await verifyOrderOnServer({
              paymentMethod: 'Razorpay Checkout',
              razorpayOrderId: resp.razorpay_order_id,
              razorpayPaymentId: resp.razorpay_payment_id,
              razorpaySignature: resp.razorpay_signature,
            });
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Payment verification failed.');
            setProcessing(false);
          }
        },
      });
      rzp.on?.('payment.failed', (failureEvt: any) => {
        setError(failureEvt?.error?.description || 'Razorpay payment failed. Please retry.');
        setProcessing(false);
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to launch Razorpay Checkout.');
      setProcessing(false);
    }
  };

  const handleLaunchCashfree = async () => {
    if (!order.paymentSessionId) {
      setError('Cashfree payment session ID is missing.');
      return;
    }
    setProcessing(true);
    setError(null);
    try {
      await loadExternalCheckoutScript('https://sdk.cashfree.com/js/v3/cashfree.js');
      if (!window.Cashfree) {
        throw new Error('Cashfree Checkout JS SDK did not initialize.');
      }
      const cashfree = window.Cashfree({
        mode: order.cashfreeEnv || 'sandbox',
      });
      const result = await cashfree.checkout({
        paymentSessionId: order.paymentSessionId,
        redirectTarget: '_modal',
      });
      if (result?.error?.message) {
        throw new Error(result.error.message);
      }
      await verifyOrderOnServer({
        paymentMethod: 'Cashfree Checkout',
        cashfreeOrderId: order.orderId,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cashfree payment verification failed.');
      setProcessing(false);
    }
  };

  const handleConfirmSandboxPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setProcessing(true);
    setError(null);

    const methodLabel =
      method === 'UPI'
        ? `UPI (${upiId || 'Grow-Life Pay'})`
        : method === 'Card'
          ? `Card ·••${cardLast4 || '4219'}`
          : 'NetBanking (Verified)';

    try {
      await verifyOrderOnServer({ paymentMethod: methodLabel });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-xl transition-colors">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {isRazorpay
                ? 'Razorpay Live Checkout (UPI · Cards · NetBanking)'
                : isCashfree
                  ? `Cashfree Payment Gateway (${order.cashfreeEnv === 'production' ? 'Live' : 'Test Mode'})`
                  : 'Safe & Easy Checkout (Test Sandbox)'}
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">{order.label}</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Order #{order.providerOrderId || order.orderId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment modal"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 flex items-baseline justify-between rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 px-4 py-3.5">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Total to Pay</span>
          <span className="text-2xl font-bold tabular-nums text-emerald-900 dark:text-emerald-400">
            ₹{order.amountInr}
          </span>
        </div>

        {error && (
          <div className="mt-3 rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-medium text-red-800 dark:text-red-300">
            {error}
          </div>
        )}

        {isRazorpay ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/35 p-4 text-xs text-slate-700 dark:text-slate-200 space-y-1.5">
              <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                Pay securely with Google Pay, PhonePe, Paytm UPI, Cards, or NetBanking
              </p>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Opens the official Razorpay Standard Checkout sheet and verifies payment completion with server-side HMAC signature validation.
              </p>
            </div>
            <button
              type="button"
              disabled={processing}
              onClick={() => void handleLaunchRazorpay()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 py-3.5 text-sm font-semibold text-white hover:from-emerald-500 hover:to-sky-500 disabled:opacity-60 transition-colors min-h-[48px] shadow-xs"
            >
              <ExternalLink className="w-4 h-4" />
              {processing ? 'Waiting for Razorpay…' : `Pay ₹${order.amountInr} via Razorpay`}
            </button>
          </div>
        ) : isCashfree ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-sky-200/80 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/35 p-4 text-xs text-slate-700 dark:text-slate-200 space-y-1.5">
              <p className="font-semibold text-sky-900 dark:text-sky-200">
                Pay with UPI Apps, RuPay / Visa / Mastercard, or NetBanking
              </p>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Launches Cashfree PG Checkout and confirms settlement status directly with Cashfree servers before unlocking your order.
              </p>
            </div>
            <button
              type="button"
              disabled={processing}
              onClick={() => void handleLaunchCashfree()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 via-teal-600 to-emerald-600 py-3.5 text-sm font-semibold text-white hover:brightness-105 disabled:opacity-60 transition-colors min-h-[48px] shadow-xs"
            >
              <ExternalLink className="w-4 h-4" />
              {processing ? 'Verifying with Cashfree…' : `Pay ₹${order.amountInr} via Cashfree`}
            </button>
          </div>
        ) : (
          <form onSubmit={handleConfirmSandboxPayment} className="mt-4 space-y-4">
            <div className="rounded-xl border border-amber-200/80 dark:border-amber-800/50 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200">
              Signed test mode active (live Razorpay/Cashfree checkout enables automatically when gateway keys are configured on the server).
            </div>
            <div>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300 block mb-2">Choose how to pay</span>
              <div className="grid grid-cols-3 gap-2">
                {(['UPI', 'Card', 'NetBanking'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setMethod(opt)}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors min-h-[42px] ${
                      method === opt
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200'
                        : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            {method === 'UPI' && (
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">Your UPI ID</span>
                <div className="mt-1.5 flex items-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 focus-within:border-emerald-600">
                  <Smartphone className="w-4 h-4 text-emerald-700 dark:text-emerald-400 mr-2 shrink-0" />
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="name@upi"
                    className="w-full bg-transparent py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                    required
                  />
                </div>
              </label>
            )}

            {method === 'Card' && (
              <div className="space-y-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200">Card Number</span>
                  <div className="mt-1.5 flex items-center rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 focus-within:border-emerald-600">
                    <CreditCard className="w-4 h-4 text-emerald-700 dark:text-emerald-400 mr-2 shrink-0" />
                    <input
                      type="text"
                      defaultValue="4111 •••• •••• 4219"
                      onChange={(e) => setCardLast4(e.target.value.slice(-4))}
                      className="w-full bg-transparent py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none"
                      required
                    />
                  </div>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    defaultValue="09/29"
                    aria-label="Card expiry"
                    className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
                    required
                  />
                  <input
                    type="password"
                    defaultValue="482"
                    aria-label="Card CVV"
                    maxLength={4}
                    className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none"
                    required
                  />
                </div>
              </div>
            )}

            {method === 'NetBanking' && (
              <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/70 px-4 py-3 text-xs text-slate-700 dark:text-slate-200">
                Fast, verified bank transfer with HDFC, ICICI, SBI, and all major Indian banks.
              </div>
            )}

            <button
              type="submit"
              disabled={processing}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 py-3.5 text-sm font-semibold text-white hover:from-emerald-500 hover:to-sky-500 disabled:opacity-60 transition-colors min-h-[48px] shadow-xs"
            >
              <Lock className="w-4 h-4" />
              {processing ? 'Confirming Payment…' : `Pay ₹${order.amountInr} Now`}
            </button>
          </form>
        )}

        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-4">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            Protected by Grow-Life Secure Pay
          </span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            100% Encrypted
          </span>
        </div>
      </div>
    </div>
  );
};
