import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';
import { Button } from './button';

/** A list page as the app lays it out: app header, title, filters, the table, then pagination. */
function ListPage({ rows }: { rows: number }) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-background">
      <header className="h-16 border-b bg-card" />
      <main className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6 lg:p-8">
        <div className="space-y-4 rounded-lg border bg-card p-6">
          <h1 className="text-2xl font-bold">Liste des projets ({rows})</h1>
          <div className="h-20 rounded-md border bg-muted/40" aria-hidden="true" />
          <Table fitScreen containerClassName="table-fit-screen rounded-md border" scrollLabel="Liste des projets">
            <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_hsl(var(--border))]">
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
          "`<Table fitScreen>` descend jusqu'au bas de la fenêtre en gardant la pagination visible, et ne défile à l'intérieur que si les lignes ne tiennent pas. Minimum 24 rem.",
      },
    },
  },
  args: { rows: 50 },
} satisfies Meta<typeof ListPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ManyRows: Story = {};
export const FewRows: Story = { args: { rows: 4 } };
