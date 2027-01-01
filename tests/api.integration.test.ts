// @vitest-environment node
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const VALID_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

describe('Grow-Life API Integration Tests (Booking, Wallet Escrow, Consent QR Payouts, RBAC, Privacy & Deletion)', () => {
  let tmpDir: string;
  let storePath: string;
  let serverInstance: Awaited<ReturnType<(typeof import('../server.ts'))['createGrowLifeAppServer']>>;
  let baseUrl: string;

  async function apiJson<T = Record<string, any>>(
    urlPath: string,
    opts: { method?: string; token?: string; body?: unknown } = {},
  ): Promise<{ status: number; data: T }> {
    const headers: Record<string, string> = {};
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (opts.token) {
      headers.Authorization = `Bearer ${opts.token}`;
    }
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const text = await res.text();
    let parsed: unknown = {};
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = { raw: text };
    }
    return { status: res.status, data: parsed as T };
  }

  async function otpLogin(phone: string, role: 'patient' | 'staff' = 'patient', name?: string) {
    const reqRes = await apiJson<{ sandboxOtpPreview: string }>('/api/auth/request-otp', {
      method: 'POST',
      body: { phone, role, name },
    });
    expect(reqRes.status).toBe(200);
    expect(reqRes.data.sandboxOtpPreview).toMatch(/^\d{6}$/);

    const verRes = await apiJson<{ token: string; user: Record<string, any> }>('/api/auth/verify-otp', {
      method: 'POST',
      body: { phone, otp: reqRes.data.sandboxOtpPreview, role },
    });
    expect(verRes.status).toBe(200);
    expect(typeof verRes.data.token).toBe('string');
    return verRes.data;
  }

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'grow-life-api-test-'));
    storePath = path.join(tmpDir, 'grow-life-test-store.json');
    process.env.GROW_LIFE_NO_AUTOSTART = 'true';
    process.env.GROW_LIFE_STORE_PATH = storePath;

    const { createGrowLifeAppServer } = await import('../server.ts');
    serverInstance = await createGrowLifeAppServer({
      enableSchedulers: false,
      attachFrontend: false,
    });

    await new Promise<void>((resolve) => {
      serverInstance.server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = serverInstance.server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    if (serverInstance) {
      await serverInstance.close();
    }
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  describe('1. Booking & Hold-Only Wallet Escrow', () => {
    it('enforces Care Pass, HMAC verification, wallet Safety Lock Code, hold-only ₹5 escrow, single order redemption, and provider-failure cancellation refund', async () => {
      // Fresh patient starts with inactive monthly subscription & ₹50 starter wallet
      const freshPhone = '+919811223344';
      const patLogin = await otpLogin(freshPhone, 'patient', 'Priya Nair');
      const token = patLogin.token;

      // Booking rejected before Care Pass subscription is active
      const blockedOrder = await apiJson('/api/payments/create-order', {
        method: 'POST',
        token,
        body: { kind: 'booking', serviceId: 'doctor-visit', staffId: 'staff-doc-1' },
      });
      expect(blockedOrder.status).toBe(402);

      // Activate ₹49/mo Care Pass via verified HMAC order
      const subOrder = await apiJson<{ orderId: string; signature: string }>('/api/payments/create-order', {
        method: 'POST',
        token,
        body: { kind: 'subscription' },
      });
      expect(subOrder.status).toBe(200);

      const badSubVerify = await apiJson('/api/payments/verify', {
        method: 'POST',
        token,
        body: { orderId: subOrder.data.orderId, signature: 'tampered_sig_000' },
      });
      expect(badSubVerify.status).toBe(400);

      const goodSubVerify = await apiJson<{ verified: boolean }>('/api/payments/verify', {
        method: 'POST',
        token,
        body: { orderId: subOrder.data.orderId, signature: subOrder.data.signature },
      });
      expect(goodSubVerify.status).toBe(200);
      expect(goodSubVerify.data.verified).toBe(true);

      // Verify seeded patient Aarav Sharma has locked/unlocked wallet behavior & Care Pass active
      const aarav = await otpLogin('+919876543210', 'patient');
      const aaravToken = aarav.token;
      const walletBeforeRes = await apiJson<{ walletBalanceInr: number }>('/api/wallet', { token: aaravToken });
      const walletBefore = walletBeforeRes.data.walletBalanceInr;

      // Create & pay booking order for Dr. Meera Nair (staff-doc-1)
      const bookOrder = await apiJson<{ orderId: string; signature: string; amountInr: number }>(
        '/api/payments/create-order',
        {
          method: 'POST',
          token: aaravToken,
          body: {
            kind: 'booking',
            serviceId: 'doctor-visit',
            staffId: 'staff-doc-1',
          },
        },
      );
      expect(bookOrder.status).toBe(200);
      expect(bookOrder.data.amountInr).toBeGreaterThan(0);

      const bookVerify = await apiJson<{ verified: boolean; paymentId: string }>('/api/payments/verify', {
        method: 'POST',
        token: aaravToken,
        body: {
          orderId: bookOrder.data.orderId,
          signature: bookOrder.data.signature,
          paymentMethod: 'UPI (Grow-Life Pay)',
        },
      });
      expect(bookVerify.status).toBe(200);
      expect(bookVerify.data.verified).toBe(true);

      // Lock Aarav's wallet (initially unlocked) and verify 423 WALLET_LOCKED guard without Safety Lock Code
      const lockRes = await apiJson<{ walletLocked: boolean; user: { walletSafetyPin?: string } }>(
        '/api/wallet/lock-toggle',
        { method: 'POST', token: aaravToken, body: {} },
      );
      expect(lockRes.status).toBe(200);
      expect(lockRes.data.walletLocked).toBe(true);

      const lockedAttempt = await apiJson<{ code: string }>('/api/visits', {
        method: 'POST',
        token: aaravToken,
        body: {
          serviceId: 'doctor-visit',
          staffId: 'staff-doc-1',
          orderId: bookOrder.data.orderId,
          paymentId: bookVerify.data.paymentId,
          address: 'Indiranagar, Bengaluru',
          symptomsNote: 'Fever & fatigue check',
        },
      });
      expect(lockedAttempt.status).toBe(423);
      expect(lockedAttempt.data.code).toBe('WALLET_LOCKED');

      // Provide correct Safety Lock Code -> succeeds with hold-only ₹5 fee (no immediate debit!)
      const pin = lockRes.data.user.walletSafetyPin || aarav.user.walletSafetyPin || '4829';
      const createdVisit = await apiJson<{
        visit: Record<string, any>;
        patientWalletBalanceInr: number;
      }>('/api/visits', {
        method: 'POST',
        token: aaravToken,
        body: {
          serviceId: 'doctor-visit',
          staffId: 'staff-doc-1',
          orderId: bookOrder.data.orderId,
          paymentId: bookVerify.data.paymentId,
          safetyPin: pin,
          address: 'Indiranagar, Bengaluru',
          symptomsNote: 'Fever & fatigue check',
        },
      });
      expect(createdVisit.status).toBe(201);
      expect(createdVisit.data.visit.walletFeeState).toBe('held_until_delivered');
      expect(createdVisit.data.visit.patientDebitInr).toBe(0);
      expect(createdVisit.data.visit.staffDebitInr).toBe(0);
      expect(createdVisit.data.patientWalletBalanceInr).toBe(walletBefore);

      // Reusing same paid order is rejected with 409
      const duplicateRedeem = await apiJson('/api/visits', {
        method: 'POST',
        token: aaravToken,
        body: {
          serviceId: 'doctor-visit',
          staffId: 'staff-doc-1',
          orderId: bookOrder.data.orderId,
          paymentId: bookVerify.data.paymentId,
          safetyPin: pin,
        },
      });
      expect(duplicateRedeem.status).toBe(409);

      // Provider no-show cancellation waives ₹5 wallet fee & refunds 100% of visit charge
      const cancelRes = await apiJson<{
        visit: Record<string, any>;
        cancellation: Record<string, any>;
        refundTracking: Record<string, any>;
      }>(`/api/visits/${encodeURIComponent(createdVisit.data.visit.id)}/cancel`, {
        method: 'POST',
        token: aaravToken,
        body: { reasonCode: 'provider_no_show' },
      });
      expect(cancelRes.status).toBe(200);
      expect(cancelRes.data.visit.status).toBe('cancelled');
      expect(cancelRes.data.visit.walletFeeState).toBe('waived_provider_failure');
      expect(cancelRes.data.visit.patientDebitInr).toBe(0);
      expect(cancelRes.data.refundTracking.stage).toBe('credited_to_wallet');
      expect(cancelRes.data.refundTracking.penaltyDeductedInr).toBe(0);
      expect(cancelRes.data.refundTracking.visitAmountRefundedInr).toBe(
        createdVisit.data.visit.amountPaidInr,
      );
      expect(cancelRes.data.refundTracking.netRefundedInr).toBe(
        createdVisit.data.visit.amountPaidInr,
      );

      const walletAfterCancel = await apiJson<{ walletBalanceInr: number }>('/api/wallet', {
        token: aaravToken,
      });
      // Visit escrow amount refunded to wallet with ₹0 platform wallet fee debited
      expect(walletAfterCancel.data.walletBalanceInr).toBe(
        Number((walletBefore + createdVisit.data.visit.amountPaidInr).toFixed(2)),
      );

      // Unlock Aarav's wallet cleanly for subsequent suites
      const unlockRes = await apiJson<{ walletLocked: boolean }>('/api/wallet/lock-toggle', {
        method: 'POST',
        token: aaravToken,
        body: { safetyPin: pin },
      });
      expect(unlockRes.status).toBe(200);
      expect(unlockRes.data.walletLocked).toBe(false);
    });
  });

  describe('2. Consent QR Exchange & Payout Release', () => {
    it('blocks payout without dual digital E-Consent, rejects same-side QR scans, exchanges cross-device QR, and releases net settlement & ₹5/side fee', async () => {
      const aarav = await otpLogin('+919876543210', 'patient');
      const doctor = await otpLogin('+919820111223', 'staff');

      const patWalletBefore = (await apiJson<{ walletBalanceInr: number }>('/api/wallet', { token: aarav.token }))
        .data.walletBalanceInr;
      const docWalletBefore = (await apiJson<{ walletBalanceInr: number }>('/api/wallet', { token: doctor.token }))
        .data.walletBalanceInr;

      // Book and pay a visit assigned to Dr. Meera Nair (staff-doc-1)
      const orderRes = await apiJson<{ orderId: string; signature: string; amountInr: number }>(
        '/api/payments/create-order',
        {
          method: 'POST',
          token: aarav.token,
          body: { kind: 'booking', serviceId: 'doctor-visit', staffId: 'staff-doc-1' },
        },
      );
      expect(orderRes.status).toBe(200);

      const payRes = await apiJson<{ paymentId: string }>('/api/payments/verify', {
        method: 'POST',
        token: aarav.token,
        body: { orderId: orderRes.data.orderId, signature: orderRes.data.signature },
      });
      expect(payRes.status).toBe(200);

      const visitRes = await apiJson<{ visit: Record<string, any> }>('/api/visits', {
        method: 'POST',
        token: aarav.token,
        body: {
          serviceId: 'doctor-visit',
          staffId: 'staff-doc-1',
          orderId: orderRes.data.orderId,
          paymentId: payRes.data.paymentId,
          address: 'Indiranagar, Bengaluru',
          symptomsNote: 'Home follow-up consult',
        },
      });
      expect(visitRes.status).toBe(201);
      const visitId = visitRes.data.visit.id;

      // Payout rejected before dual-side digital E-Consents are signed
      const prematurePayout = await apiJson<{ code: string }>(
        `/api/visits/${encodeURIComponent(visitId)}/consent/confirm-payout`,
        {
          method: 'POST',
          token: doctor.token,
          body: {},
        },
      );
      expect(prematurePayout.status).toBe(400);
      expect(prematurePayout.data.code).toBe('DUAL_E_CONSENT_REQUIRED');

      // Patient signs Digital E-Consent & optionally uploads backup consent photo
      const patSign = await apiJson(`/api/visits/${encodeURIComponent(visitId)}/consent/sign`, {
        method: 'POST',
        token: aarav.token,
        body: {},
      });
      expect(patSign.status).toBe(200);

      const patPhoto = await apiJson(`/api/visits/${encodeURIComponent(visitId)}/consent/upload-photo`, {
        method: 'POST',
        token: aarav.token,
        body: { photoDataUrl: VALID_PNG_DATA_URL },
      });
      expect(patPhoto.status).toBe(200);

      // Staff signs Digital E-Consent & optionally uploads backup consent photo
      const docSign = await apiJson(`/api/visits/${encodeURIComponent(visitId)}/consent/sign`, {
        method: 'POST',
        token: doctor.token,
        body: {},
      });
      expect(docSign.status).toBe(200);

      const docPhoto = await apiJson(`/api/visits/${encodeURIComponent(visitId)}/consent/upload-photo`, {
        method: 'POST',
        token: doctor.token,
        body: { photoDataUrl: VALID_PNG_DATA_URL },
      });
      expect(docPhoto.status).toBe(200);

      // Generate Patient Copy QR pass & Staff Copy QR pass
      const patQr = await apiJson<{ token: string; side: string }>(
        `/api/visits/${encodeURIComponent(visitId)}/consent/qr-token`,
        { method: 'POST', token: aarav.token, body: {} },
      );
      expect(patQr.status).toBe(200);
      expect(patQr.data.side).toBe('patient');

      const docQr = await apiJson<{ token: string; side: string }>(
        `/api/visits/${encodeURIComponent(visitId)}/consent/qr-token`,
        { method: 'POST', token: doctor.token, body: {} },
      );
      expect(docQr.status).toBe(200);
      expect(docQr.data.side).toBe('staff');

      // Same-side QR self-scan rejected
      const selfScan = await apiJson(`/api/visits/${encodeURIComponent(visitId)}/consent/qr-exchange`, {
        method: 'POST',
        token: aarav.token,
        body: { qrToken: patQr.data.token },
      });
      expect(selfScan.status).toBe(400);

      // Cross-device QR scan succeeds (Patient scans Doctor's QR)
      const crossExchange = await apiJson<{ qrExchangeCode: string; exchangedWithSide: string }>(
        `/api/visits/${encodeURIComponent(visitId)}/consent/qr-exchange`,
        {
          method: 'POST',
          token: aarav.token,
          body: { qrToken: docQr.data.token },
        },
      );
      expect(crossExchange.status).toBe(200);
      expect(crossExchange.data.exchangedWithSide).toBe('staff');
      expect(crossExchange.data.qrExchangeCode).toMatch(/^QREX-[A-Z0-9]{8}$/);

      // Final payout confirmation succeeds & debits ₹5 from BOTH sides + credits clinician net payout
      const payoutRes = await apiJson<{ visit: Record<string, any>; payoutReleasedInr: number }>(
        `/api/visits/${encodeURIComponent(visitId)}/consent/confirm-payout`,
        {
          method: 'POST',
          token: aarav.token,
          body: { clinicalSummary: 'Routine check completed & vitals stable.' },
        },
      );
      expect(payoutRes.status).toBe(200);
      expect(payoutRes.data.visit.status).toBe('completed');
      expect(payoutRes.data.visit.walletFeeState).toBe('debited_on_delivery');
      expect(payoutRes.data.visit.patientDebitInr).toBe(5);
      expect(payoutRes.data.visit.staffDebitInr).toBe(5);
      expect(payoutRes.data.payoutReleasedInr).toBe(payoutRes.data.visit.amountPaidInr);

      const patWalletAfter = (await apiJson<{ walletBalanceInr: number }>('/api/wallet', { token: aarav.token }))
        .data.walletBalanceInr;
      const docWalletAfter = (await apiJson<{ walletBalanceInr: number }>('/api/wallet', { token: doctor.token }))
        .data.walletBalanceInr;

      expect(patWalletAfter).toBe(patWalletBefore - 5);
      expect(docWalletAfter).toBe(docWalletBefore + payoutRes.data.payoutReleasedInr - 5);
    });

    it('debits ₹5 from patient wallet AND ₹5 from ambulance provider wallet (₹10 total) on completed ambulance trip', async () => {
      const patient = await otpLogin('+919876543210', 'patient');
      const ambulance = await otpLogin('+919845111108', 'staff');

      const patWalletBefore = (await apiJson<{ walletBalanceInr: number }>('/api/wallet', { token: patient.token }))
        .data.walletBalanceInr;
      const ambWalletBefore = (await apiJson<{ walletBalanceInr: number }>('/api/wallet', { token: ambulance.token }))
        .data.walletBalanceInr;

      const orderRes = await apiJson<{ orderId: string; signature: string; amountInr: number }>(
        '/api/payments/create-order',
        {
          method: 'POST',
          token: patient.token,
          body: { kind: 'booking', serviceId: 'ambulance-service', staffId: 'staff-amb-1' },
        },
      );
      expect(orderRes.status).toBe(200);

      const payRes = await apiJson<{ paymentId: string }>('/api/payments/verify', {
        method: 'POST',
        token: patient.token,
        body: { orderId: orderRes.data.orderId, signature: orderRes.data.signature },
      });
      expect(payRes.status).toBe(200);

      const visitRes = await apiJson<{ visit: Record<string, any> }>('/api/visits', {
        method: 'POST',
        token: patient.token,
        body: {
          serviceId: 'ambulance-service',
          staffId: 'staff-amb-1',
          orderId: orderRes.data.orderId,
          paymentId: payRes.data.paymentId,
          address: 'Indiranagar, Bengaluru',
          symptomsNote: 'Emergency hospital transfer',
        },
      });
      expect(visitRes.status).toBe(201);
      const visitId = visitRes.data.visit.id;

      // Both patient and ambulance provider sign digital E-Consent
      expect(
        (await apiJson(`/api/visits/${encodeURIComponent(visitId)}/consent/sign`, {
          method: 'POST',
          token: patient.token,
          body: {},
        })).status,
      ).toBe(200);
      expect(
        (await apiJson(`/api/visits/${encodeURIComponent(visitId)}/consent/sign`, {
          method: 'POST',
          token: ambulance.token,
          body: {},
        })).status,
      ).toBe(200);

      const payoutRes = await apiJson<{ visit: Record<string, any>; payoutReleasedInr: number }>(
        `/api/visits/${encodeURIComponent(visitId)}/consent/confirm-payout`,
        {
          method: 'POST',
          token: patient.token,
          body: { clinicalSummary: 'Ambulance transfer completed safely.' },
        },
      );
      expect(payoutRes.status).toBe(200);
      expect(payoutRes.data.visit.patientDebitInr).toBe(5);
      expect(payoutRes.data.visit.staffDebitInr).toBe(5);
      expect(payoutRes.data.visit.walletFeeState).toBe('debited_on_delivery');

      const patWalletAfter = (await apiJson<{ walletBalanceInr: number }>('/api/wallet', { token: patient.token }))
        .data.walletBalanceInr;
      const ambWalletAfter = (await apiJson<{ walletBalanceInr: number }>('/api/wallet', { token: ambulance.token }))
        .data.walletBalanceInr;

      expect(patWalletAfter).toBe(Number((patWalletBefore - 5).toFixed(2)));
      expect(ambWalletAfter).toBe(
        Number((ambWalletBefore + payoutRes.data.payoutReleasedInr - 5).toFixed(2)),
      );
    });
  });

  describe('3. Role-Based Access Control (RBAC)', () => {
    it('enforces strict boundary checks across patient, staff, and admin roles including cross-patient PHI isolation', async () => {
      const aarav = await otpLogin('+919876543210', 'patient');
      const outsiderPatient = await otpLogin('+919811998877', 'patient', 'Outsider Patient');
      const doctor = await otpLogin('+919820111223', 'staff');
      const admin = await otpLogin('+919900000001', 'staff');

      // Patient blocked from staff credential upload, admin verification, clinician duty toggle, & admin batch settlement
      expect(
        (
          await apiJson('/api/staff/documents', {
            method: 'POST',
            token: aarav.token,
            body: { staffId: 'staff-doc-1', type: 'medical_degree', fileName: 'fake.pdf' },
          })
        ).status,
      ).toBe(403);

      expect(
        (
          await apiJson('/api/staff/staff-pending-1/verify', {
            method: 'POST',
            token: aarav.token,
            body: { decision: 'verified' },
          })
        ).status,
      ).toBe(403);

      expect(
        (
          await apiJson('/api/staff/staff-doc-1/duty', {
            method: 'PATCH',
            token: aarav.token,
            body: { dutyStatus: 'offline' },
          })
        ).status,
      ).toBe(403);

      expect(
        (
          await apiJson('/api/admin/daily-settlement/run', {
            method: 'POST',
            token: aarav.token,
            body: {},
          })
        ).status,
      ).toBe(403);

      // Outsider patient blocked from decrypting Aarav's encrypted Health Vault record (rec-101)
      const outsiderDecrypt = await apiJson('/api/records/rec-101/decrypt', {
        token: outsiderPatient.token,
      });
      expect(outsiderDecrypt.status).toBe(403);

      // Aarav can decrypt his own record
      const ownerDecrypt = await apiJson<{ record: { id: string; summary: string } }>(
        '/api/records/rec-101/decrypt',
        { token: aarav.token },
      );
      expect(ownerDecrypt.status).toBe(200);
      expect(ownerDecrypt.data.record.id).toBe('rec-101');

      // Staff blocked from admin verification, admin daily settlement, & mutating another clinician's duty schedule
      expect(
        (
          await apiJson('/api/staff/staff-pending-1/verify', {
            method: 'POST',
            token: doctor.token,
            body: { decision: 'verified' },
          })
        ).status,
      ).toBe(403);

      expect(
        (
          await apiJson('/api/admin/daily-settlement/run', {
            method: 'POST',
            token: doctor.token,
            body: {},
          })
        ).status,
      ).toBe(403);

      expect(
        (
          await apiJson('/api/staff/staff-pedia-1/duty', {
            method: 'PATCH',
            token: doctor.token,
            body: { dutyStatus: 'offline' },
          })
        ).status,
      ).toBe(403);

      // Admin permitted to run daily settlement batch
      const adminBatch = await apiJson('/api/admin/daily-settlement/run', {
        method: 'POST',
        token: admin.token,
        body: {},
      });
      expect(adminBatch.status).toBe(200);
    });
  });

  describe('4. Privacy Policy, Grievance Officer & Google Play Data Deletion API', () => {
    it('serves complete Privacy Policy, Grievance Officer details, portable export, public deletion request, and safe two-scope erasure', async () => {
      // 1. Public /api/policies includes Privacy Policy, Data Deletion Policy & Grievance Officer details
      const polRes = await apiJson<{
        privacyPolicy: {
          noThirdPartyAdSharing: string;
          sections: Array<{ heading: string; body: string }>;
        };
        dataDeletionPolicy: { inAppEndpoint: string; webRequestEndpoint: string };
        grievanceOfficer: { name: string; email: string; phone: string };
      }>('/api/policies');
      expect(polRes.status).toBe(200);
      expect(polRes.data.privacyPolicy.noThirdPartyAdSharing).toContain('NEVER sells personal or health information');
      expect(
        polRes.data.privacyPolicy.sections.some((s) => s.body.includes('AES-256-GCM')),
      ).toBe(true);
      expect(polRes.data.grievanceOfficer.name).toBe('Meenakshi Sundaram');
      expect(polRes.data.grievanceOfficer.email).toBe('grievance@growlifecare.in');
      expect(polRes.data.dataDeletionPolicy.inAppEndpoint).toBe('/api/account/delete');
      expect(polRes.data.dataDeletionPolicy.webRequestEndpoint).toBe('/api/privacy/deletion-request');

      // 2. Public Web Data Deletion Request fallback (Google Play Data Safety URL requirement)
      const badWebReq = await apiJson('/api/privacy/deletion-request', {
        method: 'POST',
        body: { contactIdentifier: 'not-valid', scope: 'full_account' },
      });
      expect(badWebReq.status).toBe(400);

      const webReq = await apiJson<{ referenceId: string; status: string }>('/api/privacy/deletion-request', {
        method: 'POST',
        body: {
          contactIdentifier: 'patient.privacy@example.com',
          scope: 'full_account',
          reason: 'Closing account after completing rehab.',
        },
      });
      expect(webReq.status).toBe(201);
      expect(webReq.data.referenceId).toMatch(/^DELREQ-/);
      expect(webReq.data.status).toBe('received');

      // 3. Create disposable patient with active Care Pass, a Health Vault record and medication plan, export data, wipe health data, then delete full account
      const tempPhone = '+919855667788';
      const tempUser = await otpLogin(tempPhone, 'patient', 'Kavita Menon');
      const token = tempUser.token;

      const subToggle = await apiJson('/api/subscription/toggle-demo', {
        method: 'POST',
        token,
        body: {},
      });
      expect(subToggle.status).toBe(200);

      // Seed a medication plan & Health Vault record
      const medRes = await apiJson('/api/medications', {
        method: 'POST',
        token,
        body: {
          medicineName: 'Vitamin D3 60K',
          dosage: '1 capsule',
          frequency: 'once_daily',
          mealTiming: 'after_meal',
          scheduleTimes: ['09:00'],
          durationDays: 14,
        },
      });
      expect(medRes.status).toBe(201);

      const recRes = await apiJson('/api/records', {
        method: 'POST',
        token,
        body: {
          title: 'Baseline Thyroid Panel',
          recordType: 'lab_report',
          summary: 'TSH normal range.',
          diagnosisOrFindings: 'Euthyroid',
          medicationsOrProtocol: ['None'],
        },
      });
      expect(recRes.status).toBe(201);

      // Export portable JSON archive
      const exportRes = await apiJson<{
        profile: { phone: string };
        healthVaultRecordsMeta: unknown[];
        medications: unknown[];
        grievanceOfficer: { email: string };
      }>('/api/account/export', { token });
      expect(exportRes.status).toBe(200);
      expect(exportRes.data.profile.phone).toBe(tempPhone);
      expect(exportRes.data.healthVaultRecordsMeta.length).toBeGreaterThanOrEqual(1);
      expect(exportRes.data.medications.length).toBeGreaterThanOrEqual(1);
      expect(exportRes.data.grievanceOfficer.email).toBe('grievance@growlifecare.in');

      // Guard: deleting seeded Aarav Sharma (who has active escrow visits) returns 409 ACTIVE_VISITS_IN_ESCROW
      const aarav = await otpLogin('+919876543210', 'patient');
      const escrowBlock = await apiJson<{ code: string }>('/api/account/delete', {
        method: 'POST',
        token: aarav.token,
        body: { confirmText: 'DELETE', scope: 'full_account' },
      });
      expect(escrowBlock.status).toBe(409);
      expect(escrowBlock.data.code).toBe('ACTIVE_VISITS_IN_ESCROW');

      // Confirmation text check
      const badConfirm = await apiJson('/api/account/delete', {
        method: 'POST',
        token,
        body: { confirmText: 'wrong', scope: 'health_data_only' },
      });
      expect(badConfirm.status).toBe(400);

      // Scope 1: health_data_only wipes medications & vault records while preserving session
      const wipeHealth = await apiJson<{
        deleted: boolean;
        deletionReferenceId: string;
        deletedCounts: { records: number; medications: number };
      }>('/api/account/delete', {
        method: 'POST',
        token,
        body: { confirmText: 'DELETE', scope: 'health_data_only' },
      });
      expect(wipeHealth.status).toBe(200);
      expect(wipeHealth.data.deleted).toBe(true);
      expect(wipeHealth.data.deletionReferenceId).toMatch(/^DEL-/);
      expect(wipeHealth.data.deletedCounts.records).toBeGreaterThanOrEqual(1);
      expect(wipeHealth.data.deletedCounts.medications).toBeGreaterThanOrEqual(1);

      const remainingRecords = await apiJson<{ records: unknown[] }>('/api/records', { token });
      expect(remainingRecords.status).toBe(200);
      expect(remainingRecords.data.records.length).toBe(0);

      // Scope 2: full_account deletes user and invalidates token
      const fullDelete = await apiJson<{ deleted: boolean; scope: string; deletionReferenceId: string }>(
        '/api/account/delete',
        {
          method: 'POST',
          token,
          body: { confirmText: 'DELETE', scope: 'full_account' },
        },
      );
      expect(fullDelete.status).toBe(200);
      expect(fullDelete.data.deleted).toBe(true);
      expect(fullDelete.data.scope).toBe('full_account');
      expect(fullDelete.data.deletionReferenceId).toMatch(/^DEL-/);

      const postDeleteMe = await apiJson('/api/auth/me', { token });
      expect(postDeleteMe.status).toBe(401);
    });
  });

  describe('5. Persistent Preferred Language Profile Sync', () => {
    it('requires authentication, validates against supportedLanguages, and persists Preferred Language across UserProfile sessions', async () => {
      // Unauthenticated requests rejected
      const unauthGet = await apiJson('/api/profile/language');
      expect(unauthGet.status).toBe(401);

      const unauthPut = await apiJson('/api/profile/language', {
        method: 'PUT',
        body: { preferredLanguage: 'Hindi' },
      });
      expect(unauthPut.status).toBe(401);

      // Catalog includes English, Hindi, and Haryanvi
      const catalog = await apiJson<{ supportedLanguages: string[] }>('/api/catalog');
      expect(catalog.status).toBe(200);
      expect(catalog.data.supportedLanguages).toEqual(
        expect.arrayContaining(['English', 'Hindi', 'Haryanvi']),
      );

      // Fresh user starts with default 'English'
      const langPhone = '+919844556677';
      const device1Session = await otpLogin(langPhone, 'patient', 'Suman Devi');
      expect(device1Session.user.preferredLanguage).toBe('English');

      const initialProfileLang = await apiJson<{
        preferredLanguage: string;
        user: { preferredLanguage: string };
      }>('/api/profile/language', { token: device1Session.token });
      expect(initialProfileLang.status).toBe(200);
      expect(initialProfileLang.data.preferredLanguage).toBe('English');

      // Unsupported language rejected with 400
      const invalidUpdate = await apiJson<{ error: string }>('/api/profile/language', {
        method: 'PUT',
        token: device1Session.token,
        body: { preferredLanguage: 'Klingon' },
      });
      expect(invalidUpdate.status).toBe(400);

      // Persist 'Hindi' onto UserProfile
      const hindiUpdate = await apiJson<{
        preferredLanguage: string;
        user: { preferredLanguage: string };
      }>('/api/profile/language', {
        method: 'PUT',
        token: device1Session.token,
        body: { preferredLanguage: 'Hindi' },
      });
      expect(hindiUpdate.status).toBe(200);
      expect(hindiUpdate.data.preferredLanguage).toBe('Hindi');
      expect(hindiUpdate.data.user.preferredLanguage).toBe('Hindi');

      // Persist 'Haryanvi' onto UserProfile
      const haryanviUpdate = await apiJson<{
        preferredLanguage: string;
        user: { preferredLanguage: string };
      }>('/api/profile/language', {
        method: 'PUT',
        token: device1Session.token,
        body: { preferredLanguage: 'Haryanvi' },
      });
      expect(haryanviUpdate.status).toBe(200);
      expect(haryanviUpdate.data.preferredLanguage).toBe('Haryanvi');
      expect(haryanviUpdate.data.user.preferredLanguage).toBe('Haryanvi');

      // Fresh sign-in simulating Device 2 receives saved UserProfile.preferredLanguage
      const device2Session = await otpLogin(langPhone, 'patient');
      expect(device2Session.user.preferredLanguage).toBe('Haryanvi');

      const device2Me = await apiJson<{ user: { preferredLanguage: string } }>('/api/auth/me', {
        token: device2Session.token,
      });
      expect(device2Me.status).toBe(200);
      expect(device2Me.data.user.preferredLanguage).toBe('Haryanvi');
    });
  });

  describe('6. Health Vault Wellness Goals & Weekly Milestone Progress', () => {
    it('enforces auth & ownership, creates weekly milestones, tracks progress updates, and changes statuses cleanly', async () => {
      // Unauthenticated requests blocked
      expect((await apiJson('/api/wellness-goals')).status).toBe(401);
      expect(
        (
          await apiJson('/api/wellness-goals', {
            method: 'POST',
            body: { title: 'Walk 5k steps daily', targetValue: 7, unitLabel: 'days' },
          })
        ).status,
      ).toBe(401);

      const aarav = await otpLogin('+919876543210', 'patient');
      const outsider = await otpLogin('+919811998877', 'patient', 'Outsider Patient');

      // Seeded wellness goals visible to Aarav
      const initialList = await apiJson<{ wellnessGoals: Array<Record<string, any>> }>(
        '/api/wellness-goals',
        { token: aarav.token },
      );
      expect(initialList.status).toBe(200);
      expect(initialList.data.wellnessGoals.some((g) => g.title === 'Walk 5k steps daily')).toBe(true);

      // Invalid milestone rejected
      const badCreate = await apiJson('/api/wellness-goals', {
        method: 'POST',
        token: aarav.token,
        body: { title: 'No', targetValue: 0 },
      });
      expect(badCreate.status).toBe(400);

      // Create a new weekly milestone
      const created = await apiJson<{ goal: Record<string, any> }>('/api/wellness-goals', {
        method: 'POST',
        token: aarav.token,
        body: {
          title: 'Walk 5k steps daily (Morning Routine)',
          category: 'movement',
          targetValue: 7,
          unitLabel: 'days',
          weekLabel: 'Dec Week 1',
        },
      });
      expect(created.status).toBe(201);
      const goalId = created.data.goal.id;
      expect(created.data.goal.currentValue).toBe(0);
      expect(created.data.goal.status).toBe('not_started');

      // Increment progress by 3 -> status automatically shifts to 'on_track'
      const step1 = await apiJson<{ goal: Record<string, any> }>(
        `/api/wellness-goals/${encodeURIComponent(goalId)}`,
        {
          method: 'PATCH',
          token: aarav.token,
          body: { incrementBy: 3, note: 'Completed Mon-Wed 5k walks' },
        },
      );
      expect(step1.status).toBe(200);
      expect(step1.data.goal.currentValue).toBe(3);
      expect(step1.data.goal.status).toBe('on_track');
      expect(step1.data.goal.progressLogs.length).toBe(1);

      // Explicit status update to 'at_risk'
      const riskUpdate = await apiJson<{ goal: Record<string, any> }>(
        `/api/wellness-goals/${encodeURIComponent(goalId)}`,
        {
          method: 'PATCH',
          token: aarav.token,
          body: { status: 'at_risk', note: 'Missed Thursday due to rain' },
        },
      );
      expect(riskUpdate.status).toBe(200);
      expect(riskUpdate.data.goal.status).toBe('at_risk');

      // Increment remaining 4 -> reaches 7/7 and marks 'completed'
      const completedUpdate = await apiJson<{ goal: Record<string, any> }>(
        `/api/wellness-goals/${encodeURIComponent(goalId)}`,
        {
          method: 'PATCH',
          token: aarav.token,
          body: { incrementBy: 4, status: 'completed' },
        },
      );
      expect(completedUpdate.status).toBe(200);
      expect(completedUpdate.data.goal.currentValue).toBe(7);
      expect(completedUpdate.data.goal.status).toBe('completed');

      // Outsider patient cannot modify or delete Aarav's goal
      expect(
        (
          await apiJson(`/api/wellness-goals/${encodeURIComponent(goalId)}`, {
            method: 'PATCH',
            token: outsider.token,
            body: { incrementBy: 1 },
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await apiJson(`/api/wellness-goals/${encodeURIComponent(goalId)}`, {
            method: 'DELETE',
            token: outsider.token,
          })
        ).status,
      ).toBe(403);

      // Owner deletes goal cleanly
      const delRes = await apiJson<{ deleted: boolean }>(
        `/api/wellness-goals/${encodeURIComponent(goalId)}`,
        { method: 'DELETE', token: aarav.token },
      );
      expect(delRes.status).toBe(200);
      expect(delRes.data.deleted).toBe(true);
    });
  });

  describe('7. Android TWA Digital Asset Links & Capacitor CORS Allowlist', () => {
    it('serves /.well-known/assetlinks.json with valid TWA structure and configured fingerprints, and restricts CORS to allowlisted Capacitor/app origins', async () => {
      const prevPkg = process.env.ANDROID_PACKAGE_NAME;
      const prevFp = process.env.ANDROID_SHA256_FINGERPRINTS;
      const sampleFp =
        'AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89';

      try {
        delete process.env.ANDROID_SHA256_FINGERPRINTS;
        const unconfiguredRes = await fetch(`${baseUrl}/.well-known/assetlinks.json`);
        expect(unconfiguredRes.status).toBe(200);
        expect(unconfiguredRes.headers.get('x-assetlinks-status')).toBe('unconfigured');
        expect(await unconfiguredRes.json()).toEqual([]);

        process.env.ANDROID_PACKAGE_NAME = 'health.growlife.app';
        process.env.ANDROID_SHA256_FINGERPRINTS = sampleFp;

        const res = await fetch(`${baseUrl}/.well-known/assetlinks.json`);
        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toContain('application/json');

        const body = (await res.json()) as Array<{
          relation: string[];
          target: {
            namespace: string;
            package_name: string;
            sha256_cert_fingerprints: string[];
          };
        }>;
        expect(Array.isArray(body)).toBe(true);
        expect(body[0]?.relation).toContain('delegate_permission/common.handle_all_urls');
        expect(body[0]?.target?.namespace).toBe('android_app');
        expect(body[0]?.target?.package_name).toBe('health.growlife.app');
        expect(body[0]?.target?.sha256_cert_fingerprints).toEqual([sampleFp]);

        // Allowlisted Capacitor native origin receives CORS header
        const capCors = await fetch(`${baseUrl}/api/health`, {
          headers: { Origin: 'https://localhost' },
        });
        expect(capCors.headers.get('access-control-allow-origin')).toBe('https://localhost');

        // Untrusted origin does NOT receive wildcard or reflected CORS header
        const evilCors = await fetch(`${baseUrl}/api/health`, {
          headers: { Origin: 'https://untrusted.example.com' },
        });
        expect(evilCors.headers.get('access-control-allow-origin')).toBeNull();
      } finally {
        if (prevPkg === undefined) delete process.env.ANDROID_PACKAGE_NAME;
        else process.env.ANDROID_PACKAGE_NAME = prevPkg;
        if (prevFp === undefined) delete process.env.ANDROID_SHA256_FINGERPRINTS;
        else process.env.ANDROID_SHA256_FINGERPRINTS = prevFp;
      }
    });
  });

  describe('8. Live SMS OTP (Twilio / MSG91) & Payment Gateways (Razorpay / Cashfree + Webhooks)', () => {
    it('dispatches real SMS via Twilio & MSG91 and omits sandboxOtpPreview when live SMS succeeds', async () => {
      const originalFetch = globalThis.fetch;
      const envBackup = {
        OTP_PROVIDER: process.env.OTP_PROVIDER,
        TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID,
        TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN,
        TWILIO_FROM_NUMBER: process.env.TWILIO_FROM_NUMBER,
        MSG91_AUTH_KEY: process.env.MSG91_AUTH_KEY,
        MSG91_TEMPLATE_ID: process.env.MSG91_TEMPLATE_ID,
      };
      let capturedTwilioOtp = '';
      let capturedMsg91Otp = '';

      try {
        globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = typeof input === 'string' ? input : input.toString();
          if (url.startsWith('https://api.twilio.com/')) {
            const params = new URLSearchParams(String(init?.body || ''));
            const match = (params.get('Body') || '').match(/\b(\d{6})\b/);
            capturedTwilioOtp = match?.[1] || '';
            return new Response(JSON.stringify({ sid: 'SM_test_12345' }), {
              status: 201,
              headers: { 'Content-Type': 'application/json' },
            });
          }
          if (url === 'https://control.msg91.com/api/v5/otp') {
            const payload = JSON.parse(String(init?.body || '{}'));
            capturedMsg91Otp = String(payload.otp || '');
            return new Response(
              JSON.stringify({ type: 'success', request_id: 'msg91_req_999' }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            );
          }
          return originalFetch(input, init);
        }) as typeof fetch;

        // A. Twilio SMS mode
        process.env.OTP_PROVIDER = 'twilio';
        process.env.TWILIO_ACCOUNT_SID = 'AC00000000000000000000000000000001';
        process.env.TWILIO_AUTH_TOKEN = 'twilio_test_secret_token';
        process.env.TWILIO_FROM_NUMBER = '+15005550006';

        const twRes = await apiJson<Record<string, any>>('/api/auth/request-otp', {
          method: 'POST',
          body: { phone: '+919811112233', role: 'patient', name: 'Twilio User' },
        });
        expect(twRes.status).toBe(200);
        expect(twRes.data.deliveryMode).toBe('twilio');
        expect(twRes.data.smsDelivered).toBe(true);
        expect(twRes.data.providerMessageId).toBe('SM_test_12345');
        expect(twRes.data.sandboxOtpPreview).toBeUndefined();
        expect(capturedTwilioOtp).toMatch(/^\d{6}$/);

        const twVerify = await apiJson<{ token: string }>('/api/auth/verify-otp', {
          method: 'POST',
          body: { phone: '+919811112233', otp: capturedTwilioOtp },
        });
        expect(twVerify.status).toBe(200);
        expect(typeof twVerify.data.token).toBe('string');

        // B. MSG91 SMS mode
        process.env.OTP_PROVIDER = 'msg91';
        process.env.MSG91_AUTH_KEY = 'msg91_test_auth_key';
        process.env.MSG91_TEMPLATE_ID = 'tmpl_growlife_otp';

        const msgRes = await apiJson<Record<string, any>>('/api/auth/request-otp', {
          method: 'POST',
          body: { phone: '+919811112244', role: 'patient', name: 'MSG91 User' },
        });
        expect(msgRes.status).toBe(200);
        expect(msgRes.data.deliveryMode).toBe('msg91');
        expect(msgRes.data.providerMessageId).toBe('msg91_req_999');
        expect(msgRes.data.sandboxOtpPreview).toBeUndefined();
        expect(capturedMsg91Otp).toMatch(/^\d{6}$/);

        const msgVerify = await apiJson<{ token: string }>('/api/auth/verify-otp', {
          method: 'POST',
          body: { phone: '+919811112244', otp: capturedMsg91Otp },
        });
        expect(msgVerify.status).toBe(200);
        expect(typeof msgVerify.data.token).toBe('string');
      } finally {
        globalThis.fetch = originalFetch;
        for (const [k, v] of Object.entries(envBackup)) {
          if (v === undefined) delete process.env[k];
          else process.env[k] = v;
        }
      }
    });

    it('creates & verifies Razorpay checkout + webhooks and Cashfree server-verified payments without leaking secrets', async () => {
      const originalFetch = globalThis.fetch;
      const envBackup = {
        PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER,
        RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
        RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
        RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
        CASHFREE_APP_ID: process.env.CASHFREE_APP_ID,
        CASHFREE_SECRET_KEY: process.env.CASHFREE_SECRET_KEY,
        CASHFREE_ENV: process.env.CASHFREE_ENV,
      };

      try {
        const aarav = await otpLogin('+919876543210', 'patient');

        globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = typeof input === 'string' ? input : input.toString();
          if (url === 'https://api.razorpay.com/v1/orders') {
            return new Response(
              JSON.stringify({ id: 'order_rzp_live_001', status: 'created', amount: 10000 }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            );
          }
          if (url === 'https://sandbox.cashfree.com/pg/orders') {
            const body = JSON.parse(String(init?.body || '{}'));
            return new Response(
              JSON.stringify({
                cf_order_id: 778899,
                order_id: body.order_id,
                payment_session_id: 'session_cf_test_abc123',
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            );
          }
          if (url.startsWith('https://sandbox.cashfree.com/pg/orders/') && url.endsWith('/payments')) {
            return new Response(
              JSON.stringify([
                {
                  cf_payment_id: 'cf_pay_verified_777',
                  payment_status: 'SUCCESS',
                  payment_amount: 50,
                  payment_group: 'upi',
                },
              ]),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            );
          }
          return originalFetch(input, init);
        }) as typeof fetch;

        // 1. Razorpay order creation, signature check & webhook
        process.env.PAYMENT_PROVIDER = 'razorpay';
        process.env.RAZORPAY_KEY_ID = 'rzp_test_public_key_001';
        process.env.RAZORPAY_KEY_SECRET = 'rzp_test_private_secret_001';
        process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_webhook_secret_001';

        const pubCfg = await apiJson<Record<string, any>>('/api/config/public');
        expect(pubCfg.status).toBe(200);
        expect(pubCfg.data.paymentGateway.provider).toBe('razorpay');
        expect(pubCfg.data.paymentGateway.razorpayKeyId).toBe('rzp_test_public_key_001');
        // Never leak private secrets on /api/config/public
        expect(JSON.stringify(pubCfg.data)).not.toContain('rzp_test_private_secret_001');
        expect(JSON.stringify(pubCfg.data)).not.toContain('rzp_webhook_secret_001');

        const rzpOrder = await apiJson<Record<string, any>>('/api/payments/create-order', {
          method: 'POST',
          token: aarav.token,
          body: { kind: 'wallet_topup', amountInr: 100 },
        });
        expect(rzpOrder.status).toBe(200);
        expect(rzpOrder.data.provider).toBe('razorpay');
        expect(rzpOrder.data.providerOrderId).toBe('order_rzp_live_001');
        expect(rzpOrder.data.razorpayKeyId).toBe('rzp_test_public_key_001');

        // Reject invalid Razorpay signature
        const rzpBadSig = await apiJson('/api/payments/verify', {
          method: 'POST',
          token: aarav.token,
          body: {
            orderId: rzpOrder.data.orderId,
            signature: rzpOrder.data.signature,
            razorpayOrderId: 'order_rzp_live_001',
            razorpayPaymentId: 'pay_rzp_12345',
            razorpaySignature: 'invalid_hex_sig',
          },
        });
        expect(rzpBadSig.status).toBe(400);

        // Compute genuine Razorpay HMAC signature -> succeeds
        const validRzpSig = crypto
          .createHmac('sha256', 'rzp_test_private_secret_001')
          .update('order_rzp_live_001|pay_rzp_12345')
          .digest('hex');

        const rzpOk = await apiJson<Record<string, any>>('/api/payments/verify', {
          method: 'POST',
          token: aarav.token,
          body: {
            orderId: rzpOrder.data.orderId,
            signature: rzpOrder.data.signature,
            razorpayOrderId: 'order_rzp_live_001',
            razorpayPaymentId: 'pay_rzp_12345',
            razorpaySignature: validRzpSig,
          },
        });
        expect(rzpOk.status).toBe(200);
        expect(rzpOk.data.verified).toBe(true);
        expect(rzpOk.data.paymentId).toBe('pay_rzp_12345');

        // Razorpay Webhook idempotency + bad signature rejection
        const whBody = JSON.stringify({
          event: 'payment.captured',
          payload: {
            payment: {
              entity: {
                id: 'pay_rzp_12345',
                order_id: 'order_rzp_live_001',
                method: 'upi',
              },
            },
          },
        });
        const badWhRes = await originalFetch(`${baseUrl}/api/payments/webhook/razorpay`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-razorpay-signature': 'wrong_wh_sig',
          },
          body: whBody,
        });
        expect(badWhRes.status).toBe(400);

        const validWhSig = crypto
          .createHmac('sha256', 'rzp_webhook_secret_001')
          .update(whBody, 'utf8')
          .digest('hex');
        const goodWhRes = await originalFetch(`${baseUrl}/api/payments/webhook/razorpay`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-razorpay-signature': validWhSig,
          },
          body: whBody,
        });
        expect(goodWhRes.status).toBe(200);
        const goodWhData = (await goodWhRes.json()) as Record<string, any>;
        expect(goodWhData.matched).toBe(true);
        expect(goodWhData.alreadyProcessed).toBe(true);

        // 2. Cashfree order creation & server-side payment verification
        process.env.PAYMENT_PROVIDER = 'cashfree';
        process.env.CASHFREE_APP_ID = 'cf_app_test_001';
        process.env.CASHFREE_SECRET_KEY = 'cf_secret_test_001';
        process.env.CASHFREE_ENV = 'sandbox';

        const cfOrder = await apiJson<Record<string, any>>('/api/payments/create-order', {
          method: 'POST',
          token: aarav.token,
          body: { kind: 'wallet_topup', amountInr: 50 },
        });
        expect(cfOrder.status).toBe(200);
        expect(cfOrder.data.provider).toBe('cashfree');
        expect(cfOrder.data.paymentSessionId).toBe('session_cf_test_abc123');

        const cfVerify = await apiJson<Record<string, any>>('/api/payments/verify', {
          method: 'POST',
          token: aarav.token,
          body: {
            orderId: cfOrder.data.orderId,
            signature: cfOrder.data.signature,
            cashfreeOrderId: cfOrder.data.orderId,
          },
        });
        expect(cfVerify.status).toBe(200);
        expect(cfVerify.data.verified).toBe(true);
        expect(cfVerify.data.paymentId).toBe('cf_pay_verified_777');
      } finally {
        globalThis.fetch = originalFetch;
        for (const [k, v] of Object.entries(envBackup)) {
          if (v === undefined) delete process.env[k];
          else process.env[k] = v;
        }
      }
    });
  });

  describe('7. Full-Access Admin Control Center & Launch Readiness Audit', () => {
    it('restricts /api/admin/* to Verification Admin role and supports user/wallet, clinician, and launch readiness operations', async () => {
      const patient = await otpLogin('+919876543210', 'patient');
      const blockedRes = await apiJson('/api/admin/overview', { token: patient.token });
      expect(blockedRes.status).toBe(403);

      const admin = await otpLogin('+919900000001', 'staff');
      expect(admin.user.role).toBe('admin');

      const overviewRes = await apiJson<Record<string, any>>('/api/admin/overview', {
        token: admin.token,
      });
      expect(overviewRes.status).toBe(200);
      expect(overviewRes.data.stats.totalUsers).toBeGreaterThan(0);
      expect(Array.isArray(overviewRes.data.launchReadiness.checks)).toBe(true);
      expect(overviewRes.data.launchReadiness.isPublicLaunchReady).toBe(false);

      const patUser = (overviewRes.data.users as Array<Record<string, any>>).find(
        (u) => u.phone === '+919876543210',
      );
      expect(patUser).toBeTruthy();

      const walletBefore = Number(patUser!.walletBalanceInr);
      const patchUserRes = await apiJson<Record<string, any>>(
        `/api/admin/users/${patUser!.id}`,
        {
          method: 'PATCH',
          token: admin.token,
          body: {
            walletAdjustmentInr: 75,
            walletReason: 'Admin test goodwill credit',
            conductStrikes: 0,
          },
        },
      );
      expect(patchUserRes.status).toBe(200);
      expect(patchUserRes.data.user.walletBalanceInr).toBe(walletBefore + 75);

      const patchStaffRes = await apiJson<Record<string, any>>('/api/admin/staff/staff-doc-1', {
        method: 'PATCH',
        token: admin.token,
        body: { homeVisitFeeInr: 649, dutyStatus: 'on_duty' },
      });
      expect(patchStaffRes.status).toBe(200);
      expect(patchStaffRes.data.staff.homeVisitFeeInr).toBe(649);
    });
  });

  describe('8. Location-Based Weather Update & AQI Index API', () => {
    it('validates coordinates and returns normalized weather conditions, US AQI category, and care advisory', async () => {
      const badCoords = await apiJson('/api/environment/weather-aqi?lat=999&lng=77.2');
      expect(badCoords.status).toBe(400);

      const originalFetch = globalThis.fetch;
      try {
        globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = typeof input === 'string' ? input : input.toString();
          if (url.startsWith('https://api.open-meteo.com/v1/forecast')) {
            return new Response(
              JSON.stringify({
                current: {
                  temperature_2m: 28.4,
                  apparent_temperature: 30.1,
                  relative_humidity_2m: 58,
                  wind_speed_10m: 11.2,
                  weather_code: 2,
                  is_day: 1,
                },
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            );
          }
          if (url.startsWith('https://air-quality-api.open-meteo.com/v1/air-quality')) {
            return new Response(
              JSON.stringify({
                current: {
                  us_aqi: 138,
                  pm2_5: 44.2,
                  pm10: 76.5,
                  ozone: 31.0,
                },
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            );
          }
          return originalFetch(input, init);
        }) as typeof fetch;

        const res = await apiJson<Record<string, any>>(
          '/api/environment/weather-aqi?lat=28.6139&lng=77.2090&label=Delhi%20NCR',
        );
        expect(res.status).toBe(200);
        expect(res.data.locationLabel).toBe('Delhi NCR');
        expect(res.data.tempC).toBe(28.4);
        expect(res.data.humidityPct).toBe(58);
        expect(res.data.conditionLabel).toBe('Partly Cloudy');
        expect(res.data.usAqi).toBe(138);
        expect(res.data.aqiCategory).toBe('Sensitive Groups');
        expect(res.data.pm25).toBe(44.2);
        expect(res.data.careAdvisory).toContain('Elevated particulates');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  describe('9. Care From Afar Parent Sponsorship & WhatsApp Live ETA API', () => {
    it('enforces auth on creation, creates weekly nursing sponsorship with regional blessing, and exposes strict non-PHI tokenized ETA share endpoint', async () => {
      const unauthGet = await apiJson('/api/family-sponsorships');
      expect(unauthGet.status).toBe(401);

      const unauthCreate = await apiJson('/api/family-sponsorships', {
        method: 'POST',
        body: { packageType: 'monthly_care_pass' },
      });
      expect(unauthCreate.status).toBe(401);

      const childLogin = await otpLogin('+919877665544', 'patient', 'Neha Kulkarni');

      const createRes = await apiJson<Record<string, any>>('/api/family-sponsorships', {
        method: 'POST',
        token: childLogin.token,
        body: {
          packageType: 'weekly_nursing_checkup',
          parentName: 'Suresh Kulkarni',
          parentCity: 'Pune',
          sponsorCity: 'Bengaluru',
          region: 'west',
          blessingTitle: 'Ardas, Seva & Compassionate Grace',
          blessingNote: 'Baba, sending love from Bengaluru—may this week bring calm recovery.',
          paymentMode: 'upi',
        },
      });
      expect(createRes.status).toBe(201);
      expect(createRes.data.sponsorship.packageType).toBe('weekly_nursing_checkup');
      expect(createRes.data.sponsorship.amountInr).toBe(1149);
      expect(createRes.data.sponsorship.sessionsTotal).toBe(3);
      expect(typeof createRes.data.sponsorship.shareToken).toBe('string');

      const shareToken = createRes.data.sponsorship.shareToken;
      const publicShare = await apiJson<Record<string, any>>(
        `/api/family-sponsorships/share/${encodeURIComponent(shareToken)}`,
      );
      expect(publicShare.status).toBe(200);
      expect(publicShare.data.etaSnapshot.sponsorFirstName).toBe('Neha');
      expect(publicShare.data.etaSnapshot.sponsorCity).toBe('Bengaluru');
      expect(publicShare.data.etaSnapshot.parentDisplayName).toBe('Suresh K.');
      expect(publicShare.data.etaSnapshot.parentCity).toBe('Pune');
      expect(publicShare.data.etaSnapshot.blessingNote).toContain('calm recovery');
      expect(typeof publicShare.data.etaSnapshot.clinician.etaMinutes).toBe('number');

      // Strict non-PHI guarantee: no phone numbers, wallet balances, PINs, or ciphertext
      const serialized = JSON.stringify(publicShare.data);
      expect(serialized).not.toContain('9877665544');
      expect(serialized).not.toContain('walletBalanceInr');
      expect(serialized).not.toContain('ciphertext');

      const unknownShare = await apiJson('/api/family-sponsorships/share/unknown_token_9999');
      expect(unknownShare.status).toBe(404);

      const badTokenShare = await apiJson('/api/family-sponsorships/share/bad!');
      expect(badTokenShare.status).toBe(400);
    });
  });

  describe('10. Structured Clinical Consultation Summary API', () => {
    it('returns seeded structured summaries on visits and restricts saving diagnosis, prescriptions, and follow-up instructions to assigned clinicians or admin', async () => {
      const aarav = await otpLogin('+919876543210', 'patient');
      const doctor = await otpLogin('+919820111223', 'staff');

      // Patient visits already expose structured consultation summaries on completed visits
      const visitsRes = await apiJson<{ visits: Array<Record<string, any>> }>('/api/visits', {
        token: aarav.token,
      });
      expect(visitsRes.status).toBe(200);
      const completedPhysio = visitsRes.data.visits.find((v) => v.id === 'visit-0998');
      expect(completedPhysio).toBeDefined();
      expect(completedPhysio?.consultationSummary?.diagnosis).toContain('Supraspinatus');
      expect(completedPhysio?.consultationSummary?.prescriptions?.length).toBeGreaterThanOrEqual(2);
      expect(completedPhysio?.consultationSummary?.followUpInstructions).toContain('pendulum swings');

      // Patient cannot overwrite clinician diagnosis/prescriptions (403 RBAC)
      const forbiddenRes = await apiJson('/api/visits/visit-1001/consultation-summary', {
        method: 'PUT',
        token: aarav.token,
        body: {
          diagnosis: 'Self-diagnosis attempt',
          followUpInstructions: 'Should be rejected',
          prescriptions: [],
        },
      });
      expect(forbiddenRes.status).toBe(403);

      // Assigned doctor updates visit-1001 with structured diagnosis, Rx, and follow-up plan
      const saveRes = await apiJson<{ visit: Record<string, any> }>(
        '/api/visits/visit-1001/consultation-summary',
        {
          method: 'PUT',
          token: doctor.token,
          body: {
            diagnosis: 'Acute Viral Pharyngitis · Stable Upper Respiratory Recovery',
            clinicalFindings: 'Mild posterior pharyngeal erythema; lungs clear bilaterally.',
            vitalsSnapshot: 'Temp 99.1°F · SpO2 99% · BP 118/76',
            prescriptions: [
              {
                medication: 'Paracetamol IP 500 mg',
                dosage: '1 tablet',
                frequency: 'SOS (Max 3 times/day after food)',
                duration: '3 days',
                notes: 'Only if fever exceeds 100°F',
              },
              {
                medication: 'Warm Saline Gargles',
                dosage: '150 ml lukewarm',
                frequency: '3 times daily',
                duration: '5 days',
              },
            ],
            followUpInstructions:
              'Maintain warm fluid intake and vocal rest for 48 hours. Repeat video check-in if throat pain persists.',
            followUpDueAt: '2026-12-16T10:00:00.000Z',
            warningSigns: 'Seek prompt care if high fever > 102°F or breathing difficulty occurs.',
          },
        },
      );
      expect(saveRes.status).toBe(200);
      expect(saveRes.data.visit.consultationSummary.diagnosis).toContain('Acute Viral Pharyngitis');
      expect(saveRes.data.visit.consultationSummary.prescriptions).toHaveLength(2);
      expect(saveRes.data.visit.consultationSummary.prescriptions[0].medication).toBe(
        'Paracetamol IP 500 mg',
      );
      expect(saveRes.data.visit.consultationSummary.followUpInstructions).toContain('vocal rest');

      // Patient immediately sees the saved structured consultation summary in their visits
      const refreshedVisits = await apiJson<{ visits: Array<Record<string, any>> }>('/api/visits', {
        token: aarav.token,
      });
      const updatedVisit = refreshedVisits.data.visits.find((v) => v.id === 'visit-1001');
      expect(updatedVisit?.consultationSummary?.vitalsSnapshot).toContain('SpO2 99%');
    });

    it('registers native Android FCM tokens, dispatches FCM HTTP v1 lock-screen pushes, and prunes UNREGISTERED tokens', async () => {
      const aarav = await otpLogin('+919876543210', 'patient');
      const fakeFcmToken = 'fcm_test_token_android_9f8e7d6c5b4a3210abcdef';

      // 1. Reject malformed short token
      const badRes = await apiJson('/api/push/fcm/subscribe', {
        method: 'POST',
        token: aarav.token,
        body: { token: 'too-short' },
      });
      expect(badRes.status).toBe(400);

      // 2. Register native Android FCM token
      const subRes = await apiJson<{
        subscribed: boolean;
        platform: string;
        deviceCount: number;
        fcmDeviceCount: number;
      }>('/api/push/fcm/subscribe', {
        method: 'POST',
        token: aarav.token,
        body: {
          token: fakeFcmToken,
          platform: 'android',
          deviceLabel: 'Pixel 8 Grow-Life APK',
        },
      });
      expect(subRes.status).toBe(201);
      expect(subRes.data.subscribed).toBe(true);
      expect(subRes.data.platform).toBe('android');
      expect(subRes.data.fcmDeviceCount).toBe(1);

      const statusRes = await apiJson<{
        subscribedDeviceCount: number;
        fcmDeviceCount: number;
        devices: Array<{ channel?: string; deviceLabel: string }>;
      }>('/api/push/status', {
        token: aarav.token,
      });
      expect(statusRes.status).toBe(200);
      expect(statusRes.data.fcmDeviceCount).toBe(1);
      expect(statusRes.data.devices.some((d) => d.channel === 'fcm')).toBe(true);

      // 3. Configure ephemeral RSA service account credentials and intercept Google OAuth2 + FCM HTTP v1 fetch
      const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
      const prevProject = process.env.FCM_PROJECT_ID;
      const prevEmail = process.env.FCM_CLIENT_EMAIL;
      const prevKey = process.env.FCM_PRIVATE_KEY;
      process.env.FCM_PROJECT_ID = 'growlife-test-fcm';
      process.env.FCM_CLIENT_EMAIL = 'fcm-sender@growlife-test-fcm.iam.gserviceaccount.com';
      process.env.FCM_PRIVATE_KEY = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

      const { resetFcmTokenCacheForTests } = await import('../server/fcmPush.ts');
      resetFcmTokenCacheForTests();

      const origFetch = globalThis.fetch;
      const capturedFcmBodies: Array<Record<string, any>> = [];
      let shouldReturnUnregistered = false;

      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString();
        if (url === 'https://oauth2.googleapis.com/token') {
          return new Response(
            JSON.stringify({ access_token: 'mock-google-fcm-access-token', expires_in: 3600 }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url === 'https://fcm.googleapis.com/v1/projects/growlife-test-fcm/messages:send') {
          const authHeader = new Headers(init?.headers).get('Authorization');
          expect(authHeader).toBe('Bearer mock-google-fcm-access-token');
          const parsedBody = JSON.parse(String(init?.body || '{}'));
          capturedFcmBodies.push(parsedBody);
          if (shouldReturnUnregistered) {
            return new Response(
              JSON.stringify({
                error: {
                  code: 404,
                  status: 'NOT_FOUND',
                  details: [{ errorCode: 'UNREGISTERED' }],
                },
              }),
              { status: 404, headers: { 'Content-Type': 'application/json' } },
            );
          }
          return new Response(
            JSON.stringify({ name: 'projects/growlife-test-fcm/messages/msg_123' }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return origFetch(input, init);
      }) as typeof fetch;

      try {
        const testPushRes = await apiJson<{
          ok: boolean;
          sentCount: number;
          fcmSentCount: number;
          fcmConfigured: boolean;
        }>('/api/push/test-lockscreen', {
          method: 'POST',
          token: aarav.token,
          body: { kind: 'medication' },
        });
        expect(testPushRes.status).toBe(200);
        expect(testPushRes.data.ok).toBe(true);
        expect(testPushRes.data.fcmConfigured).toBe(true);
        expect(testPushRes.data.fcmSentCount).toBe(1);
        expect(testPushRes.data.sentCount).toBeGreaterThanOrEqual(1);
        expect(capturedFcmBodies).toHaveLength(1);
        expect(capturedFcmBodies[0].message.token).toBe(fakeFcmToken);
        expect(capturedFcmBodies[0].message.android.notification.channel_id).toBe(
          'growlife_care_alerts',
        );
        expect(capturedFcmBodies[0].message.data.tab).toBe('medications');

        // 4. Verify stale UNREGISTERED FCM token gets pruned automatically
        shouldReturnUnregistered = true;
        const stalePushRes = await apiJson<{
          ok: boolean;
          fcmSentCount: number;
          failedCount: number;
          deviceCount: number;
        }>('/api/push/test-lockscreen', {
          method: 'POST',
          token: aarav.token,
          body: { kind: 'arrival' },
        });
        expect(stalePushRes.status).toBe(200);
        expect(stalePushRes.data.fcmSentCount).toBe(0);
        expect(stalePushRes.data.failedCount).toBeGreaterThanOrEqual(1);

        const afterPruneStatus = await apiJson<{ fcmDeviceCount: number }>('/api/push/status', {
          token: aarav.token,
        });
        expect(afterPruneStatus.data.fcmDeviceCount).toBe(0);

        // 5. Re-register & explicitly unsubscribe via DELETE /api/push/fcm/subscribe
        await apiJson('/api/push/fcm/subscribe', {
          method: 'POST',
          token: aarav.token,
          body: { token: fakeFcmToken },
        });
        const delRes = await apiJson<{ fcmDeviceCount: number; subscribed: boolean }>(
          '/api/push/fcm/subscribe',
          {
            method: 'DELETE',
            token: aarav.token,
            body: { token: fakeFcmToken },
          },
        );
        expect(delRes.status).toBe(200);
        expect(delRes.data.fcmDeviceCount).toBe(0);
      } finally {
        globalThis.fetch = origFetch;
        resetFcmTokenCacheForTests();
        if (prevProject === undefined) delete process.env.FCM_PROJECT_ID;
        else process.env.FCM_PROJECT_ID = prevProject;
        if (prevEmail === undefined) delete process.env.FCM_CLIENT_EMAIL;
        else process.env.FCM_CLIENT_EMAIL = prevEmail;
        if (prevKey === undefined) delete process.env.FCM_PRIVATE_KEY;
        else process.env.FCM_PRIVATE_KEY = prevKey;
      }
    });
  });

  describe('8. Patient Visit Cancellation with Reason & Role Safeguards', () => {
    it('lets patients cancel scheduled visits with patient-appropriate reasons & custom note, notifies clinician, and blocks clinician-only reason codes', async () => {
      const aarav = await otpLogin('+919876543210', 'patient');
      const doctor = await otpLogin('+919820111223', 'staff');

      // Unlock Aarav's wallet if needed (lock-state from prior suites)
      const walletRes = await apiJson<{ walletLocked: boolean; walletBalanceInr: number }>('/api/wallet', {
        token: aarav.token,
      });
      if (walletRes.data.walletLocked) {
        await apiJson('/api/wallet/lock-toggle', {
          method: 'POST',
          token: aarav.token,
          body: { safetyPin: aarav.user.walletSafetyPin },
        });
      }

      const bookOrder1 = await apiJson<{ orderId: string; signature: string }>(
        '/api/payments/create-order',
        {
          method: 'POST',
          token: aarav.token,
          body: { kind: 'booking', serviceId: 'doctor-visit', staffId: 'staff-doc-1' },
        },
      );
      expect(bookOrder1.status).toBe(200);

      const bookVerify1 = await apiJson<{ paymentId: string }>('/api/payments/verify', {
        method: 'POST',
        token: aarav.token,
        body: { orderId: bookOrder1.data.orderId, signature: bookOrder1.data.signature },
      });
      expect(bookVerify1.status).toBe(200);

      const visitRes1 = await apiJson<{ visit: Record<string, any> }>('/api/visits', {
        method: 'POST',
        token: aarav.token,
        body: {
          serviceId: 'doctor-visit',
          staffId: 'staff-doc-1',
          orderId: bookOrder1.data.orderId,
          paymentId: bookVerify1.data.paymentId,
          safetyPin: aarav.user.walletSafetyPin,
          address: 'Indiranagar, Bengaluru',
          symptomsNote: 'Mild fever check',
        },
      });
      expect(visitRes1.status).toBe(201);
      const visitId1 = visitRes1.data.visit.id;

      // Patient cannot spoof clinician-only or arrival-no-show codes
      const spoofRes = await apiJson<{ error: string }>(
        `/api/visits/${encodeURIComponent(visitId1)}/cancel`,
        {
          method: 'POST',
          token: aarav.token,
          body: { reasonCode: 'clinician_cancelled' },
        },
      );
      expect(spoofRes.status).toBe(400);
      expect(spoofRes.data.error).toMatch(/patient cancellation/i);

      const spoofArrivalRes = await apiJson<{ error: string }>(
        `/api/visits/${encodeURIComponent(visitId1)}/cancel`,
        {
          method: 'POST',
          token: aarav.token,
          body: { reasonCode: 'patient_unavailable_on_arrival' },
        },
      );
      expect(spoofArrivalRes.status).toBe(400);

      // Patient cancels with valid reason 'symptoms_resolved' and custom sanitized note
      const cancelOkRes = await apiJson<{
        visit: Record<string, any>;
        cancellation: Record<string, any>;
        refundTracking: Record<string, any>;
      }>(`/api/visits/${encodeURIComponent(visitId1)}/cancel`, {
        method: 'POST',
        token: aarav.token,
        body: {
          reasonCode: 'symptoms_resolved',
          reasonLabel: 'Fever subsided after rest. <script>alert(1)</script>',
        },
      });
      expect(cancelOkRes.status).toBe(200);
      expect(cancelOkRes.data.visit.status).toBe('cancelled');
      expect(cancelOkRes.data.cancellation.reasonCode).toBe('symptoms_resolved');
      expect(cancelOkRes.data.cancellation.reasonLabel).toContain('Patient recovered');
      expect(cancelOkRes.data.cancellation.reasonLabel).toContain('Fever subsided after rest.');
      expect(cancelOkRes.data.cancellation.reasonLabel).not.toContain('<script>');
      expect(cancelOkRes.data.refundTracking.penaltyDeductedInr).toBe(0);
      expect(cancelOkRes.data.refundTracking.netRefundedInr).toBe(
        visitRes1.data.visit.amountPaidInr,
      );

      // Verify assigned clinician received cancellation notification
      const docNotifRes = await apiJson<{ notifications: Array<Record<string, any>> }>(
        '/api/notifications',
        { token: doctor.token },
      );
      expect(docNotifRes.status).toBe(200);
      expect(
        docNotifRes.data.notifications.some(
          (n) =>
            typeof n.body === 'string' &&
            n.body.includes(visitId1) &&
            n.body.includes('Patient recovered'),
        ),
      ).toBe(true);

      // Helper to book a fresh visit for Aarav
      async function bookVisitForAarav() {
        const order = await apiJson<{ orderId: string; signature: string }>(
          '/api/payments/create-order',
          {
            method: 'POST',
            token: aarav.token,
            body: { kind: 'booking', serviceId: 'doctor-visit', staffId: 'staff-doc-1' },
          },
        );
        expect(order.status).toBe(200);
        const verify = await apiJson<{ paymentId: string }>('/api/payments/verify', {
          method: 'POST',
          token: aarav.token,
          body: { orderId: order.data.orderId, signature: order.data.signature },
        });
        expect(verify.status).toBe(200);
        const created = await apiJson<{ visit: Record<string, any> }>('/api/visits', {
          method: 'POST',
          token: aarav.token,
          body: {
            serviceId: 'doctor-visit',
            staffId: 'staff-doc-1',
            orderId: order.data.orderId,
            paymentId: verify.data.paymentId,
            safetyPin: aarav.user.walletSafetyPin,
            address: 'Indiranagar, Bengaluru',
            symptomsNote: 'Follow-up check',
          },
        });
        expect(created.status).toBe(201);
        return created.data.visit;
      }

      // 2nd cancellation with 'random_reason' (no strong reason) incurs immediate 3% charge
      const v2 = await bookVisitForAarav();
      const expectedRandomFee = Number((v2.amountPaidInr * 0.03).toFixed(2));
      const cancelRandomRes = await apiJson<{
        cancellation: Record<string, any>;
        refundTracking: Record<string, any>;
      }>(`/api/visits/${encodeURIComponent(v2.id)}/cancel`, {
        method: 'POST',
        token: aarav.token,
        body: { reasonCode: 'random_reason' },
      });
      expect(cancelRandomRes.status).toBe(200);
      expect(cancelRandomRes.data.cancellation.penaltyPercent).toBe(3);
      expect(cancelRandomRes.data.refundTracking.penaltyDeductedInr).toBe(expectedRandomFee);
      expect(cancelRandomRes.data.refundTracking.netRefundedInr).toBe(
        Number((v2.amountPaidInr - expectedRandomFee).toFixed(2)),
      );

      // 3rd casual cancellation ('rescheduled_early') after >2 prior cancellations incurs 3% charge
      const v3 = await bookVisitForAarav();
      const expectedRepeatFee = Number((v3.amountPaidInr * 0.03).toFixed(2));
      const cancelRepeatRes = await apiJson<{
        cancellation: Record<string, any>;
        refundTracking: Record<string, any>;
      }>(`/api/visits/${encodeURIComponent(v3.id)}/cancel`, {
        method: 'POST',
        token: aarav.token,
        body: { reasonCode: 'rescheduled_early' },
      });
      expect(cancelRepeatRes.status).toBe(200);
      expect(cancelRepeatRes.data.cancellation.penaltyPercent).toBe(3);
      expect(cancelRepeatRes.data.cancellation.strictActionTaken).toContain('3% cancellation charge');
      expect(cancelRepeatRes.data.refundTracking.penaltyDeductedInr).toBe(expectedRepeatFee);
      expect(cancelRepeatRes.data.refundTracking.netRefundedInr).toBe(
        Number((v3.amountPaidInr - expectedRepeatFee).toFixed(2)),
      );

      // Even after repeated cancellations, a strong medical emergency remains 0% fee (100% refund)
      const v4 = await bookVisitForAarav();
      const cancelEmergencyRes = await apiJson<{
        cancellation: Record<string, any>;
        refundTracking: Record<string, any>;
      }>(`/api/visits/${encodeURIComponent(v4.id)}/cancel`, {
        method: 'POST',
        token: aarav.token,
        body: { reasonCode: 'medical_emergency_108' },
      });
      expect(cancelEmergencyRes.status).toBe(200);
      expect(cancelEmergencyRes.data.cancellation.penaltyPercent).toBe(0);
      expect(cancelEmergencyRes.data.refundTracking.penaltyDeductedInr).toBe(0);
      expect(cancelEmergencyRes.data.refundTracking.netRefundedInr).toBe(v4.amountPaidInr);
    });
  });

  describe('10. Biometric Fingerprint Enrollment, Challenge-Response Sign-In & Revocation', () => {
    it('enrolls patient and staff ECDSA P-256 device keys, verifies single-use challenges, blocks replays & portal mismatches, revokes, and purges on account delete', async () => {
      const patientLogin = await otpLogin('+919877112299', 'patient', 'Biometric Patient');
      const staffLogin = await otpLogin('+919820111223', 'staff');

      // Generate ECDSA P-256 keypair via WebCrypto / Node webcrypto (matches browser/Android WebView behavior)
      const patPair = await globalThis.crypto.subtle.generateKey(
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['sign', 'verify'],
      );
      const patSpki = Buffer.from(
        await globalThis.crypto.subtle.exportKey('spki', patPair.publicKey),
      ).toString('base64');

      const staffPair = await globalThis.crypto.subtle.generateKey(
        { name: 'ECDSA', namedCurve: 'P-256' },
        false,
        ['sign', 'verify'],
      );
      const staffSpki = Buffer.from(
        await globalThis.crypto.subtle.exportKey('spki', staffPair.publicKey),
      ).toString('base64');

      // Unauthenticated enroll rejected & malformed key rejected
      const unauthEnroll = await apiJson('/api/auth/biometric/enroll', {
        method: 'POST',
        body: { deviceId: 'dev_unauth_1234', publicKeySpkiBase64: patSpki },
      });
      expect(unauthEnroll.status).toBe(401);

      const badKeyEnroll = await apiJson('/api/auth/biometric/enroll', {
        method: 'POST',
        token: patientLogin.token,
        body: { deviceId: 'dev_android_pat_1', publicKeySpkiBase64: 'not-a-valid-key' },
      });
      expect(badKeyEnroll.status).toBe(400);

      // Enroll Patient & Staff
      const patEnroll = await apiJson<{ credentialId: string; deviceId: string }>(
        '/api/auth/biometric/enroll',
        {
          method: 'POST',
          token: patientLogin.token,
          body: {
            deviceId: 'dev_android_pat_1',
            deviceLabel: 'Pixel Test',
            biometryLabel: 'Fingerprint',
            publicKeySpkiBase64: patSpki,
          },
        },
      );
      expect(patEnroll.status).toBe(201);
      expect(patEnroll.data.credentialId).toMatch(/^bio-/);

      const staffEnroll = await apiJson<{ credentialId: string; deviceId: string }>(
        '/api/auth/biometric/enroll',
        {
          method: 'POST',
          token: staffLogin.token,
          body: {
            deviceId: 'dev_android_staff_1',
            deviceLabel: 'Clinician Tablet',
            biometryLabel: 'Fingerprint',
            publicKeySpkiBase64: staffSpki,
          },
        },
      );
      expect(staffEnroll.status).toBe(201);

      // Status endpoint confirms active credential on device
      const statusRes = await apiJson<{ enrolledOnDevice: boolean; credentialsCount: number }>(
        '/api/auth/biometric/status?deviceId=dev_android_pat_1',
        { token: patientLogin.token },
      );
      expect(statusRes.status).toBe(200);
      expect(statusRes.data.enrolledOnDevice).toBe(true);
      expect(statusRes.data.credentialsCount).toBe(1);

      async function signChallenge(
        credId: string,
        devId: string,
        nonce: string,
        privKey: CryptoKey,
      ) {
        const sigBuf = await globalThis.crypto.subtle.sign(
          { name: 'ECDSA', hash: 'SHA-256' },
          privKey,
          new TextEncoder().encode(`grow-life-bio-v1:${credId}:${devId}:${nonce}`),
        );
        return Buffer.from(sigBuf).toString('base64');
      }

      // Challenge + Patient Sign In succeeds
      const patChal = await apiJson<{ challengeNonce: string }>('/api/auth/biometric/challenge', {
        method: 'POST',
        body: { credentialId: patEnroll.data.credentialId, deviceId: 'dev_android_pat_1' },
      });
      expect(patChal.status).toBe(200);
      const patSig = await signChallenge(
        patEnroll.data.credentialId,
        'dev_android_pat_1',
        patChal.data.challengeNonce,
        patPair.privateKey,
      );

      // Portal mismatch check (patient credential cannot sign in under staff portal)
      const portalMismatch = await apiJson('/api/auth/biometric/verify', {
        method: 'POST',
        body: {
          credentialId: patEnroll.data.credentialId,
          deviceId: 'dev_android_pat_1',
          challengeNonce: patChal.data.challengeNonce,
          signatureBase64: patSig,
          portal: 'staff',
        },
      });
      expect(portalMismatch.status).toBe(403);

      // Re-issue challenge since single-use challenge was consumed on mismatch attempt
      const patChal2 = await apiJson<{ challengeNonce: string }>('/api/auth/biometric/challenge', {
        method: 'POST',
        body: { credentialId: patEnroll.data.credentialId, deviceId: 'dev_android_pat_1' },
      });
      const patSig2 = await signChallenge(
        patEnroll.data.credentialId,
        'dev_android_pat_1',
        patChal2.data.challengeNonce,
        patPair.privateKey,
      );

      const patVerify = await apiJson<{ token: string; user: Record<string, any>; verificationMethod: string }>(
        '/api/auth/biometric/verify',
        {
          method: 'POST',
          body: {
            credentialId: patEnroll.data.credentialId,
            deviceId: 'dev_android_pat_1',
            challengeNonce: patChal2.data.challengeNonce,
            signatureBase64: patSig2,
            portal: 'patient',
          },
        },
      );
      expect(patVerify.status).toBe(200);
      expect(patVerify.data.verificationMethod).toBe('biometric_fingerprint');
      expect(patVerify.data.user.id).toBe(patientLogin.user.id);
      expect(typeof patVerify.data.token).toBe('string');

      // Replay with exact same nonce is blocked
      const replayRes = await apiJson('/api/auth/biometric/verify', {
        method: 'POST',
        body: {
          credentialId: patEnroll.data.credentialId,
          deviceId: 'dev_android_pat_1',
          challengeNonce: patChal2.data.challengeNonce,
          signatureBase64: patSig2,
          portal: 'patient',
        },
      });
      expect(replayRes.status).toBe(401);

      // Staff biometric sign-in succeeds cleanly
      const staffChal = await apiJson<{ challengeNonce: string }>('/api/auth/biometric/challenge', {
        method: 'POST',
        body: { credentialId: staffEnroll.data.credentialId, deviceId: 'dev_android_staff_1' },
      });
      const staffSig = await signChallenge(
        staffEnroll.data.credentialId,
        'dev_android_staff_1',
        staffChal.data.challengeNonce,
        staffPair.privateKey,
      );
      const staffVerify = await apiJson<{ token: string; user: Record<string, any> }>(
        '/api/auth/biometric/verify',
        {
          method: 'POST',
          body: {
            credentialId: staffEnroll.data.credentialId,
            deviceId: 'dev_android_staff_1',
            challengeNonce: staffChal.data.challengeNonce,
            signatureBase64: staffSig,
            portal: 'staff',
          },
        },
      );
      expect(staffVerify.status).toBe(200);
      expect(staffVerify.data.user.role).toBe('staff');

      // Revoke staff credential & confirm subsequent challenge returns 404
      const revokeRes = await apiJson<{ revokedCount: number }>('/api/auth/biometric/revoke', {
        method: 'POST',
        token: staffLogin.token,
        body: { credentialId: staffEnroll.data.credentialId },
      });
      expect(revokeRes.status).toBe(200);
      expect(revokeRes.data.revokedCount).toBe(1);

      const revokedChal = await apiJson('/api/auth/biometric/challenge', {
        method: 'POST',
        body: { credentialId: staffEnroll.data.credentialId, deviceId: 'dev_android_staff_1' },
      });
      expect(revokedChal.status).toBe(404);

      // Full account deletion purges remaining biometric credentials for patient
      const delRes = await apiJson('/api/account/delete', {
        method: 'POST',
        token: patientLogin.token,
        body: { scope: 'full_account', confirmText: 'DELETE' },
      });
      expect(delRes.status).toBe(200);

      const postDeleteChal = await apiJson('/api/auth/biometric/challenge', {
        method: 'POST',
        body: { credentialId: patEnroll.data.credentialId, deviceId: 'dev_android_pat_1' },
      });
      expect(postDeleteChal.status).toBe(404);
    });
  });

  describe('11. Instagram-Style Community Follow Graph, Universal Reel/Photo Creation & Owner Deletion', () => {
    it('supports bidirectional follow between patients, doctors, and community users without exposing PII, allows every user to post reels/photos/comments, and restricts deletes to owners', async () => {
      const kabir = await otpLogin('+919811223344', 'patient', 'Kabir Verma');
      const doctor = await otpLogin('+919820111223', 'staff');

      // 1. Public community profiles endpoint strips private PII (phone, PIN, address)
      const publicProfilesRes = await apiJson<{
        profiles: Array<Record<string, any>>;
        myAccountKey: string | null;
      }>('/api/community/profiles');
      expect(publicProfilesRes.status).toBe(200);
      expect(publicProfilesRes.data.myAccountKey).toBeNull();
      const rawProfilesJson = JSON.stringify(publicProfilesRes.data.profiles);
      expect(rawProfilesJson).not.toContain('9811223344');
      expect(rawProfilesJson).not.toContain('walletSafetyPin');
      expect(rawProfilesJson).not.toContain('walletBalanceInr');

      // 2. Auth & self-follow guards
      const unauthFollow = await apiJson('/api/community/follow', {
        method: 'POST',
        body: { targetKey: 'user-staff-1' },
      });
      expect(unauthFollow.status).toBe(401);

      const selfFollow = await apiJson('/api/community/follow', {
        method: 'POST',
        token: kabir.token,
        body: { targetKey: kabir.user.id },
      });
      expect(selfFollow.status).toBe(400);

      // 3. Kabir follows Dr. Meera via canonical staff ID 'staff-doc-1' -> maps to 'user-staff-1'
      const followDoc = await apiJson<{
        following: boolean;
        targetProfile: Record<string, any>;
        callerProfile: Record<string, any>;
      }>('/api/community/follow', {
        method: 'POST',
        token: kabir.token,
        body: { targetKey: 'staff-doc-1' },
      });
      expect(followDoc.status).toBe(200);
      expect(followDoc.data.following).toBe(true);
      expect(followDoc.data.targetProfile.accountKey).toBe('user-staff-1');
      expect(followDoc.data.targetProfile.isFollowing).toBe(true);
      expect(followDoc.data.callerProfile.followingCount).toBe(1);

      // 4. Dr. Meera signs in & follows Kabir back -> mutual followsYou + isFollowing
      const doctorFollowBack = await apiJson<{
        following: boolean;
        targetProfile: Record<string, any>;
      }>('/api/community/follow', {
        method: 'POST',
        token: doctor.token,
        body: { targetKey: kabir.user.id },
      });
      expect(doctorFollowBack.status).toBe(200);
      expect(doctorFollowBack.data.following).toBe(true);
      expect(doctorFollowBack.data.targetProfile.followsYou).toBe(true);
      expect(doctorFollowBack.data.targetProfile.isFollowing).toBe(true);

      // Confirm from Kabir's perspective
      const kabirView = await apiJson<{
        profiles: Array<Record<string, any>>;
        myAccountKey: string;
      }>('/api/community/profiles', { token: kabir.token });
      expect(kabirView.status).toBe(200);
      expect(kabirView.data.myAccountKey).toBe(kabir.user.id);
      const meeraFromKabir = kabirView.data.profiles.find((p) => p.accountKey === 'user-staff-1');
      expect(meeraFromKabir?.isFollowing).toBe(true);
      expect(meeraFromKabir?.followsYou).toBe(true);

      // 5. Patient posts a standalone Educational Video Reel without tagging a clinician
      const createReelRes = await apiJson<{ reel: Record<string, any> }>('/api/reels', {
        method: 'POST',
        token: kabir.token,
        body: {
          contentType: 'educational_video',
          topicTag: 'Medical Education',
          staffId: 'none',
          title: 'Daily Hydration & Resting Heart Rate Log',
          caption: 'Tracking morning hydration and pulse before physician tele-review.',
          clinicalKeyTakeaway: 'Record resting pulse after 5 minutes sitting.',
        },
      });
      expect(createReelRes.status).toBe(201);
      expect(createReelRes.data.reel.authorAccountKey).toBe(kabir.user.id);
      expect(createReelRes.data.reel.contentType).toBe('educational_video');
      const reelId = createReelRes.data.reel.id;

      // 6. Dr. Meera comments on Kabir's educational reel
      const commentRes = await apiJson<{ reel: Record<string, any> }>(
        `/api/reels/${encodeURIComponent(reelId)}/comment`,
        {
          method: 'POST',
          token: doctor.token,
          body: { text: 'Great patient habit! Keep noting sitting pulse daily.' },
        },
      );
      expect(commentRes.status).toBe(201);
      expect(commentRes.data.reel.comments).toHaveLength(1);
      expect(commentRes.data.reel.comments[0].authorName).toContain('Meera');

      // 7. Kabir creates a Photo Post; non-owner (Dr. Meera) gets 403 on delete; owner gets 200
      const createPostRes = await apiJson<{ post: Record<string, any> }>('/api/social-posts', {
        method: 'POST',
        token: kabir.token,
        body: {
          postType: 'photo_post',
          topic: 'Healing & Recovery',
          title: 'Morning Sunlight Walk Milestone',
          caption: 'Morning sunlight walk after recovery milestone.',
        },
      });
      expect(createPostRes.status).toBe(201);
      const postId = createPostRes.data.post.id;

      const forbiddenDeletePost = await apiJson(
        `/api/social-posts/${encodeURIComponent(postId)}`,
        { method: 'DELETE', token: doctor.token },
      );
      expect(forbiddenDeletePost.status).toBe(403);

      const forbiddenDeleteReel = await apiJson(`/api/reels/${encodeURIComponent(reelId)}`, {
        method: 'DELETE',
        token: doctor.token,
      });
      expect(forbiddenDeleteReel.status).toBe(403);

      const ownerDeletePost = await apiJson(`/api/social-posts/${encodeURIComponent(postId)}`, {
        method: 'DELETE',
        token: kabir.token,
      });
      expect(ownerDeletePost.status).toBe(200);

      const ownerDeleteReel = await apiJson(`/api/reels/${encodeURIComponent(reelId)}`, {
        method: 'DELETE',
        token: kabir.token,
      });
      expect(ownerDeleteReel.status).toBe(200);
    });
  });

  describe('12. Dental, Mental Health, Ambulance Onboarding, Admin-Only Settlements & Photo-Free Dual E-Consent', () => {
    it('exposes dental-health, ambulance-service, and mental health catalog services, restricts settlements to admin, registers ambulance partners, and releases payout via photo-free dual E-Consent', async () => {
      // 1. Catalog exposes dental-health, ambulance-service, and clear mental health labeling
      const catalogRes = await apiJson<{ services: Array<Record<string, any>>; staff: Array<Record<string, any>> }>(
        '/api/catalog',
      );
      expect(catalogRes.status).toBe(200);
      const dentalSvc = catalogRes.data.services.find((s) => s.id === 'dental-health');
      const ambulanceSvc = catalogRes.data.services.find((s) => s.id === 'ambulance-service');
      const psychSvc = catalogRes.data.services.find((s) => s.id === 'psychology-therapy');
      expect(dentalSvc).toBeTruthy();
      expect(ambulanceSvc).toBeTruthy();
      expect(psychSvc).toBeTruthy();
      expect(`${psychSvc?.name} ${psychSvc?.tagline}`).toMatch(/Mental Health/i);

      // 2. Settlements endpoint is strictly admin-only (403 for Patient & Staff, 200 for Admin)
      const patient = await otpLogin('+919876543210', 'patient');
      const doctor = await otpLogin('+919820111223', 'staff');
      const admin = await otpLogin('+919900000001', 'staff');

      expect((await apiJson('/api/settlements', { token: patient.token })).status).toBe(403);
      expect((await apiJson('/api/settlements', { token: doctor.token })).status).toBe(403);
      const adminSettlements = await apiJson<{ summary: Record<string, any> }>('/api/settlements', {
        token: admin.token,
      });
      expect(adminSettlements.status).toBe(200);
      expect(adminSettlements.data.summary).toBeTruthy();

      // 3. Ambulance owner/EMT OTP signup creates staff record linked to ambulance-service and accepts permit doc
      const ambPhone = '+919845001122';
      const ambReq = await apiJson<{ sandboxOtpPreview: string }>('/api/auth/request-otp', {
        method: 'POST',
        body: {
          phone: ambPhone,
          role: 'staff',
          name: 'Vikram Rescue EMS',
          discipline: 'ambulance',
          specialty: 'ambulance-service',
          registrationNumber: 'KA-01-AMB-9088',
        },
      });
      expect(ambReq.status).toBe(200);
      const ambVerify = await apiJson<{ token: string; user: Record<string, any> }>('/api/auth/verify-otp', {
        method: 'POST',
        body: { phone: ambPhone, otp: ambReq.data.sandboxOtpPreview, role: 'staff' },
      });
      expect(ambVerify.status).toBe(200);
      const ambStaffId = ambVerify.data.user.staffId;
      expect(typeof ambStaffId).toBe('string');

      const updatedCatalog = await apiJson<{ staff: Array<Record<string, any>> }>('/api/catalog');
      const createdAmbStaff = updatedCatalog.data.staff.find((s) => s.id === ambStaffId);
      expect(createdAmbStaff).toBeTruthy();
      expect(createdAmbStaff?.serviceIds).toContain('ambulance-service');

      const docUpload = await apiJson<{ document: Record<string, any> }>('/api/staff/documents', {
        method: 'POST',
        token: ambVerify.data.token,
        body: {
          staffId: ambStaffId,
          type: 'Ambulance Registration & Permit',
          fileName: 'ems_permit_ka01.pdf',
          registrationNumber: 'KA-01-AMB-9088',
        },
      });
      expect(docUpload.status).toBe(201);

      // 4. Photo-free Dual Digital E-Consent immediately unlocks escrow payout without photos or QR
      const orderRes = await apiJson<{ orderId: string; signature: string }>(
        '/api/payments/create-order',
        {
          method: 'POST',
          token: patient.token,
          body: { kind: 'booking', serviceId: 'dental-health', staffId: 'staff-dental-1' },
        },
      );
      expect(orderRes.status).toBe(200);

      const payRes = await apiJson<{ paymentId: string }>('/api/payments/verify', {
        method: 'POST',
        token: patient.token,
        body: { orderId: orderRes.data.orderId, signature: orderRes.data.signature },
      });
      expect(payRes.status).toBe(200);

      const dentalVisitRes = await apiJson<{ visit: Record<string, any> }>('/api/visits', {
        method: 'POST',
        token: patient.token,
        body: {
          serviceId: 'dental-health',
          staffId: 'staff-dental-1',
          orderId: orderRes.data.orderId,
          paymentId: payRes.data.paymentId,
          address: 'Indiranagar, Bengaluru',
          symptomsNote: 'Severe molar toothache and gum tenderness',
        },
      });
      expect(dentalVisitRes.status).toBe(201);
      const dentalVisitId = dentalVisitRes.data.visit.id;

      // Both patient & assigned dental clinician sign digital E-Consent (ZERO photo uploads, ZERO QR scans)
      const pSign = await apiJson(`/api/visits/${encodeURIComponent(dentalVisitId)}/consent/sign`, {
        method: 'POST',
        token: patient.token,
        body: {},
      });
      expect(pSign.status).toBe(200);

      // Admin or assigned staff can sign staff copy; sign via admin on behalf of staff side for verification
      const sSign = await apiJson(`/api/visits/${encodeURIComponent(dentalVisitId)}/consent/sign`, {
        method: 'POST',
        token: admin.token,
        body: { side: 'staff' },
      });
      expect(sSign.status).toBe(200);

      const releaseRes = await apiJson<{ visit: Record<string, any>; payoutReleasedInr: number }>(
        `/api/visits/${encodeURIComponent(dentalVisitId)}/consent/confirm-payout`,
        {
          method: 'POST',
          token: patient.token,
          body: { clinicalSummary: 'Digital E-Consent dental triage completed cleanly.' },
        },
      );
      expect(releaseRes.status).toBe(200);
      expect(releaseRes.data.visit.status).toBe('completed');
      expect(releaseRes.data.payoutReleasedInr).toBeGreaterThan(0);
    });
  });

  describe('13. Ambulance Owner Sign-In & Document Verification API', () => {
    it('supports seeded Ambulance Owner sign-in, strict document upload validation, ownership/RBAC enforcement, and admin per-document verification', async () => {
      const patient = await otpLogin('+919876543210', 'patient');
      const verifiedAmb = await otpLogin('+919845111108', 'staff');
      const pendingAmb = await otpLogin('+919845111109', 'staff');
      const admin = await otpLogin('+919900000001', 'staff');

      expect(verifiedAmb.user.staffId).toBe('staff-amb-1');
      expect(verifiedAmb.user.growLifeUserId).toBe('GRW-AM-2017');
      expect(pendingAmb.user.staffId).toBe('staff-amb-pending-1');
      expect(pendingAmb.user.growLifeUserId).toBe('GRW-AM-2019');

      const crossUpload = await apiJson('/api/staff/documents', {
        method: 'POST',
        token: verifiedAmb.token,
        body: {
          staffId: 'staff-amb-pending-1',
          type: 'Vehicle Insurance & Fitness Certificate',
          fileName: 'spoof.jpg',
        },
      });
      expect(crossUpload.status).toBe(403);

      const invalidType = await apiJson('/api/staff/documents', {
        method: 'POST',
        token: pendingAmb.token,
        body: {
          staffId: 'staff-amb-pending-1',
          type: 'Fake Certificate Type',
          fileName: 'fake.pdf',
        },
      });
      expect(invalidType.status).toBe(400);

      const invalidExpiry = await apiJson('/api/staff/documents', {
        method: 'POST',
        token: pendingAmb.token,
        body: {
          staffId: 'staff-amb-pending-1',
          type: 'Vehicle Insurance & Fitness Certificate',
          fileName: 'insurance.jpg',
          expiryDate: '12/31/2027',
        },
      });
      expect(invalidExpiry.status).toBe(400);

      const badDataUrl = await apiJson('/api/staff/documents', {
        method: 'POST',
        token: pendingAmb.token,
        body: {
          staffId: 'staff-amb-pending-1',
          type: 'Vehicle Insurance & Fitness Certificate',
          fileName: 'insurance.svg',
          fileDataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
        },
      });
      expect(badDataUrl.status).toBe(400);

      const validJpegScan = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAA==';
      const uploadRes = await apiJson<{ document: Record<string, any> }>('/api/staff/documents', {
        method: 'POST',
        token: pendingAmb.token,
        body: {
          staffId: 'staff-amb-pending-1',
          type: 'Driver Commercial License & EMT Cert',
          fileName: 'rajesh_emt_dl.jpg',
          documentNumber: 'KA05-DL-2026-8812',
          vehicleNumber: 'KA-05-G-9920',
          expiryDate: '2029-08-31',
          fileDataUrl: validJpegScan,
        },
      });
      expect(uploadRes.status).toBe(201);
      expect(uploadRes.data.document.status).toBe('pending');
      expect(uploadRes.data.document.documentNumber).toBe('KA05-DL-2026-8812');
      expect(uploadRes.data.document.vehicleNumber).toBe('KA-05-G-9920');
      expect(uploadRes.data.document.expiryDate).toBe('2029-08-31');
      const uploadedDocId = uploadRes.data.document.id as string;

      const patientStaffView = await apiJson<{ staff: Array<Record<string, any>> }>('/api/staff', {
        token: patient.token,
      });
      const pendingFromPatient = patientStaffView.data.staff.find(
        (s) => s.id === 'staff-amb-pending-1',
      );
      const uploadedDocFromPatient = pendingFromPatient?.documents?.find(
        (d: Record<string, any>) => d.id === uploadedDocId,
      );
      expect(uploadedDocFromPatient).toBeTruthy();
      expect(uploadedDocFromPatient.fileDataUrl).toBeUndefined();
      expect(uploadedDocFromPatient.documentNumber).toBeUndefined();

      const ownerStaffView = await apiJson<{ staff: Array<Record<string, any>> }>('/api/staff', {
        token: pendingAmb.token,
      });
      const pendingFromOwner = ownerStaffView.data.staff.find(
        (s) => s.id === 'staff-amb-pending-1',
      );
      const uploadedDocFromOwner = pendingFromOwner?.documents?.find(
        (d: Record<string, any>) => d.id === uploadedDocId,
      );
      expect(uploadedDocFromOwner?.fileDataUrl).toBe(validJpegScan);
      expect(uploadedDocFromOwner?.documentNumber).toBe('KA05-DL-2026-8812');

      const nonAdminReview = await apiJson(
        `/api/staff/staff-amb-pending-1/documents/${encodeURIComponent(uploadedDocId)}/review`,
        {
          method: 'POST',
          token: pendingAmb.token,
          body: { decision: 'verified' },
        },
      );
      expect(nonAdminReview.status).toBe(403);

      const adminReview = await apiJson<{ document: Record<string, any>; staff: Record<string, any> }>(
        `/api/staff/staff-amb-pending-1/documents/${encodeURIComponent(uploadedDocId)}/review`,
        {
          method: 'POST',
          token: admin.token,
          body: { decision: 'verified', notes: 'RTO & EMT badge verified' },
        },
      );
      expect(adminReview.status).toBe(200);
      expect(adminReview.data.document.status).toBe('verified');
      expect(adminReview.data.document.verifiedByName).toBe(admin.user.name);
      expect(typeof adminReview.data.document.verifiedAt).toBe('string');

      const verifyPartner = await apiJson<{ staff: Record<string, any> }>(
        '/api/staff/staff-amb-pending-1/verify',
        {
          method: 'POST',
          token: admin.token,
          body: { verificationStatus: 'verified', verificationNotes: 'Fleet & driver verified' },
        },
      );
      expect(verifyPartner.status).toBe(200);
      expect(verifyPartner.data.staff.verificationStatus).toBe('verified');
    });
  });

  describe('14. Live Ambulance Fleet Tracking Map API', () => {
    it('enforces verified ambulance owner and admin RBAC, redacts unassigned emergency call PHI, and reflects live GPS & dispatcher reassignments', async () => {
      const unauth = await apiJson('/api/ambulance/fleet');
      expect(unauth.status).toBe(401);

      const patient = await otpLogin('+919876543210', 'patient');
      const doctor = await otpLogin('+919820111223', 'staff');
      const verifiedAmb = await otpLogin('+919845111108', 'staff');
      const admin = await otpLogin('+919900000001', 'staff');

      const patientDenied = await apiJson<{ code?: string }>('/api/ambulance/fleet', {
        token: patient.token,
      });
      expect(patientDenied.status).toBe(403);
      expect(patientDenied.data.code).toBe('AMBULANCE_FLEET_FORBIDDEN');

      const doctorDenied = await apiJson<{ code?: string }>('/api/ambulance/fleet', {
        token: doctor.token,
      });
      expect(doctorDenied.status).toBe(403);
      expect(doctorDenied.data.code).toBe('AMBULANCE_FLEET_FORBIDDEN');

      // Register a fresh unverified/pending ambulance owner via OTP
      const pendingPhone = '+919845778899';
      const pendingReq = await apiJson<{ sandboxOtpPreview: string }>('/api/auth/request-otp', {
        method: 'POST',
        body: {
          phone: pendingPhone,
          role: 'staff',
          name: 'Kiran Fleet EMS',
          discipline: 'ambulance',
          specialty: 'ambulance-service',
          registrationNumber: 'KA04-AMB-5521',
        },
      });
      const pendingLogin = await apiJson<{ token: string; user: Record<string, any> }>(
        '/api/auth/verify-otp',
        {
          method: 'POST',
          body: { phone: pendingPhone, otp: pendingReq.data.sandboxOtpPreview, role: 'staff' },
        },
      );
      expect(pendingLogin.status).toBe(200);

      const pendingDenied = await apiJson<{ code?: string }>('/api/ambulance/fleet', {
        token: pendingLogin.data.token,
      });
      expect(pendingDenied.status).toBe(403);
      expect(pendingDenied.data.code).toBe('AMBULANCE_KYC_REQUIRED');

      // Verified ambulance owner sees verified fleet + masked unassigned call + full assigned call
      const ownerFleet = await apiJson<{
        viewerRole: string;
        viewerStaffId: string;
        vehicles: Array<Record<string, any>>;
        activeCalls: Array<Record<string, any>>;
        summary: Record<string, number>;
      }>('/api/ambulance/fleet', {
        token: verifiedAmb.token,
      });
      expect(ownerFleet.status).toBe(200);
      expect(ownerFleet.data.viewerRole).toBe('ambulance_owner');
      expect(ownerFleet.data.viewerStaffId).toBe('staff-amb-1');
      expect(ownerFleet.data.vehicles.some((v) => v.vehicleNumber === 'KA-03-G-4410')).toBe(true);
      expect(ownerFleet.data.vehicles.some((v) => v.vehicleNumber === 'KA-01-G-7821')).toBe(true);

      const ownCall = ownerFleet.data.activeCalls.find((c) => c.id === 'visit-amb-1006');
      const peerCall = ownerFleet.data.activeCalls.find((c) => c.id === 'visit-amb-1007');
      expect(ownCall).toBeTruthy();
      expect(ownCall?.isAssignedToCaller).toBe(true);
      expect(ownCall?.patientDisplayName).toBe('Meera Deshmukh');
      expect(ownCall?.areaLabel).toContain('58 HAL 3rd Stage');

      expect(peerCall).toBeTruthy();
      expect(peerCall?.isAssignedToCaller).toBe(false);
      expect(peerCall?.patientDisplayName).toBe('Meera D.');
      expect(peerCall?.areaLabel).not.toContain('142 8th Main');
      expect(peerCall?.symptomsSummary).not.toContain('dialysis');

      // Live GPS step updates vehicle coordinates returned by /api/ambulance/fleet
      const beforeAmb1 = ownerFleet.data.vehicles.find((v) => v.staffId === 'staff-amb-1')!;
      const simRes = await apiJson<{ location: { lat: number; lng: number } }>(
        '/api/staff/staff-amb-1/simulate-step',
        {
          method: 'POST',
          token: verifiedAmb.token,
          body: { targetLat: 12.9718, targetLng: 77.6512 },
        },
      );
      expect(simRes.status).toBe(200);

      // Admin sees unredacted fleet and can reassign emergency dispatch visit-amb-1007
      const reassignRes = await apiJson('/api/admin/visits/visit-amb-1007', {
        method: 'PATCH',
        token: admin.token,
        body: { staffId: 'staff-amb-1', reason: 'Dispatcher live fleet override' },
      });
      expect(reassignRes.status).toBe(200);

      const adminFleet = await apiJson<{
        viewerRole: string;
        vehicles: Array<Record<string, any>>;
        activeCalls: Array<Record<string, any>>;
      }>('/api/ambulance/fleet', {
        token: admin.token,
      });
      expect(adminFleet.status).toBe(200);
      expect(adminFleet.data.viewerRole).toBe('admin');

      const afterAmb1 = adminFleet.data.vehicles.find((v) => v.staffId === 'staff-amb-1')!;
      expect(afterAmb1.currentLocation.lat).not.toBe(beforeAmb1.currentLocation.lat);
      const reassignedCall = adminFleet.data.activeCalls.find((c) => c.id === 'visit-amb-1007')!;
      expect(reassignedCall.staffId).toBe('staff-amb-1');
      expect(reassignedCall.patientDisplayName).toBe('Meera Deshmukh');
      expect(reassignedCall.areaLabel).toContain('142 8th Main');
    });
  });

  describe('14. Admin Portal Full APK Feature Management & RBAC Parity', () => {
    it('allows Verification Admin to update service pricing, complete video consults, manage sponsorships, and broadcast alerts while blocking non-admins', async () => {
      const patient = await otpLogin('+919876543210', 'patient');
      const admin = await otpLogin('+919900000001', 'staff');
      expect(admin.user.role).toBe('admin');

      // Non-admin cannot mutate service pricing or send platform broadcasts
      const forbiddenSvc = await apiJson('/api/admin/services/doctor-visit', {
        method: 'PATCH',
        token: patient.token,
        body: { standardPriceInr: 120 },
      });
      expect(forbiddenSvc.status).toBe(403);

      const forbiddenBroadcast = await apiJson('/api/admin/notifications/broadcast', {
        method: 'POST',
        token: patient.token,
        body: { title: 'Test', body: 'Blocked' },
      });
      expect(forbiddenBroadcast.status).toBe(403);

      // Admin updates Dental Health service pricing & duration and catalog reflects it
      const updateSvc = await apiJson<{
        service: Record<string, any>;
        overview: Record<string, any>;
      }>('/api/admin/services/dental-health', {
        method: 'PATCH',
        token: admin.token,
        body: { standardPriceInr: 525, memberPriceInr: 475, durationMinutes: 50 },
      });
      expect(updateSvc.status).toBe(200);
      expect(updateSvc.data.service.standardPriceInr).toBe(525);
      expect(updateSvc.data.service.memberPriceInr).toBe(475);
      expect(updateSvc.data.service.durationMinutes).toBe(50);
      expect(Array.isArray(updateSvc.data.overview.services)).toBe(true);
      expect(Array.isArray(updateSvc.data.overview.sponsorships)).toBe(true);

      // Admin can start & settle video consults or access user endpoints directly
      const startVc = await apiJson<{ session: { id: string } }>('/api/video-calls/start', {
        method: 'POST',
        token: patient.token,
        body: { staffId: 'staff-doc-1' },
      });
      expect(startVc.status).toBe(201);

      const closeVc = await apiJson<{ session: { status: string; durationMinutes: number } }>(
        `/api/admin/video-consults/${startVc.data.session.id}`,
        {
          method: 'PATCH',
          token: admin.token,
          body: { status: 'completed', durationMinutes: 3 },
        },
      );
      expect(closeVc.status).toBe(200);
      expect(closeVc.data.session.status).toBe('completed');
      expect(closeVc.data.session.durationMinutes).toBe(3);

      const walletAfterClose = await apiJson<{
        transactions: Array<{ category: string; amountInr: number; description: string }>;
      }>('/api/wallet', { token: admin.token });
      expect(walletAfterClose.status).toBe(200);
      expect(
        walletAfterClose.data.transactions.some(
          (tx) =>
            tx.category === 'service_debit_patient' &&
            tx.amountInr === 5 &&
            tx.description.includes(startVc.data.session.id),
        ),
      ).toBe(true);
      expect(
        walletAfterClose.data.transactions.some(
          (tx) =>
            tx.category === 'service_debit_staff' &&
            tx.amountInr === 5 &&
            tx.description.includes(startVc.data.session.id),
        ),
      ).toBe(true);

      // Admin can update Care From Afar sponsorship session progress
      const overviewRes = await apiJson<{ sponsorships: Array<{ id: string }> }>('/api/admin/overview', {
        token: admin.token,
      });
      const firstSponsorId = overviewRes.data.sponsorships[0]?.id;
      expect(firstSponsorId).toBeTruthy();

      const patchSponsor = await apiJson<{ sponsorship: { sessionsCompleted: number } }>(
        `/api/admin/sponsorships/${firstSponsorId}`,
        {
          method: 'PATCH',
          token: admin.token,
          body: { sessionsCompleted: 2 },
        },
      );
      expect(patchSponsor.status).toBe(200);
      expect(patchSponsor.data.sponsorship.sessionsCompleted).toBe(2);

      // Admin broadcasts alert to all patients and patient inbox receives it
      const broadcastRes = await apiJson<{ sentCount: number; targetRole: string }>(
        '/api/admin/notifications/broadcast',
        {
          method: 'POST',
          token: admin.token,
          body: {
            title: 'Weekend Dental & Wellness Checkup Drive',
            body: 'Priority home-visit slots open this Sunday across Bengaluru.',
            targetRole: 'patient',
            category: 'reminder',
          },
        },
      );
      expect(broadcastRes.status).toBe(201);
      expect(broadcastRes.data.sentCount).toBeGreaterThan(0);

      const patientNotifs = await apiJson<{ notifications: Array<{ title: string }> }>(
        '/api/notifications',
        { token: patient.token },
      );
      expect(
        patientNotifs.data.notifications.some((n) =>
          n.title.includes('Weekend Dental & Wellness Checkup Drive'),
        ),
      ).toBe(true);
    });
  });

  describe('15. Optional 30-Second Pre-Visit Vitals & Old Prescription Intake', () => {
    it('lets booking patient attach temperature, BP, SpO2, symptoms, and prescription photo while enforcing RBAC & validation', async () => {
      const patient = await otpLogin('+919876543210', 'patient');
      const outsider = await otpLogin('+919988776655', 'patient', 'Outsider Patient');
      const doctor = await otpLogin('+919820111223', 'staff');

      // 1. Create a doctor visit booking
      const orderRes = await apiJson<Record<string, any>>('/api/payments/create-order', {
        method: 'POST',
        token: patient.token,
        body: { kind: 'visit', serviceId: 'doctor-visit' },
      });
      expect(orderRes.status).toBe(200);

      const verifyRes = await apiJson<{ paymentId: string }>('/api/payments/verify', {
        method: 'POST',
        token: patient.token,
        body: {
          orderId: orderRes.data.orderId,
          signature: orderRes.data.signature,
          paymentMethod: 'upi',
        },
      });
      expect(verifyRes.status).toBe(200);

      const visitRes = await apiJson<{ visit: { id: string } }>('/api/visits', {
        method: 'POST',
        token: patient.token,
        body: {
          serviceId: 'doctor-visit',
          staffId: 'staff-doc-1',
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          address: '42 Indiranagar 100ft Rd, Bengaluru',
          symptomsNote: 'High fever since last night',
          orderId: orderRes.data.orderId,
          paymentId: verifyRes.data.paymentId,
          paymentMethod: 'upi',
        },
      });
      expect(visitRes.status).toBe(201);
      const visitId = visitRes.data.visit.id;

      // 2. Outsider patient cannot attach pre-visit vitals
      const outsiderAttempt = await apiJson(`/api/visits/${encodeURIComponent(visitId)}/pre-visit-vitals`, {
        method: 'PUT',
        token: outsider.token,
        body: { temperatureF: '101.2' },
      });
      expect(outsiderAttempt.status).toBe(403);

      // 3. Reject out-of-range SpO2, unsafe image payload, or blank check-in
      const badSpo2 = await apiJson(`/api/visits/${encodeURIComponent(visitId)}/pre-visit-vitals`, {
        method: 'PUT',
        token: patient.token,
        body: { spo2Pct: 120 },
      });
      expect(badSpo2.status).toBe(400);

      const badPhoto = await apiJson(`/api/visits/${encodeURIComponent(visitId)}/pre-visit-vitals`, {
        method: 'PUT',
        token: patient.token,
        body: { prescriptionPhotoDataUrl: 'javascript:alert(1)' },
      });
      expect(badPhoto.status).toBe(400);

      const emptyBody = await apiJson(`/api/visits/${encodeURIComponent(visitId)}/pre-visit-vitals`, {
        method: 'PUT',
        token: patient.token,
        body: {},
      });
      expect(emptyBody.status).toBe(400);

      // 4. Valid submission with vitals + old prescription photo saves cleanly & alerts arriving clinician
      const samplePngDataUrl =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

      const submitRes = await apiJson<{
        visit: {
          id: string;
          preVisitVitals?: {
            temperatureF?: string;
            bloodPressure?: string;
            spo2Pct?: number;
            heartRateBpm?: number;
            symptomTags?: string[];
            notes?: string;
            prescriptionPhotoDataUrl?: string;
            prescriptionPhotoName?: string;
            submittedAt?: string;
          };
        };
      }>(`/api/visits/${encodeURIComponent(visitId)}/pre-visit-vitals`, {
        method: 'PUT',
        token: patient.token,
        body: {
          temperatureF: '101.8',
          bloodPressure: '138/88',
          spo2Pct: 92,
          heartRateBpm: 96,
          symptomTags: ['Fever / Chills', 'Breathlessness'],
          notes: 'Took paracetamol 650mg at 6 AM',
          prescriptionPhotoDataUrl: samplePngDataUrl,
          prescriptionPhotoName: 'old-rx-jan.png',
        },
      });
      expect(submitRes.status).toBe(200);
      expect(submitRes.data.visit.preVisitVitals?.temperatureF).toBe('101.8');
      expect(submitRes.data.visit.preVisitVitals?.bloodPressure).toBe('138/88');
      expect(submitRes.data.visit.preVisitVitals?.spo2Pct).toBe(92);
      expect(submitRes.data.visit.preVisitVitals?.heartRateBpm).toBe(96);
      expect(submitRes.data.visit.preVisitVitals?.symptomTags).toEqual([
        'Fever / Chills',
        'Breathlessness',
      ]);
      expect(submitRes.data.visit.preVisitVitals?.prescriptionPhotoDataUrl).toBe(samplePngDataUrl);
      expect(submitRes.data.visit.preVisitVitals?.prescriptionPhotoName).toBe('old-rx-jan.png');

      // Clinician receives alert notification and sees preVisitVitals on /api/visits
      const docNotifs = await apiJson<{ notifications: Array<{ title: string; body: string }> }>(
        '/api/notifications',
        { token: doctor.token },
      );
      expect(
        docNotifs.data.notifications.some(
          (n) => n.title.includes('Pre-Visit Vitals Ready') && n.body.includes('SpO2 92%'),
        ),
      ).toBe(true);

      const docVisits = await apiJson<{ visits: Array<{ id: string; preVisitVitals?: Record<string, any> }> }>(
        '/api/visits',
        { token: doctor.token },
      );
      const matchedVisit = docVisits.data.visits.find((v) => v.id === visitId);
      expect(matchedVisit?.preVisitVitals?.temperatureF).toBe('101.8');
      expect(matchedVisit?.preVisitVitals?.spo2Pct).toBe(92);
    });
  });

  describe('15. Video Hosting, Chunked CDN Upload & HTTP 206 Byte-Range Streaming', () => {
    it('supports chunked binary upload, rejects invalid magic bytes, streams HTTP 206 ranges, enforces ownership, and cleans up on reel delete', async () => {
      const cdnRes = await apiJson<{
        provider: string;
        maxUploadMb: number;
        supportsByteRangeStreaming: boolean;
      }>('/api/media/cdn-status');
      expect(cdnRes.status).toBe(200);
      expect(cdnRes.data.maxUploadMb).toBe(100);
      expect(cdnRes.data.supportsByteRangeStreaming).toBe(true);

      // Unauthenticated upload session rejected
      const unauthInit = await apiJson('/api/media/videos/upload-session', {
        method: 'POST',
        body: { fileName: 'demo.mp4', mimeType: 'video/mp4', sizeBytes: 1024 },
      });
      expect(unauthInit.status).toBe(401);

      const doctor = await otpLogin('+919820111223', 'staff');
      const outsider = await otpLogin('+919876543210', 'patient');

      // Oversized file exceeding 100 MB rejected
      const tooBig = await apiJson('/api/media/videos/upload-session', {
        method: 'POST',
        token: doctor.token,
        body: { fileName: 'huge.mp4', mimeType: 'video/mp4', sizeBytes: 150 * 1024 * 1024 },
      });
      expect(tooBig.status).toBe(400);

      // Fake executable/HTML masquerading as video/mp4 rejected during finalize magic-byte check
      const fakeInit = await apiJson<{ sessionId: string; uploadUrl: string }>(
        '/api/media/videos/upload-session',
        {
          method: 'POST',
          token: doctor.token,
          body: { fileName: 'payload.mp4', mimeType: 'video/mp4', sizeBytes: 64 },
        },
      );
      expect(fakeInit.status).toBe(201);
      const fakeChunkRes = await fetch(`${baseUrl}${fakeInit.data.uploadUrl}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${doctor.token}`,
          'Content-Type': 'application/octet-stream',
          'X-Video-Offset': '0',
        },
        body: Buffer.from('<script>alert(1)</script>not-a-valid-mp4-container'),
      });
      expect(fakeChunkRes.status).toBe(200);
      const fakeComplete = await apiJson(
        `/api/media/videos/sessions/${encodeURIComponent(fakeInit.data.sessionId)}/complete`,
        { method: 'POST', token: doctor.token },
      );
      expect(fakeComplete.status).toBe(400);

      // Build valid ISO BMFF MP4 container bytes across 2 sequential binary chunks
      const headerChunk = Buffer.concat([
        Buffer.from([0x00, 0x00, 0x00, 0x18]),
        Buffer.from('ftypisom', 'ascii'),
        Buffer.from([0x00, 0x00, 0x02, 0x00]),
        Buffer.from('isommp41', 'ascii'),
      ]); // 24 bytes
      const bodyChunk = Buffer.alloc(1024, 0xab);
      const totalSize = headerChunk.length + bodyChunk.length;

      const initRes = await apiJson<{
        sessionId: string;
        assetId: string;
        uploadMode: string;
        uploadUrl: string;
        streamUrl: string;
      }>('/api/media/videos/upload-session', {
        method: 'POST',
        token: doctor.token,
        body: {
          fileName: 'knee-mobility-clinic.mp4',
          mimeType: 'video/mp4',
          sizeBytes: totalSize,
          durationSec: 42,
        },
      });
      expect(initRes.status).toBe(201);
      expect(initRes.data.uploadMode).toBe('origin_chunked');

      // Offset mismatch rejected cleanly
      const badOffsetRes = await fetch(`${baseUrl}${initRes.data.uploadUrl}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${doctor.token}`,
          'Content-Type': 'application/octet-stream',
          'X-Video-Offset': '10',
        },
        body: headerChunk,
      });
      expect(badOffsetRes.status).toBe(400);

      const c1Res = await fetch(`${baseUrl}${initRes.data.uploadUrl}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${doctor.token}`,
          'Content-Type': 'application/octet-stream',
          'X-Video-Offset': '0',
        },
        body: headerChunk,
      });
      expect(c1Res.status).toBe(200);

      const c2Res = await fetch(`${baseUrl}${initRes.data.uploadUrl}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${doctor.token}`,
          'Content-Type': 'application/octet-stream',
          'X-Video-Offset': String(headerChunk.length),
        },
        body: bodyChunk,
      });
      expect(c2Res.status).toBe(200);

      const completeRes = await apiJson<{
        asset: { id: string; streamUrl: string; provider: string; sizeBytes: number; durationSec?: number };
      }>(`/api/media/videos/sessions/${encodeURIComponent(initRes.data.sessionId)}/complete`, {
        method: 'POST',
        token: doctor.token,
      });
      expect(completeRes.status).toBe(201);
      expect(completeRes.data.asset.id).toBe(initRes.data.assetId);
      expect(completeRes.data.asset.sizeBytes).toBe(totalSize);
      expect(completeRes.data.asset.durationSec).toBe(42);

      // Stream HTTP 206 Partial Content byte range
      const rangeRes = await fetch(`${baseUrl}${completeRes.data.asset.streamUrl}`, {
        headers: { Range: 'bytes=0-15' },
      });
      expect(rangeRes.status).toBe(206);
      expect(rangeRes.headers.get('accept-ranges')).toBe('bytes');
      expect(rangeRes.headers.get('content-range')).toBe(`bytes 0-15/${totalSize}`);
      expect(rangeRes.headers.get('cache-control')).toContain('immutable');
      const sliceBuf = Buffer.from(await rangeRes.arrayBuffer());
      expect(sliceBuf.length).toBe(16);
      expect(sliceBuf.subarray(4, 8).toString('ascii')).toBe('ftyp');

      // Out-of-bounds range returns 416 Range Not Satisfiable
      const invalidRangeRes = await fetch(`${baseUrl}${completeRes.data.asset.streamUrl}`, {
        headers: { Range: `bytes=999999-1000010` },
      });
      expect(invalidRangeRes.status).toBe(416);

      // Arbitrary external untrusted videoUrl or other-user asset ownership rejected
      const untrustedUrlReel = await apiJson('/api/reels', {
        method: 'POST',
        token: doctor.token,
        body: {
          title: 'Untrusted CDN URL',
          caption: 'Morning shoulder mobility drills for frozen shoulder relief.',
          videoUrl: 'https://169.254.169.254/latest/meta-data/',
        },
      });
      expect(untrustedUrlReel.status).toBe(400);

      const hijackReel = await apiJson('/api/reels', {
        method: 'POST',
        token: outsider.token,
        body: {
          title: 'Hijacked Video Stream',
          caption: 'Recovering from ankle sprain with safe walking exercises.',
          videoAssetId: completeRes.data.asset.id,
        },
      });
      expect(hijackReel.status).toBe(403);

      // Doctor publishes Reel backed by the hosted byte-range stream
      const reelRes = await apiJson<{
        reel: {
          id: string;
          mediaType: string;
          videoUrl?: string;
          videoAssetId?: string;
          videoStorageProvider?: string;
          videoSizeBytes?: number;
          durationSec: number;
        };
      }>('/api/reels', {
        method: 'POST',
        token: doctor.token,
        body: {
          contentType: 'educational_video',
          topicTag: 'Fitness & Mobility',
          title: 'Post-Op Knee Mobility & Heel Slides Routine',
          caption: 'Perform slow controlled knee heel slides at home twice daily after doctor clearance.',
          videoAssetId: completeRes.data.asset.id,
          videoUrl: completeRes.data.asset.streamUrl,
          durationSec: 42,
        },
      });
      expect(reelRes.status).toBe(201);
      expect(reelRes.data.reel.mediaType).toBe('video');
      expect(reelRes.data.reel.videoAssetId).toBe(completeRes.data.asset.id);
      expect(reelRes.data.reel.videoStorageProvider).toBe('origin_range_stream');
      expect(reelRes.data.reel.videoSizeBytes).toBe(totalSize);
      expect(reelRes.data.reel.durationSec).toBe(42);

      // Deleting the Reel cleans up orphaned hosted video stream on disk
      const delReel = await apiJson(`/api/reels/${encodeURIComponent(reelRes.data.reel.id)}`, {
        method: 'DELETE',
        token: doctor.token,
      });
      expect(delReel.status).toBe(200);

      const deletedStreamRes = await fetch(`${baseUrl}${completeRes.data.asset.streamUrl}`);
      expect(deletedStreamRes.status).toBe(404);
    });
  });

  describe('16. WhatsApp Referral Rewards (₹100 + ₹100) & Ask-a-Doctor Public Q&A Board', () => {
    it('enforces non-PHI referral validation, blocks self/duplicate redemptions, credits both wallets ₹100, and enforces Q&A screening and clinician reply RBAC', async () => {
      const referrer = await otpLogin('+919876123456', 'patient', 'Priya Nair');
      const referee = await otpLogin('+919876654321', 'patient', 'Rohan Verma');
      const doctor = await otpLogin('+919820111223', 'staff');

      expect((await apiJson('/api/growth/referral')).status).toBe(401);
      expect(
        (
          await apiJson('/api/growth/referral/apply', {
            method: 'POST',
            body: { code: 'GL-TEST-1234' },
          })
        ).status,
      ).toBe(401);

      const refSummaryRes = await apiJson<{
        referralCode: string;
        shareUrl: string;
        rewardPerInviteInr: number;
        totalReferred: number;
        totalEarnedInr: number;
      }>('/api/growth/referral', { token: referrer.token });
      expect(refSummaryRes.status).toBe(200);
      expect(refSummaryRes.data.referralCode).toMatch(/^GL-/);
      expect(refSummaryRes.data.shareUrl).toContain('?ref=');
      expect(refSummaryRes.data.rewardPerInviteInr).toBe(100);
      const refCode = refSummaryRes.data.referralCode;

      const validateRes = await apiJson<{
        valid: boolean;
        referrerFirstName?: string;
        bonusInr: number;
        phone?: string;
        walletBalanceInr?: number;
      }>(`/api/growth/referral/validate/${encodeURIComponent(refCode)}`);
      expect(validateRes.status).toBe(200);
      expect(validateRes.data.valid).toBe(true);
      expect(validateRes.data.referrerFirstName).toBe('Priya');
      expect(validateRes.data.bonusInr).toBe(100);
      expect(validateRes.data.phone).toBeUndefined();
      expect(validateRes.data.walletBalanceInr).toBeUndefined();
      expect(JSON.stringify(validateRes.data)).not.toContain('9876123456');

      const selfRedeem = await apiJson('/api/growth/referral/apply', {
        method: 'POST',
        token: referrer.token,
        body: { code: refCode },
      });
      expect(selfRedeem.status).toBe(400);

      const referrerBefore = (
        await apiJson<{ walletBalanceInr: number }>('/api/wallet', { token: referrer.token })
      ).data.walletBalanceInr;
      const refereeBefore = (
        await apiJson<{ walletBalanceInr: number }>('/api/wallet', { token: referee.token })
      ).data.walletBalanceInr;

      const redeemRes = await apiJson<{
        message: string;
        walletBalanceInr: number;
        summary: { alreadyRedeemedCode: string | null };
      }>('/api/growth/referral/apply', {
        method: 'POST',
        token: referee.token,
        body: { code: refCode },
      });
      expect(redeemRes.status).toBe(201);
      expect(redeemRes.data.summary.alreadyRedeemedCode).toBe(refCode);
      expect(redeemRes.data.walletBalanceInr).toBe(Number((refereeBefore + 100).toFixed(2)));

      const referrerAfter = await apiJson<{ walletBalanceInr: number }>('/api/wallet', {
        token: referrer.token,
      });
      expect(referrerAfter.data.walletBalanceInr).toBe(Number((referrerBefore + 100).toFixed(2)));

      const updatedSummary = await apiJson<{
        totalReferred: number;
        totalEarnedInr: number;
      }>('/api/growth/referral', { token: referrer.token });
      expect(updatedSummary.data.totalReferred).toBe(1);
      expect(updatedSummary.data.totalEarnedInr).toBe(100);

      const dupRedeem = await apiJson('/api/growth/referral/apply', {
        method: 'POST',
        token: referee.token,
        body: { code: refCode },
      });
      expect(dupRedeem.status).toBe(409);

      const qnaListRes = await apiJson<{
        items: Array<{ id: string; category: string; title: string }>;
        totalAnswered: number;
      }>('/api/growth/qna');
      expect(qnaListRes.status).toBe(200);
      expect(qnaListRes.data.items.length).toBeGreaterThanOrEqual(5);
      expect(qnaListRes.data.totalAnswered).toBeGreaterThanOrEqual(5);

      const filteredQna = await apiJson<{
        items: Array<{ id: string; category: string; title: string }>;
      }>('/api/growth/qna?category=general_fever&q=dengue');
      expect(filteredQna.status).toBe(200);
      expect(filteredQna.data.items.some((i) => i.id === 'qna-101')).toBe(true);

      expect(
        (
          await apiJson('/api/growth/qna', {
            method: 'POST',
            body: {
              category: 'general_fever',
              title: 'Unauth fever check',
              question: 'Should I take paracetamol for mild fever tonight?',
            },
          })
        ).status,
      ).toBe(401);

      const contactBlocked = await apiJson('/api/growth/qna', {
        method: 'POST',
        token: referee.token,
        body: {
          category: 'general_fever',
          title: 'Call me regarding fever advice',
          question: 'Please call me on 9876543210 or email test@example.com for advice.',
        },
      });
      expect(contactBlocked.status).toBe(400);

      const entertainmentBlocked = await apiJson('/api/growth/qna', {
        method: 'POST',
        token: referee.token,
        body: {
          category: 'mental_wellness',
          title: 'Latest Bollywood movie review?',
          question: 'Can doctors recommend a fun Netflix web series or comedy prank?',
        },
      });
      expect(entertainmentBlocked.status).toBe(400);

      const createQna = await apiJson<{ item: { id: string; answers: unknown[] } }>(
        '/api/growth/qna',
        {
          method: 'POST',
          token: referee.token,
          body: {
            category: 'senior_care',
            cityTag: 'Gurgaon Sector 49',
            title: 'Home HbA1c test frequency for senior parent?',
            question: 'My father is 68 and managing type 2 diabetes at home. Should we book HbA1c every 3 months?',
          },
        },
      );
      expect(createQna.status).toBe(201);
      const qnaId = createQna.data.item.id;

      const patientAnswer = await apiJson(`/api/growth/qna/${encodeURIComponent(qnaId)}/answer`, {
        method: 'POST',
        token: referrer.token,
        body: {
          body: 'I am not a doctor, just sharing my personal opinion on HbA1c tests.',
        },
      });
      expect(patientAnswer.status).toBe(403);

      const doctorAnswer = await apiJson<{
        answer: { isVerifiedClinician: boolean; recommendedServiceId?: string };
      }>(`/api/growth/qna/${encodeURIComponent(qnaId)}/answer`, {
        method: 'POST',
        token: doctor.token,
        body: {
          body: 'Checking HbA1c every 3 months helps track steady sugar control. A home phlebotomist can collect the sample gently in the morning.',
          recommendedServiceId: 'lab-test',
        },
      });
      expect(doctorAnswer.status).toBe(201);
      expect(doctorAnswer.data.answer.isVerifiedClinician).toBe(true);
      expect(doctorAnswer.data.answer.recommendedServiceId).toBe('lab-test');

      const voteOn = await apiJson<{ voted: boolean; helpfulCount: number }>(
        `/api/growth/qna/${encodeURIComponent(qnaId)}/helpful`,
        { method: 'POST', token: referrer.token },
      );
      expect(voteOn.status).toBe(200);
      expect(voteOn.data.voted).toBe(true);
      expect(voteOn.data.helpfulCount).toBe(1);

      const voteOff = await apiJson<{ voted: boolean; helpfulCount: number }>(
        `/api/growth/qna/${encodeURIComponent(qnaId)}/helpful`,
        { method: 'POST', token: referrer.token },
      );
      expect(voteOff.data.voted).toBe(false);
      expect(voteOff.data.helpfulCount).toBe(0);

      const outsiderDel = await apiJson(`/api/growth/qna/${encodeURIComponent(qnaId)}`, {
        method: 'DELETE',
        token: referrer.token,
      });
      expect(outsiderDel.status).toBe(403);

      const ownerDel = await apiJson(`/api/growth/qna/${encodeURIComponent(qnaId)}`, {
        method: 'DELETE',
        token: referee.token,
      });
      expect(ownerDel.status).toBe(200);
    });
  });

  describe('17. Admin Console Referrals & Ask-a-Doctor Moderation', () => {
    it('enforces admin RBAC, detects same-device invite bursts, reverses payouts safely, pins Q&A answers, assigns doctors, and removes spam', async () => {
      const admin = await otpLogin('+919900000001', 'staff');
      const doctor = await otpLogin('+919820111223', 'staff');
      const referrer = await otpLogin('+919877001100', 'patient', 'Kavita Sharma');
      const r1 = await otpLogin('+919877001101', 'patient', 'Amit One');
      const r2 = await otpLogin('+919877001102', 'patient', 'Amit Two');
      const r3 = await otpLogin('+919877001103', 'patient', 'Amit Three');

      // RBAC: patient and doctor blocked
      expect((await apiJson('/api/admin/growth', { token: r1.token })).status).toBe(403);
      expect((await apiJson('/api/admin/growth', { token: doctor.token })).status).toBe(403);
      expect(
        (
          await apiJson('/api/admin/growth/referrals/nonexistent', {
            method: 'PATCH',
            token: r1.token,
            body: { action: 'reverse' },
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await apiJson('/api/admin/growth/qna/qna-101', {
            method: 'PATCH',
            token: doctor.token,
            body: { pinned: true },
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await apiJson('/api/admin/growth/qna/qna-101', {
            method: 'DELETE',
            token: r1.token,
          })
        ).status,
      ).toBe(403);

      // Get referrer code
      const refSummary = await apiJson<{ referralCode: string }>('/api/growth/referral', {
        token: referrer.token,
      });
      const code = refSummary.data.referralCode;

      // Redeem 3 invites from the exact same device + IP signal
      const sharedHeaders = (tok: string) => ({
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tok}`,
        'X-Device-Id': 'dev-burst-test-99',
        'X-Forwarded-For': '203.0.113.42',
      });
      for (const tok of [r1.token, r2.token, r3.token]) {
        const res = await fetch(`${baseUrl}/api/growth/referral/apply`, {
          method: 'POST',
          headers: sharedHeaders(tok),
          body: JSON.stringify({ code }),
        });
        expect(res.status).toBe(201);
      }

      // Admin overview sees the burst alert & auto-flagged 3rd referral
      const adminOverview = await apiJson<{
        summary: {
          totalReferrals: number;
          totalPayoutInr: number;
          flaggedCount: number;
          burstAlertsCount: number;
        };
        referrals: Array<{ id: string; referralCode: string; status: string; refereeUserId: string }>;
        burstAlerts: Array<{ signalType: string; count: number; referralCodes: string[] }>;
        onDutyDoctors: Array<{ id: string; name: string }>;
      }>('/api/admin/growth', { token: admin.token });
      expect(adminOverview.status).toBe(200);
      expect(adminOverview.data.summary.totalReferrals).toBeGreaterThanOrEqual(3);
      expect(adminOverview.data.summary.flaggedCount).toBeGreaterThanOrEqual(1);
      expect(adminOverview.data.burstAlerts.some((b) => b.count >= 3 && b.referralCodes.includes(code))).toBe(true);
      expect(adminOverview.data.onDutyDoctors.length).toBeGreaterThanOrEqual(1);

      const flaggedRecord = adminOverview.data.referrals.find(
        (r) => r.referralCode === code && r.status === 'flagged',
      );
      expect(flaggedRecord).toBeDefined();

      // Wallet snapshots before reversal
      const referrerBefore = (
        await apiJson<{ walletBalanceInr: number }>('/api/wallet', { token: referrer.token })
      ).data.walletBalanceInr;
      const r3Before = (
        await apiJson<{ walletBalanceInr: number }>('/api/wallet', { token: r3.token })
      ).data.walletBalanceInr;

      // Reverse flagged referral payout
      const revRes = await apiJson<{
        referral: { status: string; reversedAt?: string };
        growth: { summary: { reversedCount: number } };
      }>(`/api/admin/growth/referrals/${encodeURIComponent(flaggedRecord!.id)}`, {
        method: 'PATCH',
        token: admin.token,
        body: { action: 'reverse', reason: 'Same-device burst confirmed' },
      });
      expect(revRes.status).toBe(200);
      expect(revRes.data.referral.status).toBe('reversed');
      expect(revRes.data.referral.reversedAt).toBeTruthy();
      expect(revRes.data.growth.summary.reversedCount).toBeGreaterThanOrEqual(1);

      const referrerAfter = (
        await apiJson<{ walletBalanceInr: number }>('/api/wallet', { token: referrer.token })
      ).data.walletBalanceInr;
      const r3After = (
        await apiJson<{ walletBalanceInr: number }>('/api/wallet', { token: r3.token })
      ).data.walletBalanceInr;
      expect(referrerAfter).toBe(Math.max(0, Number((referrerBefore - 100).toFixed(2))));
      expect(r3After).toBe(Math.max(0, Number((r3Before - 100).toFixed(2))));

      // Double reversal rejected
      expect(
        (
          await apiJson(`/api/admin/growth/referrals/${encodeURIComponent(flaggedRecord!.id)}`, {
            method: 'PATCH',
            token: admin.token,
            body: { action: 'reverse' },
          })
        ).status,
      ).toBe(409);

      // Pin an existing Q&A answer -> verify it moves to the top of public GET /api/growth/qna
      const pinRes = await apiJson<{ item: { id: string; pinned?: boolean } }>(
        '/api/admin/growth/qna/qna-103',
        {
          method: 'PATCH',
          token: admin.token,
          body: { pinned: true },
        },
      );
      expect(pinRes.status).toBe(200);
      expect(pinRes.data.item.pinned).toBe(true);

      const publicQna = await apiJson<{ items: Array<{ id: string; pinned?: boolean }> }>('/api/growth/qna');
      expect(publicQna.status).toBe(200);
      expect(publicQna.data.items[0]?.id).toBe('qna-103');
      expect(publicQna.data.items[0]?.pinned).toBe(true);

      // Create an unanswered question, assign to on-duty doctor, verify doctor notified, then remove as spam
      const spamPost = await apiJson<{ item: { id: string } }>('/api/growth/qna', {
        method: 'POST',
        token: r1.token,
        body: {
          category: 'general_fever',
          title: 'Mild sore throat home care question?',
          question: 'I have had a mild sore throat since morning without fever. Should I book a consult?',
        },
      });
      expect(spamPost.status).toBe(201);
      const createdId = spamPost.data.item.id;
      const targetDocId = adminOverview.data.onDutyDoctors[0].id;

      const assignRes = await apiJson<{
        item: { assignedStaffId?: string; assignedStaffName?: string };
      }>(`/api/admin/growth/qna/${encodeURIComponent(createdId)}`, {
        method: 'PATCH',
        token: admin.token,
        body: { assignStaffId: targetDocId },
      });
      expect(assignRes.status).toBe(200);
      expect(assignRes.data.item.assignedStaffId).toBe(targetDocId);

      // Verify assigned doctor received notification if linked
      const docNotifs = await apiJson<{ notifications: Array<{ title: string }> }>(
        '/api/notifications',
        { token: doctor.token },
      );
      if (targetDocId === doctor.user.staffId) {
        expect(
          docNotifs.data.notifications.some((n) => n.title.includes('Ask-a-Doctor question assigned')),
        ).toBe(true);
      }

      // Remove spam question
      const delRes = await apiJson<{ deleted: boolean }>(
        `/api/admin/growth/qna/${encodeURIComponent(createdId)}`,
        {
          method: 'DELETE',
          token: admin.token,
        },
      );
      expect(delRes.status).toBe(200);
      expect(delRes.data.deleted).toBe(true);

      // Confirm removed from public list
      const afterDelList = await apiJson<{ items: Array<{ id: string }> }>('/api/growth/qna');
      expect(afterDelList.data.items.some((i) => i.id === createdId)).toBe(false);
    });
  });

  describe('18. Admin Console Delegated Limited Staff Access', () => {
    it('lets Master Admin grant, scope, audit, and revoke limited Admin Console access for working staff', async () => {
      const admin = await otpLogin('+919900000001', 'staff');
      const doctor = await otpLogin('+919820111223', 'staff');
      const patient = await otpLogin('+919877002200', 'patient', 'Priya Nair');

      // Initially working staff cannot open admin console overview
      expect((await apiJson('/api/admin/overview', { token: doctor.token })).status).toBe(403);

      // Patient and staff cannot delegate access
      expect(
        (
          await apiJson(`/api/admin/staff-access/${doctor.user.id}`, {
            method: 'PATCH',
            token: patient.token,
            body: { presetId: 'support_agent' },
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await apiJson(`/api/admin/staff-access/${doctor.user.id}`, {
            method: 'PATCH',
            token: doctor.token,
            body: { presetId: 'growth_moderator' },
          })
        ).status,
      ).toBe(403);

      // Master Admin cannot assign delegated access to a patient or full admin account
      expect(
        (
          await apiJson(`/api/admin/staff-access/${patient.user.id}`, {
            method: 'PATCH',
            token: admin.token,
            body: { presetId: 'support_agent' },
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await apiJson(`/api/admin/staff-access/${admin.user.id}`, {
            method: 'PATCH',
            token: admin.token,
            body: { presetId: 'support_agent' },
          })
        ).status,
      ).toBe(400);

      // Master Admin grants Growth & Q&A Moderator preset to working staff
      const grantRes = await apiJson<{
        user: { id: string; adminPermissions?: string[]; adminAccessPreset?: string };
        overview: { auditLogs: Array<{ action: string; targetId?: string }> };
      }>(`/api/admin/staff-access/${doctor.user.id}`, {
        method: 'PATCH',
        token: admin.token,
        body: { presetId: 'growth_moderator' },
      });
      expect(grantRes.status).toBe(200);
      expect(grantRes.data.user.adminAccessPreset).toBe('growth_moderator');
      expect(grantRes.data.user.adminPermissions).toContain('growth');
      expect(grantRes.data.user.adminPermissions).toContain('moderation');
      expect(
        grantRes.data.overview.auditLogs.some(
          (l) => l.action === 'ADMIN_STAFF_ACCESS_UPDATED' && l.targetId === doctor.user.id,
        ),
      ).toBe(true);

      // Delegated staff gets scoped overview (restricted slices redacted)
      const scopedOverview = await apiJson<{
        viewerIsFullAdmin: boolean;
        viewerPreset: string;
        viewerPermissions: string[];
        users: unknown[];
        walletTransactions: unknown[];
        auditLogs: unknown[];
        launchReadiness: { checks: unknown[] };
      }>('/api/admin/overview', { token: doctor.token });
      expect(scopedOverview.status).toBe(200);
      expect(scopedOverview.data.viewerIsFullAdmin).toBe(false);
      expect(scopedOverview.data.viewerPreset).toBe('growth_moderator');
      expect(scopedOverview.data.viewerPermissions).toContain('growth');
      expect(scopedOverview.data.users).toEqual([]);
      expect(scopedOverview.data.walletTransactions).toEqual([]);
      expect(scopedOverview.data.auditLogs).toEqual([]);
      expect(scopedOverview.data.launchReadiness.checks).toEqual([]);

      // Delegated staff CAN access allowed growth route
      expect((await apiJson('/api/admin/growth', { token: doctor.token })).status).toBe(200);

      // Delegated staff CANNOT access disallowed admin routes or self-escalate
      expect(
        (
          await apiJson(`/api/admin/users/${patient.user.id}`, {
            method: 'PATCH',
            token: doctor.token,
            body: { conductStrikes: 1 },
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await apiJson('/api/admin/notifications/broadcast', {
            method: 'POST',
            token: doctor.token,
            body: { targetRole: 'all', title: 'Test', body: 'Blocked' },
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await apiJson(`/api/admin/staff-access/${doctor.user.id}`, {
            method: 'DELETE',
            token: doctor.token,
          })
        ).status,
      ).toBe(403);

      // Even if granted 'users', delegated staff cannot promote roles to admin
      const customGrant = await apiJson<{
        user: { adminPermissions?: string[]; adminAccessPreset?: string };
      }>(`/api/admin/staff-access/${doctor.user.id}`, {
        method: 'PATCH',
        token: admin.token,
        body: { permissions: ['overview', 'users', 'staff_access_fake'] },
      });
      expect(customGrant.status).toBe(200);
      expect(customGrant.data.user.adminPermissions).toEqual(['overview', 'users']);
      expect(customGrant.data.user.adminAccessPreset).toBe('custom');
      expect(
        (
          await apiJson(`/api/admin/users/${doctor.user.id}`, {
            method: 'PATCH',
            token: doctor.token,
            body: { role: 'admin' },
          })
        ).status,
      ).toBe(403);

      // Master Admin revokes access -> immediately blocked again and audit logged
      const revokeRes = await apiJson<{
        user: { adminPermissions?: string[]; adminAccessPreset?: string };
        overview: { auditLogs: Array<{ action: string; targetId?: string }> };
      }>(`/api/admin/staff-access/${doctor.user.id}`, {
        method: 'DELETE',
        token: admin.token,
      });
      expect(revokeRes.status).toBe(200);
      expect(revokeRes.data.user.adminPermissions).toBeUndefined();
      expect(revokeRes.data.user.adminAccessPreset).toBeUndefined();
      expect(
        revokeRes.data.overview.auditLogs.some(
          (l) => l.action === 'ADMIN_STAFF_ACCESS_REVOKED' && l.targetId === doctor.user.id,
        ),
      ).toBe(true);

      expect((await apiJson('/api/admin/overview', { token: doctor.token })).status).toBe(403);
      expect((await apiJson('/api/admin/growth', { token: doctor.token })).status).toBe(403);
    });
  });

  describe('19. Master Admin All-Portals Live Editor', () => {
    it('lets Master Admin edit announcements, feature switches, service details, and facility add-ons live across /api/catalog', async () => {
      const admin = await otpLogin('+919900000001', 'staff');
      const doctor = await otpLogin('+919820111223', 'staff');
      const patient = await otpLogin('+919877003300', 'patient', 'Neha Verma');

      // Non-admins blocked from Master-Admin-only portal config and facility editing
      expect(
        (
          await apiJson('/api/admin/portal-config', {
            method: 'PATCH',
            token: patient.token,
            body: { referralBonusInr: 500 },
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await apiJson('/api/admin/portal-config', {
            method: 'PATCH',
            token: doctor.token,
            body: { referralBonusInr: 500 },
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await apiJson('/api/admin/facilities/express-dispatch', {
            method: 'PATCH',
            token: doctor.token,
            body: { priceInr: 199 },
          })
        ).status,
      ).toBe(403);

      // Master Admin updates announcement banner, feature switches & global settings
      const cfgRes = await apiJson<{
        portalConfig: {
          announcement: { enabled: boolean; title: string; targetPortals: string };
          features: { askDoctorQna: boolean };
          referralBonusInr: number;
          ambulanceEtaLabel: string;
        };
      }>('/api/admin/portal-config', {
        method: 'PATCH',
        token: admin.token,
        body: {
          announcement: {
            enabled: true,
            targetPortals: 'all',
            tone: 'sky',
            badge: 'Monsoon Care',
            title: '24x7 Fever Doctors On Standby',
            message: 'Same-hour doorstep doctor and lab collection available citywide.',
            ctaLabel: 'Book Doctor',
            ctaTab: 'overview',
          },
          features: { askDoctorQna: false },
          referralBonusInr: 150,
          ambulanceEtaLabel: '10–14 min',
        },
      });
      expect(cfgRes.status).toBe(200);
      expect(cfgRes.data.portalConfig.announcement.enabled).toBe(true);
      expect(cfgRes.data.portalConfig.announcement.title).toBe('24x7 Fever Doctors On Standby');
      expect(cfgRes.data.portalConfig.features.askDoctorQna).toBe(false);
      expect(cfgRes.data.portalConfig.referralBonusInr).toBe(150);

      // Master Admin edits full service details (including highlights and availability)
      const svcRes = await apiJson<{
        service: { id: string; tagline: string; includes: string[]; available?: boolean };
      }>('/api/admin/services/doctor-visit', {
        method: 'PATCH',
        token: admin.token,
        body: {
          tagline: 'Fast MBBS home checkup within 30 minutes',
          standardPriceInr: 549,
          memberPriceInr: 399,
          durationMinutes: 40,
          includes: ['Complete vitals & chest check', 'Digital Rx in Health Vault'],
          available: true,
        },
      });
      expect(svcRes.status).toBe(200);
      expect(svcRes.data.service.tagline).toBe('Fast MBBS home checkup within 30 minutes');
      expect(svcRes.data.service.includes).toEqual([
        'Complete vitals & chest check',
        'Digital Rx in Health Vault',
      ]);

      // Master Admin edits care facility add-on
      const facRes = await apiJson<{
        facility: { id: string; priceInr: number; available?: boolean };
      }>('/api/admin/facilities/express-dispatch', {
        method: 'PATCH',
        token: admin.token,
        body: {
          priceInr: 89,
          label: 'Express Priority Dispatch (<15 min)',
          available: true,
        },
      });
      expect(facRes.status).toBe(200);
      expect(facRes.data.facility.priceInr).toBe(89);

      // Public /api/catalog immediately reflects all live edits across every portal
      const cat = await apiJson<{
        services: Array<{ id: string; standardPriceInr: number; tagline: string }>;
        facilitiesCatalog: Array<{ id: string; priceInr: number; label: string }>;
        portalConfig: {
          announcement: { enabled: boolean; title: string };
          features: { askDoctorQna: boolean };
          referralBonusInr: number;
          ambulanceEtaLabel: string;
        };
      }>('/api/catalog');
      expect(cat.status).toBe(200);
      expect(cat.data.portalConfig.announcement.enabled).toBe(true);
      expect(cat.data.portalConfig.announcement.title).toBe('24x7 Fever Doctors On Standby');
      expect(cat.data.portalConfig.features.askDoctorQna).toBe(false);
      expect(cat.data.portalConfig.referralBonusInr).toBe(150);
      expect(cat.data.portalConfig.ambulanceEtaLabel).toBe('10–14 min');
      expect(cat.data.services.find((s) => s.id === 'doctor-visit')?.standardPriceInr).toBe(549);
      expect(cat.data.facilitiesCatalog.find((f) => f.id === 'express-dispatch')?.priceInr).toBe(89);

      // Audit logs captured portal config and facility updates
      const ov = await apiJson<{ auditLogs: Array<{ action: string }> }>('/api/admin/overview', {
        token: admin.token,
      });
      expect(ov.data.auditLogs.some((l) => l.action === 'ADMIN_PORTAL_CONFIG_UPDATED')).toBe(true);
      expect(ov.data.auditLogs.some((l) => l.action === 'ADMIN_FACILITY_UPDATED')).toBe(true);
    });
  });

  describe('20. Granular Staff Restrictions Matrix Enforcement', () => {
    it('restricts individual staff from viewing billing, modifying visit schedules, or accessing patient medical vaults', async () => {
      const admin = await otpLogin('+919900000001', 'staff');
      const doctor = await otpLogin('+919820111223', 'staff');
      const patient = await otpLogin('+919877004400', 'patient', 'Rohan Mehta');

      // Initially unrestricted staff can read wallet, records, and update duty schedule
      expect((await apiJson('/api/wallet', { token: doctor.token })).status).toBe(200);
      expect((await apiJson('/api/records', { token: doctor.token })).status).toBe(200);
      const staffId = doctor.user.staffId!;
      expect(
        (
          await apiJson(`/api/staff/${encodeURIComponent(staffId)}/duty`, {
            method: 'PATCH',
            token: doctor.token,
            body: { dutyStatus: 'on_duty' },
          })
        ).status,
      ).toBe(200);

      // Give doctor treasury + visits + overview first, then apply all 3 restrictions
      const seedAccess = await apiJson(`/api/admin/staff-access/${doctor.user.id}`, {
        method: 'PATCH',
        token: admin.token,
        body: { permissions: ['overview', 'treasury', 'visits'] },
      });
      expect(seedAccess.status).toBe(200);

      // Apply all 3 restrictions -> automatically strips treasury console permission
      const restrictRes = await apiJson<{
        user: { staffRestrictions?: string[]; adminPermissions?: string[] };
      }>(`/api/admin/staff-access/${doctor.user.id}`, {
        method: 'PATCH',
        token: admin.token,
        body: {
          restrictions: ['view_billing', 'modify_visit_schedules', 'access_medical_vaults'],
        },
      });
      expect(restrictRes.status).toBe(200);
      expect(restrictRes.data.user.staffRestrictions).toEqual(
        expect.arrayContaining(['view_billing', 'modify_visit_schedules', 'access_medical_vaults']),
      );
      expect(restrictRes.data.user.adminPermissions).not.toContain('treasury');

      // 1. Billing restricted
      const walletBlocked = await apiJson<{ code?: string }>('/api/wallet', {
        token: doctor.token,
      });
      expect(walletBlocked.status).toBe(403);
      expect(walletBlocked.data.code).toBe('STAFF_RESTRICTION_DENIED');

      // Scoped overview redacts billing metrics & wallet transactions
      const ov = await apiJson<{
        stats: { totalWalletFloatInr: number; grossVisitVolumeInr: number };
        walletTransactions: unknown[];
        sponsorships: unknown[];
      }>('/api/admin/overview', { token: doctor.token });
      expect(ov.status).toBe(200);
      expect(ov.data.stats.totalWalletFloatInr).toBe(0);
      expect(ov.data.stats.grossVisitVolumeInr).toBe(0);
      expect(ov.data.walletTransactions).toEqual([]);
      expect(ov.data.sponsorships).toEqual([]);

      // 2. Visit schedules restricted
      const dutyBlocked = await apiJson<{ code?: string }>(
        `/api/staff/${encodeURIComponent(staffId)}/duty`,
        {
          method: 'PATCH',
          token: doctor.token,
          body: { dutyStatus: 'on_break' },
        },
      );
      expect(dutyBlocked.status).toBe(403);
      expect(dutyBlocked.data.code).toBe('STAFF_RESTRICTION_DENIED');

      const adminOv = await apiJson<{ visits: Array<{ id: string }> }>('/api/admin/overview', {
        token: admin.token,
      });
      const sampleVisitId = adminOv.data.visits[0]?.id;
      if (sampleVisitId) {
        const visitOverrideBlocked = await apiJson<{ code?: string }>(
          `/api/admin/visits/${encodeURIComponent(sampleVisitId)}`,
          {
            method: 'PATCH',
            token: doctor.token,
            body: { status: 'in_progress' },
          },
        );
        expect(visitOverrideBlocked.status).toBe(403);
        expect(visitOverrideBlocked.data.code).toBe('STAFF_RESTRICTION_DENIED');
      }

      // 3. Patient medical vaults restricted (list, create, decrypt)
      const recsBlocked = await apiJson<{ code?: string }>('/api/records', {
        token: doctor.token,
      });
      expect(recsBlocked.status).toBe(403);
      expect(recsBlocked.data.code).toBe('STAFF_RESTRICTION_DENIED');

      const recWriteBlocked = await apiJson<{ code?: string }>('/api/records', {
        method: 'POST',
        token: doctor.token,
        body: {
          patientId: patient.user.id,
          title: 'Blocked Note',
          summary: 'Should be denied',
        },
      });
      expect(recWriteBlocked.status).toBe(403);
      expect(recWriteBlocked.data.code).toBe('STAFF_RESTRICTION_DENIED');

      const adminRecs = await apiJson<{ records: Array<{ id: string }> }>('/api/records', {
        token: admin.token,
      });
      const sampleRecId = adminRecs.data.records[0]?.id;
      if (sampleRecId) {
        const decryptBlocked = await apiJson<{ code?: string }>(
          `/api/records/${encodeURIComponent(sampleRecId)}/decrypt`,
          { token: doctor.token },
        );
        expect(decryptBlocked.status).toBe(403);
        expect(decryptBlocked.data.code).toBe('STAFF_RESTRICTION_DENIED');
      }

      // Clearing restrictions restores access cleanly
      const clearRes = await apiJson<{ user: { staffRestrictions?: string[] } }>(
        `/api/admin/staff-access/${doctor.user.id}`,
        {
          method: 'PATCH',
          token: admin.token,
          body: { restrictions: [] },
        },
      );
      expect(clearRes.status).toBe(200);
      expect(clearRes.data.user.staffRestrictions).toBeUndefined();
      expect((await apiJson('/api/wallet', { token: doctor.token })).status).toBe(200);
      expect((await apiJson('/api/records', { token: doctor.token })).status).toBe(200);
      expect(
        (
          await apiJson(`/api/staff/${encodeURIComponent(staffId)}/duty`, {
            method: 'PATCH',
            token: doctor.token,
            body: { dutyStatus: 'on_duty' },
          })
        ).status,
      ).toBe(200);
    });
  });

  describe('Operational Intelligence Engine API', () => {
    it('enforces admin-only access, computes health & dual-side fee metrics, and validates window param', async () => {
      // Unauthenticated request blocked
      expect((await apiJson('/api/admin/operational-intelligence')).status).toBe(401);

      // Patient blocked
      const patient = await otpLogin('+919876543210', 'patient');
      expect(
        (await apiJson('/api/admin/operational-intelligence', { token: patient.token })).status,
      ).toBe(403);

      // Admin permitted (default 30d window)
      const admin = await otpLogin('+919900000001', 'staff');
      const res30 = await apiJson<{
        window: string;
        health: { overallScore: number; status: string; components: Array<{ id: string; score: number; weightPct: number }> };
        feeReconciliation: { perSideFeeInr: number; reconciliationRatePct: number };
        byService: Array<{ serviceId: string }>;
        byDiscipline: Array<{ discipline: string }>;
        dailyTrend: Array<{ date: string; bookings: number }>;
        recommendations: Array<{ id: string; title: string }>;
      }>('/api/admin/operational-intelligence', { token: admin.token });

      expect(res30.status).toBe(200);
      expect(res30.data.window).toBe('30d');
      expect(res30.data.health.overallScore).toBeGreaterThanOrEqual(0);
      expect(res30.data.health.overallScore).toBeLessThanOrEqual(100);
      expect(res30.data.health.components).toHaveLength(5);
      expect(res30.data.feeReconciliation.perSideFeeInr).toBe(5);
      expect(res30.data.byService.length).toBeGreaterThan(0);
      expect(res30.data.byDiscipline.length).toBeGreaterThan(0);
      expect(res30.data.dailyTrend).toHaveLength(14);
      expect(res30.data.recommendations.length).toBeGreaterThan(0);

      // 7d window returns 7 trend days
      const res7 = await apiJson<{ window: string; dailyTrend: unknown[] }>(
        '/api/admin/operational-intelligence?window=7d',
        { token: admin.token },
      );
      expect(res7.status).toBe(200);
      expect(res7.data.window).toBe('7d');
      expect(res7.data.dailyTrend).toHaveLength(7);

      // Invalid window safely normalizes to '30d'
      const resInvalid = await apiJson<{ window: string; dailyTrend: unknown[] }>(
        '/api/admin/operational-intelligence?window=invalid_value',
        { token: admin.token },
      );
      expect(resInvalid.status).toBe(200);
      expect(resInvalid.data.window).toBe('30d');
      expect(resInvalid.data.dailyTrend).toHaveLength(14);
    });

    it('supports slot/location auto-backup matching, policy validation, and restricted auto-backup dispatch', async () => {
      const patient = await otpLogin('+919876543210', 'patient');
      const doctor = await otpLogin('+919820111223', 'staff');
      const admin = await otpLogin('+919900000001', 'staff');

      // Snapshot includes autoBackup telemetry & slot matrix
      const snapRes = await apiJson<{
        autoBackup: {
          policy: { enabled: boolean; maxRadiusKm: number; maxAmbulanceRadiusKm: number };
          slotCoverage: Array<{ slotId: string; category: string }>;
          availableSlots: Array<{ id: string }>;
          backupQueue: Array<{ visitId: string; topCandidates: Array<{ staffId: string; distanceKm: number }> }>;
        };
      }>('/api/admin/operational-intelligence', { token: admin.token });
      expect(snapRes.status).toBe(200);
      expect(snapRes.data.autoBackup.availableSlots.length).toBeGreaterThanOrEqual(3);
      expect(snapRes.data.autoBackup.slotCoverage.length).toBeGreaterThanOrEqual(9);

      // Patient blocked from policy update & simulation
      expect(
        (
          await apiJson('/api/admin/operational-intelligence/auto-backup-policy', {
            method: 'PATCH',
            token: patient.token,
            body: { maxRadiusKm: 8 },
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await apiJson('/api/admin/operational-intelligence/auto-backup-simulate', {
            method: 'POST',
            token: patient.token,
            body: { providerCategory: 'doctor', slotId: 'slot-morning' },
          })
        ).status,
      ).toBe(403);

      // Admin policy update clamps extreme values safely
      const policyRes = await apiJson<{
        policy: { maxRadiusKm: number; maxAmbulanceRadiusKm: number; autoTriggerDelayMinutes: number; minWalletInr: number };
      }>('/api/admin/operational-intelligence/auto-backup-policy', {
        method: 'PATCH',
        token: admin.token,
        body: {
          maxRadiusKm: 999,
          maxAmbulanceRadiusKm: 1,
          autoTriggerDelayMinutes: 2,
          minWalletInr: 0,
        },
      });
      expect(policyRes.status).toBe(200);
      expect(policyRes.data.policy.maxRadiusKm).toBe(50);
      expect(policyRes.data.policy.maxAmbulanceRadiusKm).toBe(2);
      expect(policyRes.data.policy.autoTriggerDelayMinutes).toBe(5);
      expect(policyRes.data.policy.minWalletInr).toBe(5);

      // Restore sensible defaults
      const resetPolicy = await apiJson('/api/admin/operational-intelligence/auto-backup-policy', {
        method: 'PATCH',
        token: admin.token,
        body: {
          maxRadiusKm: 12,
          maxAmbulanceRadiusKm: 20,
          autoTriggerDelayMinutes: 15,
          minWalletInr: 5,
        },
      });
      expect(resetPolicy.status).toBe(200);

      // Simulate nearby doctors & ambulances for a slot + GPS hub — strictly by discipline & service
      const docSim = await apiJson<{
        candidates: Array<{
          staffId: string;
          discipline: string;
          category: string;
          distanceKm: number;
          matchScore: number;
          eligible: boolean;
          exactStreamMatch: boolean;
          exactServiceMatch: boolean;
        }>;
      }>('/api/admin/operational-intelligence/auto-backup-simulate', {
        method: 'POST',
        token: admin.token,
        body: {
          requiredDiscipline: 'allopathic',
          serviceId: 'doctor-visit',
          excludeStaffId: 'staff-doc-1',
          slotId: 'slot-morning',
          lat: 12.9784,
          lng: 77.6408,
          maxRadiusKm: 15,
        },
      });
      expect(docSim.status).toBe(200);
      expect(docSim.data.candidates.length).toBeGreaterThan(0);
      expect(docSim.data.candidates.every((c) => c.discipline === 'allopathic')).toBe(true);
      expect(docSim.data.candidates.every((c) => c.exactStreamMatch && c.exactServiceMatch)).toBe(true);

      // Lab technician query excluding the only lab tech returns ZERO candidates (never nurse/physio/doctor!)
      const labSim = await apiJson<{
        candidates: Array<{ staffId: string; discipline: string }>;
      }>('/api/admin/operational-intelligence/auto-backup-simulate', {
        method: 'POST',
        token: admin.token,
        body: {
          requiredDiscipline: 'lab-diagnostics',
          serviceId: 'lab-test',
          excludeStaffId: 'staff-lab-1',
          slotId: 'slot-morning',
          lat: 12.9784,
          lng: 77.6408,
          maxRadiusKm: 50,
        },
      });
      expect(labSim.status).toBe(200);
      expect(labSim.data.candidates).toEqual([]);

      const ambSim = await apiJson<{
        candidates: Array<{ staffId: string; discipline: string; category: string; slotMatched: boolean }>;
      }>('/api/admin/operational-intelligence/auto-backup-simulate', {
        method: 'POST',
        token: admin.token,
        body: {
          requiredDiscipline: 'ambulance',
          serviceId: 'ambulance-service',
          slotId: 'slot-evening',
          lat: 12.9784,
          lng: 77.6408,
          maxRadiusKm: 25,
        },
      });
      expect(ambSim.status).toBe(200);
      expect(ambSim.data.candidates.length).toBeGreaterThan(0);
      expect(ambSim.data.candidates.every((c) => c.discipline === 'ambulance')).toBe(true);

      // Staff with overview permission but modify_visit_schedules restriction is blocked from auto-backup assign
      await apiJson(`/api/admin/staff-access/${doctor.user.id}`, {
        method: 'PATCH',
        token: admin.token,
        body: { permissions: ['overview', 'visits'], restrictions: ['modify_visit_schedules'] },
      });
      const restrictedAssign = await apiJson<{ code?: string }>(
        '/api/admin/operational-intelligence/auto-backup-assign',
        {
          method: 'POST',
          token: doctor.token,
          body: { mode: 'batch' },
        },
      );
      expect(restrictedAssign.status).toBe(403);
      expect(restrictedAssign.data.code).toBe('STAFF_RESTRICTION_DENIED');

      // Cleanup delegated access
      await apiJson(`/api/admin/staff-access/${doctor.user.id}`, {
        method: 'PATCH',
        token: admin.token,
        body: { restrictions: [] },
      });
      await apiJson(`/api/admin/staff-access/${doctor.user.id}`, {
        method: 'DELETE',
        token: admin.token,
      });

      // Book a Lab Test visit and verify cross-stream backup (Nurse / Physio) is STRICTLY blocked
      const labOrder = await apiJson<{ orderId: string; signature: string }>('/api/payments/create-order', {
        method: 'POST',
        token: patient.token,
        body: { kind: 'booking', serviceId: 'lab-test', staffId: 'staff-lab-1' },
      });
      expect(labOrder.status).toBe(200);
      const labPay = await apiJson<{ paymentId: string }>('/api/payments/verify', {
        method: 'POST',
        token: patient.token,
        body: { orderId: labOrder.data.orderId, signature: labOrder.data.signature },
      });
      expect(labPay.status).toBe(200);
      const labVisit = await apiJson<{ visit: { id: string } }>('/api/visits', {
        method: 'POST',
        token: patient.token,
        body: {
          serviceId: 'lab-test',
          staffId: 'staff-lab-1',
          orderId: labOrder.data.orderId,
          paymentId: labPay.data.paymentId,
          address: 'Indiranagar, Bengaluru',
          symptomsNote: 'CBC & Thyroid lab pickup',
        },
      });
      expect(labVisit.status).toBe(201);

      // Explicitly attempting to put a Nurse onto a Lab Technician visit -> 400
      const crossEngine = await apiJson<{ error: string }>(
        '/api/admin/operational-intelligence/auto-backup-assign',
        {
          method: 'POST',
          token: admin.token,
          body: {
            mode: 'single',
            visitId: labVisit.data.visit.id,
            backupStaffId: 'staff-nurse-1',
          },
        },
      );
      expect(crossEngine.status).toBe(400);
      expect(crossEngine.data.error.toLowerCase()).toContain('cross-stream');

      // Automatic backup with no other verified Lab Technician -> honest 409 (never random staff)
      const autoLab = await apiJson<{ error: string }>(
        '/api/admin/operational-intelligence/auto-backup-assign',
        {
          method: 'POST',
          token: admin.token,
          body: { mode: 'single', visitId: labVisit.data.visit.id },
        },
      );
      expect(autoLab.status).toBe(409);

      // Standard /api/visits/:id/backup also rejects cross-stream replacement
      const crossManual = await apiJson<{ error: string }>(
        `/api/visits/${encodeURIComponent(labVisit.data.visit.id)}/backup`,
        {
          method: 'POST',
          token: admin.token,
          body: { backupStaffId: 'staff-physio-1' },
        },
      );
      expect(crossManual.status).toBe(400);

      // Book a doctor visit (MBBS/MD allopathic) & verify strictQualificationLevel toggle
      const orderRes = await apiJson<{ orderId: string; signature: string }>('/api/payments/create-order', {
        method: 'POST',
        token: patient.token,
        body: { kind: 'booking', serviceId: 'doctor-visit', staffId: 'staff-doc-1' },
      });
      expect(orderRes.status).toBe(200);
      const payRes = await apiJson<{ paymentId: string }>('/api/payments/verify', {
        method: 'POST',
        token: patient.token,
        body: { orderId: orderRes.data.orderId, signature: orderRes.data.signature },
      });
      expect(payRes.status).toBe(200);
      const visitRes = await apiJson<{ visit: { id: string; staffId: string } }>('/api/visits', {
        method: 'POST',
        token: patient.token,
        body: {
          serviceId: 'doctor-visit',
          staffId: 'staff-doc-1',
          orderId: orderRes.data.orderId,
          paymentId: payRes.data.paymentId,
          address: 'Indiranagar, Bengaluru',
          symptomsNote: 'Backup test visit',
        },
      });
      expect(visitRes.status).toBe(201);

      // With strictQualificationLevel enabled, MBBS (staff-doc-2) cannot auto-replace MD (staff-doc-1)
      await apiJson('/api/admin/operational-intelligence/auto-backup-policy', {
        method: 'PATCH',
        token: admin.token,
        body: { strictQualificationLevel: true },
      });
      const strictAssign = await apiJson('/api/admin/operational-intelligence/auto-backup-assign', {
        method: 'POST',
        token: admin.token,
        body: { mode: 'single', visitId: visitRes.data.visit.id },
      });
      expect(strictAssign.status).toBe(409);

      // Relax degree tier within same stream -> MBBS allopathic doctor backs up MD allopathic doctor
      await apiJson('/api/admin/operational-intelligence/auto-backup-policy', {
        method: 'PATCH',
        token: admin.token,
        body: { strictQualificationLevel: false },
      });
      const assignRes = await apiJson<{
        mode: string;
        visit: { id: string; staffId: string; backupStaffId: string; fulfillmentStatus: string };
        backupStaff: { discipline: string };
        match: { distanceKm: number; matchScore: number; discipline: string };
      }>('/api/admin/operational-intelligence/auto-backup-assign', {
        method: 'POST',
        token: admin.token,
        body: { mode: 'single', visitId: visitRes.data.visit.id },
      });
      expect(assignRes.status).toBe(200);
      expect(assignRes.data.visit.backupStaffId).toBe('staff-doc-2');
      expect(assignRes.data.backupStaff.discipline).toBe('allopathic');
      expect(assignRes.data.visit.fulfillmentStatus).toBe('backup_assigned');
      expect(assignRes.data.match.distanceKm).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Automation Engine API', () => {
    it('enforces admin-only access, validates policy thresholds, supports dry-run preview, executes complaint escalation & deduplicates re-runs', async () => {
      // Unauthenticated -> 401
      expect((await apiJson('/api/admin/automation-engine')).status).toBe(401);

      // Patient -> 403
      const patient = await otpLogin('+919876543210', 'patient');
      expect((await apiJson('/api/admin/automation-engine', { token: patient.token })).status).toBe(403);
      expect(
        (
          await apiJson('/api/admin/automation-engine/run', {
            method: 'POST',
            token: patient.token,
            body: { modules: ['reminders'] },
          })
        ).status,
      ).toBe(403);

      // Admin -> 200 with all 5 automation modules
      const admin = await otpLogin('+919900000001', 'staff');
      const doctor = await otpLogin('+919820111223', 'staff');
      const ovRes = await apiJson<{
        modules: Array<{ id: string; eligibleCount: number }>;
        recentRuns: unknown[];
      }>('/api/admin/automation-engine', { token: admin.token });
      expect(ovRes.status).toBe(200);
      expect(ovRes.data.modules.map((m) => m.id)).toEqual([
        'bookingManagement',
        'notifications',
        'membershipVerification',
        'reminders',
        'complaintEscalation',
      ]);

      // Policy validation clamps extreme values
      const patchRes = await apiJson<{
        policy: {
          notifications: { cooldownMinutes: number; minWalletInr: number };
          complaintEscalation: { escalateAfterMinutes: number };
          bookingManagement: { triggerStrictAutoBackup: boolean };
        };
      }>('/api/admin/automation-engine/policy', {
        method: 'PATCH',
        token: admin.token,
        body: {
          notifications: { cooldownMinutes: 2, minWalletInr: 1 },
          complaintEscalation: { escalateAfterMinutes: 1 },
          bookingManagement: { triggerStrictAutoBackup: true },
        },
      });
      expect(patchRes.status).toBe(200);
      expect(patchRes.data.policy.notifications.cooldownMinutes).toBe(15);
      expect(patchRes.data.policy.notifications.minWalletInr).toBe(5);
      expect(patchRes.data.policy.complaintEscalation.escalateAfterMinutes).toBe(5);
      expect(patchRes.data.policy.bookingManagement.triggerStrictAutoBackup).toBe(true);

      // Restricted staff blocked from bookingManagement when triggerStrictAutoBackup is enabled
      await apiJson(`/api/admin/staff-access/${doctor.user.id}`, {
        method: 'PATCH',
        token: admin.token,
        body: { permissions: ['overview', 'visits'], restrictions: ['modify_visit_schedules'] },
      });
      const blockedAuto = await apiJson<{ code?: string }>('/api/admin/automation-engine/run', {
        method: 'POST',
        token: doctor.token,
        body: { modules: ['bookingManagement'] },
      });
      expect(blockedAuto.status).toBe(403);
      expect(blockedAuto.data.code).toBe('STAFF_RESTRICTION_DENIED');

      await apiJson(`/api/admin/staff-access/${doctor.user.id}`, {
        method: 'PATCH',
        token: admin.token,
        body: { restrictions: [] },
      });
      await apiJson(`/api/admin/staff-access/${doctor.user.id}`, {
        method: 'DELETE',
        token: admin.token,
      });

      // Create an urgent callback complaint ticket to verify auto-escalation
      const ticketRes = await apiJson<{ ticket: { id: string; status: string } }>(
        '/api/support/tickets',
        {
          method: 'POST',
          token: patient.token,
          body: {
            category: 'delay_alert',
            subject: 'Automation Escalation Test Ticket',
            message: 'Please escalate urgently.',
            callbackRequested: true,
          },
        },
      );
      expect(ticketRes.status).toBe(201);

      // Dry-run preview does not record a run
      const runsBefore = ovRes.data.recentRuns.length;
      const previewRes = await apiJson<{
        run: { dryRun: boolean; totalActionsTaken: number };
        overview: { recentRuns: unknown[] };
      }>('/api/admin/automation-engine/run', {
        method: 'POST',
        token: admin.token,
        body: { modules: ['complaintEscalation'], dryRun: true },
      });
      expect(previewRes.status).toBe(200);
      expect(previewRes.data.run.dryRun).toBe(true);
      expect(previewRes.data.run.totalActionsTaken).toBeGreaterThanOrEqual(1);
      expect(previewRes.data.overview.recentRuns.length).toBe(runsBefore);

      // Real run escalates complaint & persists run log
      const execRes = await apiJson<{
        run: { dryRun: boolean; totalActionsTaken: number };
        overview: { recentRuns: unknown[] };
      }>('/api/admin/automation-engine/run', {
        method: 'POST',
        token: admin.token,
        body: { modules: ['complaintEscalation'], dryRun: false },
      });
      expect(execRes.status).toBe(200);
      expect(execRes.data.run.dryRun).toBe(false);
      expect(execRes.data.run.totalActionsTaken).toBeGreaterThanOrEqual(1);
      expect(execRes.data.overview.recentRuns.length).toBe(runsBefore + 1);

      // Re-running complaint escalation immediately is cleanly deduplicated
      const secondRun = await apiJson<{ run: { totalActionsTaken: number } }>(
        '/api/admin/automation-engine/run',
        {
          method: 'POST',
          token: admin.token,
          body: { modules: ['complaintEscalation'], dryRun: false },
        },
      );
      expect(secondRun.status).toBe(200);
      expect(secondRun.data.run.totalActionsTaken).toBe(0);

      // Verify ticket moved to in_progress with [Auto-Escalated] note
      const ticketsList = await apiJson<{
        tickets: Array<{ id: string; status: string; messages: Array<{ text: string }> }>;
      }>('/api/support/tickets', { token: patient.token });
      const updatedTicket = ticketsList.data.tickets.find((t) => t.id === ticketRes.data.ticket.id);
      expect(updatedTicket?.status).toBe('in_progress');
      expect(updatedTicket?.messages.some((m) => m.text.includes('[Auto-Escalated]'))).toBe(true);

      // Run reminders & membership verification cleanly
      const allSafeRes = await apiJson<{ run: { results: Array<{ moduleId: string; executed: boolean }> } }>(
        '/api/admin/automation-engine/run',
        {
          method: 'POST',
          token: admin.token,
          body: { modules: ['notifications', 'membershipVerification', 'reminders'], dryRun: false },
        },
      );
      expect(allSafeRes.status).toBe(200);
      expect(allSafeRes.data.run.results).toHaveLength(3);
      expect(allSafeRes.data.run.results.every((r) => r.executed)).toBe(true);

      // Reset triggerStrictAutoBackup back to default false
      await apiJson('/api/admin/automation-engine/policy', {
        method: 'PATCH',
        token: admin.token,
        body: {
          notifications: { cooldownMinutes: 180, minWalletInr: 5 },
          complaintEscalation: { escalateAfterMinutes: 30 },
          bookingManagement: { triggerStrictAutoBackup: false },
        },
      });
    });

    it('Revenue, Leakage & Fee Integrity Engine enforces RBAC, audits ₹5+₹5 fees, clamps policy, saves scans, and remediates leakage', async () => {
      const admin = await otpLogin('+919900000001', 'staff');
      const patient = await otpLogin('+919876543210', 'patient');

      // 1. Non-admin patient denied access
      const forbiddenRes = await apiJson('/api/admin/revenue-integrity?window=30d', {
        token: patient.token,
      });
      expect(forbiddenRes.status).toBe(403);

      // 2. Admin GET returns full overview across all 3 fee streams
      const ovRes = await apiJson<{
        window: string;
        kpis: { integrityScore: number; feeCaptureRatePct: number; projectedMonthlyNetInr: number };
        streams: Array<{ streamId: string; expectedPatientFeesInr: number; expectedProviderFeesInr: number }>;
        refundSpike: { refundRatePct: number; thresholdRatePct: number };
        walletExposure: { ledgerFeeCreditsRecordedInr: number };
        dailySeries: Array<{ date: string; netRevenueInr: number }>;
        projection: { projectedMonthlyNetInr: number; carePassMrrInr: number };
        policy: { perSideFeeInr: number; stuckEscrowHours: number; refundSpikeRatePct: number };
      }>('/api/admin/revenue-integrity?window=30d', { token: admin.token });
      expect(ovRes.status).toBe(200);
      expect(ovRes.data.window).toBe('30d');
      expect(ovRes.data.kpis.integrityScore).toBeGreaterThanOrEqual(0);
      expect(ovRes.data.kpis.integrityScore).toBeLessThanOrEqual(100);
      expect(ovRes.data.streams.map((s) => s.streamId)).toEqual([
        'homeCare',
        'ambulance',
        'videoConsult',
      ]);
      expect(ovRes.data.dailySeries.length).toBe(30);
      expect(ovRes.data.projection.projectedMonthlyNetInr).toBeGreaterThanOrEqual(0);

      // 3. Policy PATCH clamps out-of-range inputs cleanly
      const patchRes = await apiJson<{
        policy: {
          perSideFeeInr: number;
          stuckEscrowHours: number;
          refundSpikeRatePct: number;
          payoutMismatchToleranceInr: number;
          lowWalletThresholdInr: number;
        };
      }>('/api/admin/revenue-integrity/policy?window=30d', {
        method: 'PATCH',
        token: admin.token,
        body: {
          perSideFeeInr: 999,
          stuckEscrowHours: 0,
          refundSpikeRatePct: 1,
          payoutMismatchToleranceInr: 999,
          lowWalletThresholdInr: 2,
        },
      });
      expect(patchRes.status).toBe(200);
      expect(patchRes.data.policy.perSideFeeInr).toBe(50);
      expect(patchRes.data.policy.stuckEscrowHours).toBe(1);
      expect(patchRes.data.policy.refundSpikeRatePct).toBe(2);
      expect(patchRes.data.policy.payoutMismatchToleranceInr).toBe(25);
      expect(patchRes.data.policy.lowWalletThresholdInr).toBe(5);

      // Restore default policy thresholds
      const restoreRes = await apiJson<{ policy: { perSideFeeInr: number; stuckEscrowHours: number } }>(
        '/api/admin/revenue-integrity/policy?window=30d',
        {
          method: 'PATCH',
          token: admin.token,
          body: {
            perSideFeeInr: 5,
            stuckEscrowHours: 12,
            refundSpikeRatePct: 18,
            payoutMismatchToleranceInr: 1,
            lowWalletThresholdInr: 5,
          },
        },
      );
      expect(restoreRes.status).toBe(200);
      expect(restoreRes.data.policy.perSideFeeInr).toBe(5);
      expect(restoreRes.data.policy.stuckEscrowHours).toBe(12);

      // 4. On-demand audit scan persists lastAuditRun snapshot
      const scanRes = await apiJson<{
        auditRun: { integrityScore: number; window: string };
        overview: { lastAuditRun: { integrityScore: number } | null };
      }>('/api/admin/revenue-integrity/audit-run', {
        method: 'POST',
        token: admin.token,
        body: { window: '30d' },
      });
      expect(scanRes.status).toBe(200);
      expect(scanRes.data.auditRun.window).toBe('30d');
      expect(scanRes.data.overview.lastAuditRun?.integrityScore).toBe(
        scanRes.data.auditRun.integrityScore,
      );

      // 5. Low-wallet remediation alert endpoint executes safely
      const notifyRes = await apiJson<{ affectedCount: number; message: string }>(
        '/api/admin/revenue-integrity/remediate',
        {
          method: 'POST',
          token: admin.token,
          body: { action: 'notify_low_wallet_fees', window: '30d' },
        },
      );
      expect(notifyRes.status).toBe(200);
      expect(typeof notifyRes.data.affectedCount).toBe('number');
    });

    it('Fraud & Risk Intelligence Engine enforces RBAC, scores 7 risk categories, clamps policy, saves scans, protects admin wallet, and persists alert dispositions', async () => {
      const admin = await otpLogin('+919900000001', 'staff');
      const patient = await otpLogin('+919876543210', 'patient');

      // 1. Non-admin denied
      const forbiddenRes = await apiJson('/api/admin/fraud-risk?window=30d', {
        token: patient.token,
      });
      expect(forbiddenRes.status).toBe(403);

      // 2. Admin GET returns all 7 categories and live KPIs
      const ovRes = await apiJson<{
        window: string;
        kpis: { platformRiskScore: number; openAlertsCount: number };
        categories: Array<{ category: string; openCount: number }>;
        highRiskEntities: unknown[];
        alerts: unknown[];
      }>('/api/admin/fraud-risk?window=30d', { token: admin.token });
      expect(ovRes.status).toBe(200);
      expect(ovRes.data.window).toBe('30d');
      expect(ovRes.data.kpis.platformRiskScore).toBeGreaterThanOrEqual(0);
      expect(ovRes.data.kpis.platformRiskScore).toBeLessThanOrEqual(100);
      expect(ovRes.data.categories.map((c) => c.category)).toEqual([
        'wallet_velocity',
        'cancellation_abuse',
        'referral_abuse',
        'duplicate_identity',
        'qr_conduct_bypass',
        'gps_anomaly',
        'provider_risk',
      ]);

      // 3. Policy PATCH clamps extreme inputs
      const patchRes = await apiJson<{
        policy: {
          walletTopup24hMaxCount: number;
          walletTopup24hMaxInr: number;
          cancellationAbuseRatePct: number;
          gpsMaxSpeedKmh: number;
          highRiskScoreCutoff: number;
        };
      }>('/api/admin/fraud-risk/policy?window=30d', {
        method: 'PATCH',
        token: admin.token,
        body: {
          walletTopup24hMaxCount: 999,
          walletTopup24hMaxInr: 10,
          cancellationAbuseRatePct: 2,
          gpsMaxSpeedKmh: 999,
          highRiskScoreCutoff: 10,
        },
      });
      expect(patchRes.status).toBe(200);
      expect(patchRes.data.policy.walletTopup24hMaxCount).toBe(30);
      expect(patchRes.data.policy.walletTopup24hMaxInr).toBe(500);
      expect(patchRes.data.policy.cancellationAbuseRatePct).toBe(10);
      expect(patchRes.data.policy.gpsMaxSpeedKmh).toBe(300);
      expect(patchRes.data.policy.highRiskScoreCutoff).toBe(25);

      // Restore defaults
      await apiJson('/api/admin/fraud-risk/policy?window=30d', {
        method: 'PATCH',
        token: admin.token,
        body: {
          walletTopup24hMaxCount: 4,
          walletTopup24hMaxInr: 10000,
          cancellationAbuseRatePct: 40,
          gpsMaxSpeedKmh: 140,
          highRiskScoreCutoff: 60,
        },
      });

      // 4. Risk scan snapshot persists
      const scanRes = await apiJson<{
        scan: { platformRiskScore: number; window: string };
        overview: { lastScan: { platformRiskScore: number } | null };
      }>('/api/admin/fraud-risk/scan', {
        method: 'POST',
        token: admin.token,
        body: { window: '30d' },
      });
      expect(scanRes.status).toBe(200);
      expect(scanRes.data.scan.window).toBe('30d');
      expect(scanRes.data.overview.lastScan?.platformRiskScore).toBe(
        scanRes.data.scan.platformRiskScore,
      );

      // 5. Admin wallet lock is blocked (403)
      const lockAdminRes = await apiJson('/api/admin/fraud-risk/action', {
        method: 'POST',
        token: admin.token,
        body: { action: 'lock_wallet', userId: admin.user.id, window: '30d' },
      });
      expect(lockAdminRes.status).toBe(403);

      // 6. Patient wallet lock & unlock work cleanly
      const lockRes = await apiJson('/api/admin/fraud-risk/action', {
        method: 'POST',
        token: admin.token,
        body: { action: 'lock_wallet', userId: patient.user.id, window: '30d' },
      });
      expect(lockRes.status).toBe(200);
      const unlockRes = await apiJson('/api/admin/fraud-risk/action', {
        method: 'POST',
        token: admin.token,
        body: { action: 'unlock_wallet', userId: patient.user.id, window: '30d' },
      });
      expect(unlockRes.status).toBe(200);

      // 7. Disposition actions work cleanly
      const dismissRes = await apiJson('/api/admin/fraud-risk/action', {
        method: 'POST',
        token: admin.token,
        body: { action: 'dismiss_alert', alertId: 'fr-test-disposition', window: '30d' },
      });
      expect(dismissRes.status).toBe(200);
      const reopenRes = await apiJson('/api/admin/fraud-risk/action', {
        method: 'POST',
        token: admin.token,
        body: { action: 'reopen_alert', alertId: 'fr-test-disposition', window: '30d' },
      });
      expect(reopenRes.status).toBe(200);
    });
  });
});

