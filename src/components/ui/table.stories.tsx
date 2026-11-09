import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';
import { Button } from './button';
import { EMPTY_CELL } from './table';
import { formatAmount } from '@/lib/format-amount';

/** A list page as the app lays it out: app header, title, filters, the table, then pagination. */
function ListPage({ rows }: { rows: number }) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <header className="h-16 border-b bg-card" />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6 lg:p-8">
        <div className="space-y-4 rounded-lg border bg-card p-6">
          <h1 className="text-2xl font-semibold">Liste des projets ({rows})</h1>
          <div className="h-20 rounded-md border bg-muted-subtle" aria-hidden="true" />
          <Table fitScreen containerClassName="table-fit-screen rounded-md border" scrollLabel="Liste des projets">
            <TableHeader className="sticky top-0 z-10 bg-card border-b">
              <TableRow>
                <TableHead>Identifiant</TableHead>
                <TableHead>Titre</TableHead>
                <TableHead>Direction</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {Array.from({ length: rows }, (_, i) => (
                <TableRow key={i}>
                  <TableCell className="font-mono">PRJ-{String(i + 1).padStart(6, '0')}</TableCell>
                  <TableCell>Projet {i + 1}</TableCell>
                  <TableCell>DG &gt; DSI</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">1-{rows} sur 3503</span>
            <Button variant="outline">Suivant</Button>
          </div>
        </div>
      </main>
    </div>
  );
}

const meta = {
  title: 'Design system/Table (fit screen)',
  component: ListPage,
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          "`<Table fitScreen>` descend jusqu’au bas de la fenêtre en gardant la pagination visible, et ne défile à l’intérieur que si les lignes ne tiennent pas. Minimum 24 rem.",
      },
    },
  },
  args: { rows: 50 },
} satisfies Meta<typeof ListPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ManyRows: Story = {};
export const FewRows: Story = { args: { rows: 4 } };

const LOTS = [
  { n: '1', title: 'Équipements d’analyse chromatographique (HPLC, GC-MS)', amount: 128450375.5 },
  { n: '2', title: 'Hottes à flux laminaire, autoclaves et étuves', amount: 9870000 },
  { n: '3', title: 'Réfrigérateurs et congélateurs médicaux −80 °C', amount: 1234567890.25 },
  { n: '4', title: 'Mobilier de laboratoire', amount: 45000 },
];

/** Amounts: fixed-width digits (tabular-nums on every table), 2 decimals, right-aligned with `numeric`. */
export const NumericColumn: StoryObj = {
  render: () => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>N°</TableHead>
          <TableHead>Titre</TableHead>
          <TableHead numeric>Budget estimé (MAD)</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {LOTS.map(l => (
          <TableRow key={l.n}>
            <TableCell>{l.n}</TableCell>
            <TableCell>{l.title}</TableCell>
            <TableCell numeric>{formatAmount(l.amount)}</TableCell>
          </TableRow>
        ))}
        <TableRow>
          <TableCell>5</TableCell>
          <TableCell>Lot sans estimation</TableCell>
          <TableCell numeric>{EMPTY_CELL}</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
};

/** Wider than its box on a phone: the table scrolls inside a focusable, labelled region (WCAG 2.1.1). */
export const OverflowOnPhone: StoryObj = {
  render: () => (
    <div className="w-80">
      <Table>
        <TableHeader>
          <TableRow>
            {['Référence', 'Titre', 'Projet', 'Initiateur', 'Étape', 'Budget (MAD)'].map(h => (
              <TableHead key={h} className="whitespace-nowrap">
                {h}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>AO-2026-014</TableCell>
            <TableCell className="whitespace-nowrap">Fourniture de réactifs et kits</TableCell>
            <TableCell className="whitespace-nowrap">Programme national de modernisation</TableCell>
            <TableCell className="whitespace-nowrap">Abdelilah Benali-Ouazzani</TableCell>
            <TableCell>Élaboration</TableCell>
            <TableCell numeric>{formatAmount(60000003)}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  ),
};
