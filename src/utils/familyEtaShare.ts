export function buildLiveEtaShareUrl(shareToken: string): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/?etaShare=${encodeURIComponent(shareToken)}`;
  }
  return `https://growlife.health/?etaShare=${encodeURIComponent(shareToken)}`;
}

export function buildWhatsAppEtaShareHref(params: {
  sponsorName: string;
  sponsorCity: string;
  parentName: string;
  parentCity: string;
  packageTitle: string;
  clinicianName: string;
  etaMinutes: number;
  blessingNote: string;
  shareToken: string;
}): string {
  const link = buildLiveEtaShareUrl(params.shareToken);
  const message = [
    `Namaste! ${params.sponsorName} (${params.sponsorCity}) sponsored ${params.packageTitle} for ${params.parentName} in ${params.parentCity} via Grow-Life.`,
    ``,
    `Clinician: ${params.clinicianName}`,
    `Live Arrival ETA: ~${params.etaMinutes} min`,
    ``,
    `Blessing Note: "${params.blessingNote}"`,
    ``,
    `Track Live Doctor ETA & Blessing Card:`,
    link,
  ].join('\n');
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
