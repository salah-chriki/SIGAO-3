'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import type { Market } from '@/models/project';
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

  const getStageLabel = (stage: string) => {
    const stageLabels: Record<string, string> = {
      CONTRACTING: 'Contractualisation',
      EXECUTION: 'Exécution',
      RECEPTION: 'Réception',
      LIQUIDATION: 'Liquidation',
      CLOSED: 'Clôturé',
    };
    return stageLabels[stage] || stage;
  };

  const getContractStatus = (market: Market) => {
    if (!market.contract) return 'Non démarré';
    if (market.contract.budgetApproved && market.contract.signedByST) return 'Approuvé';
    if (market.contract.signedByST) return 'Signé par ST';
    return 'En cours';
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
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Référence</TableHead>
              <TableHead>Lots associés</TableHead>
              <TableHead>Attributaire</TableHead>
              <TableHead>Stade</TableHead>
              <TableHead>Statut du contrat</TableHead>
              <TableHead>Date notification OS</TableHead>
              <TableHead>Date commencement travaux</TableHead>
              <TableHead className="text-right">Montant attribué (MAD)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {markets.map((market, index) => {
              const awardedBidInfo = getAwardedBidInfo(market);
              return (
                <TableRow key={market.id || index}>
                  <TableCell className="font-medium">{market.reference || '—'}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {market.lots.map(lot => (
                        <Badge key={lot.id || lot.lotNumber} variant="outline" className="text-xs">
                          Lot {lot.lotNumber}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell>{awardedBidInfo?.companyName || '—'}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{getStageLabel(market.stage)}</Badge>
                  </TableCell>
                  <TableCell>{getContractStatus(market)}</TableCell>
                  <TableCell>
                    {market.contract?.osNotificationDate
                      ? formatDateTime(market.contract.osNotificationDate, 'd MMMM yyyy', false)
                      : '—'}
                  </TableCell>
                  <TableCell>
                    {market.contract?.osEffectiveDate
                      ? formatDateTime(market.contract.osEffectiveDate, 'd MMMM yyyy', false)
                      : '—'}
                  </TableCell>
                  <TableCell className="text-right font-semibold">
                    {awardedBidInfo ? formatAmount(awardedBidInfo.amount) : '—'}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </DossierSection>
  );
}
