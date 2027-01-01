import React, { Suspense } from 'react';
import { lazyWithRetry } from '../../utils/lazyWithRetry.ts';
import { AdminDailySettlementPanel } from '../AdminDailySettlementPanel.tsx';
import { MotionCard } from '../MotionCard.tsx';
import { PaymentSettlementSection } from '../PaymentSettlementSection.tsx';
import { ChartPanelSkeleton } from '../SkeletonLoaders.tsx';
import { WalletRechargeCard } from '../WalletRechargeCard.tsx';
import type {
  DailyPerformancePoint,
  DailySettlementBatch,
  SettlementSummary,
  UserProfile,
  VisitRecord,
  WalletTransaction,
} from '../../types/grow-life.ts';

const RevenuePerformanceChart = lazyWithRetry(() =>
  import('../RevenuePerformanceChart.tsx').then((m) => ({
    default: m.RevenuePerformanceChart,
  })),
);

interface OverviewWalletWorkspaceProps {
  currentUser: UserProfile | null;
  seniorMode: boolean;
  walletTransactions: WalletTransaction[];
  settlementSummary: SettlementSummary | null;
  dailyPerformance: DailyPerformancePoint[];
  dailySettlementBatch?: DailySettlementBatch | null;
  visits: VisitRecord[];
  onActivateCarePass: () => void;
  onTopUpWallet: (amountInr: number) => void;
  onToggleSubscriptionDemo: () => Promise<void>;
  onRotateSafetyPin: () => Promise<void>;
  onToggleWalletLock: (safetyPin?: string) => Promise<void>;
  onRunDailySettlement?: () => Promise<void>;
  onToggleAutoDailySettlement?: () => Promise<void>;
  onUpdateVisitStatus: (visitId: string, status: VisitRecord['status']) => Promise<void>;
  onOpenAuth: (portal?: 'patient' | 'staff') => void;
}

export const OverviewWalletWorkspace: React.FC<OverviewWalletWorkspaceProps> = ({
  currentUser,
  seniorMode,
  walletTransactions,
  settlementSummary,
  dailyPerformance,
  dailySettlementBatch,
  visits,
  onActivateCarePass,
  onTopUpWallet,
  onToggleSubscriptionDemo,
  onRotateSafetyPin,
  onToggleWalletLock,
  onRunDailySettlement,
  onToggleAutoDailySettlement,
  onUpdateVisitStatus,
  onOpenAuth,
}) => (
  <MotionCard delayIndex={0} className="space-y-6">
    <WalletRechargeCard
      currentUser={currentUser}
      transactions={walletTransactions}
      onActivateCarePass={onActivateCarePass}
      onTopUpWallet={onTopUpWallet}
      onToggleSubscriptionDemo={onToggleSubscriptionDemo}
      onRotateSafetyPin={onRotateSafetyPin}
      onToggleWalletLock={onToggleWalletLock}
      onOpenAuth={(portal) => onOpenAuth(portal)}
    />

    {!seniorMode && currentUser?.role === 'admin' && (
      <>
        <Suspense fallback={<ChartPanelSkeleton heightClass="min-h-[260px]" />}>
          <RevenuePerformanceChart data={dailyPerformance} />
        </Suspense>

        {dailySettlementBatch &&
          onRunDailySettlement &&
          onToggleAutoDailySettlement && (
            <AdminDailySettlementPanel
              batch={dailySettlementBatch}
              onRunDailySettlement={onRunDailySettlement}
              onToggleAutoBatch={onToggleAutoDailySettlement}
            />
          )}

        <PaymentSettlementSection
          currentUser={currentUser}
          summary={settlementSummary}
          visits={visits}
          onUpdateVisitStatus={onUpdateVisitStatus}
          onOpenAuth={(portal) => onOpenAuth(portal)}
        />
      </>
    )}
  </MotionCard>
);
