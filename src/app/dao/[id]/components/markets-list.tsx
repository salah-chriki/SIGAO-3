'use client';

import { EMPTY_CELL, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { ShowMoreButton, useShowMore } from '@/components/shared/show-more';
import type { Market } from '@/models/project';
import { StageBadge, StatusBadge, type StatusTone } from '@/components/ui/status-badge';
import { Reference } from '@/components/shared/dao-table-cells';
import { DossierSection } from './dossier-section';
import { formatDateTime } from '@/lib/formatDateTime';
import { formatMAD, formatAmount } from '@/lib/format-amount';

interface MarketsListProps {
  markets: Market[];
  title?: string;
  defaultCollapsed?: boolean;
}

/**
 * Reusable component to display a list of markets in a DAO
 * Shows market reference, lots, stage, and contract status in a table format
 */
export function MarketsList({ markets, title, defaultCollapsed = false }: MarketsListProps) {
  const { visible, remaining, more } = useShowMore(markets ?? [], 10);
  if (!markets || markets.length === 0) {
    return null;
  }

  // Calculate total based on awarded bid amounts
  const totalBudget = markets.reduce((sum, market) => {
    // Get awarded bid for this market's lots
    const marketTotal = market.lots.reduce((lotSum, lot) => {
      if (lot.awardedBidId && lot.bids) {
        const awardedBid = lot.bids.find(b => b.id === lot.awardedBidId);
        return lotSum + (awardedBid?.amount || 0);
      }
      return lotSum;
    }, 0);
    return sum + marketTotal;
  }, 0);

  // The contract's progress, with a tone like every workflow status (it was plain text beside a grey stage badge)
  const getContractStatus = (market: Market): { label: string; tone: StatusTone } => {
    if (!market.contract) return { label: 'Non démarré', tone: 'neutral' };
    if (market.contract.budgetApproved && market.contract.signedByST) return { label: 'Approuvé', tone: 'success' };
    if (market.contract.signedByST) return { label: 'Signé par ST', tone: 'info' };
    return { label: 'En cours', tone: 'pending' };
  };

  const getAwardedBidInfo = (market: Market) => {
    // Get all awarded bids from lots in this market
    const awardedBids = market.lots
      .filter(lot => lot.awardedBidId && lot.bids)
      .map(lot => lot.bids?.find(b => b.id === lot.awardedBidId))
      .filter(Boolean);

    if (awardedBids.length === 0) return null;

    // If single bid, return it directly
    if (awardedBids.length === 1) {
      return awardedBids[0];
    }

    // If multiple bids (multiple lots), combine info
    const totalAmount = awardedBids.reduce((sum, bid) => sum + (bid?.amount || 0), 0);
    const companies = [...new Set(awardedBids.map(bid => bid?.companyName).filter(Boolean))];

    return {
      companyName: companies.length === 1 ? companies[0] : `${companies.length} prestataires`,
      amount: totalAmount,
    };
  };

  return (
    <DossierSection
      title={title ?? 'Marchés'}
      meta={
        <>
          {markets.length === 1 ? 'Marché unique' : `${markets.length} marchés`}
          {totalBudget > 0 && (
            <>
              {' · attribué '}
              <span className="font-medium text-foreground tabular-nums">{formatMAD(totalBudget)}</span>
            </>
          )}
        </>
      }
      defaultOpen={!defaultCollapsed}
    >
      {/* Eight columns: the two OS dates come in from xl and the contract status from lg, so on a laptop the
          reference, the awardee and the amount stay on screen without scrolling sideways */}
      <Table containerClassName="rounded-md border" scrollLabel={title ?? 'Marchés'}>
        <TableHeader>
          <TableRow>
            <TableHead>Référence</TableHead>
            <TableHead>Lots</TableHead>
            <TableHead>Attributaire</TableHead>
            {/* « Étape », with the DAO's stage badge, like every other DAO table (it was « Stade », a grey badge) */}
            <TableHead>Étape</TableHead>
            <TableHead className="hidden lg:table-cell">Statut du contrat</TableHead>
            <TableHead className="hidden xl:table-cell">Notification de l’OS</TableHead>
            <TableHead className="hidden xl:table-cell">Commencement des travaux</TableHead>
            <TableHead numeric>Montant attribué (MAD)</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((market, index) => {
            const awardedBidInfo = getAwardedBidInfo(market);
            const contractStatus = getContractStatus(market);
            return (
              <TableRow key={market.id || index}>
                <TableCell className="min-w-28 max-w-44">
                  <Reference value={market.reference} />
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {market.lots.map(lot => (
                      <Badge key={lot.id || lot.lotNumber} variant="outline" className="whitespace-nowrap">
                        Lot {lot.lotNumber}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell className="min-w-36 max-w-xs font-medium">
                  {awardedBidInfo?.companyName ? (
                    <span className="line-clamp-2" title={awardedBidInfo.companyName}>
                      {awardedBidInfo.companyName}
                    </span>
                  ) : (
                    EMPTY_CELL
                  )}
                </TableCell>
                <TableCell>
                  <StageBadge stage={market.stage} />
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  <StatusBadge tone={contractStatus.tone}>{contractStatus.label}</StatusBadge>
                </TableCell>
                <TableCell className="hidden whitespace-nowrap xl:table-cell">
                  {market.contract?.osNotificationDate
                    ? formatDateTime(market.contract.osNotificationDate, 'dd/MM/yyyy', false)
                    : EMPTY_CELL}
                </TableCell>
                <TableCell className="hidden whitespace-nowrap xl:table-cell">
                  {market.contract?.osEffectiveDate
                    ? formatDateTime(market.contract.osEffectiveDate, 'dd/MM/yyyy', false)
                    : EMPTY_CELL}
                </TableCell>
                <TableCell numeric className="font-semibold">
                  {awardedBidInfo ? formatAmount(awardedBidInfo.amount) : EMPTY_CELL}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <ShowMoreButton remaining={remaining} onClick={more} label="marchés" />
    </DossierSection>
  );
}
