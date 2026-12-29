// Frames of the app pages under the header, shared by the layouts, the pages that render their own <main> and their
// loading skeletons, so every page has the same side margins and a placeholder sits in exactly the page's box.
// (tailwind.config.ts scans src/lib so these class strings are generated.)
//
// Spacing scale (4 px grid), used the same way on every page:
//   page gutters   16 / 40 / 48 / 60 px (PAGE_GUTTER)
//   page sections  16 px on phones, 24 px from md (PAGE_STACK, the gap of the app <main>)
//   cards          16 px inset on phones, 24 px from sm (Card parts); 16 px between fields or blocks inside a card,
//                  24 px between groups of fields
//   title → subtitle 4 px; heading → its content 8–12 px; label → field 8 px (FormField); icon → label 8 px (Button gap)

// Side gutters that grow with the screen: 16 px on phones, 40 px on tablets, 48 px on laptops, 60 px on wide screens (2036 px and up, the 3xl screen).
// The header uses the same ones, so the logo lines up with the page content.
export const PAGE_GUTTER = 'px-4 sm:px-10 lg:px-12 3xl:px-15';

// Content stops widening at 2036 px and stays centred, so lines and tables don't stretch across a wide monitor.
export const PAGE_WIDTH = 'mx-auto w-full max-w-page';

// Vertical rhythm between a page's sections (header → filters → table, or card → card): 16 px on phones, 24 px from md.
// Every page root uses it, so moving from one page to the next never changes the distance under the title.
export const PAGE_STACK = 'space-y-4 md:space-y-6';

// The <main> the app layouts wrap their pages in: 16 px above the title on phones, 24 px from md;
// its direct children (e.g. the reports tabs and the report) are spaced like page sections.
export const APP_MAIN_FRAME =
  'mx-auto w-full max-w-page px-4 sm:px-10 lg:px-12 3xl:px-15 flex flex-1 flex-col gap-4 py-4 md:gap-6 md:py-6';

// DAO pages (dossier and creation), in every state (loading, error, content), so nothing jumps when the dossier
// arrives: same top padding and section rhythm as APP_MAIN_FRAME.
export const DAO_PAGE_FRAME =
  'mx-auto w-full max-w-page px-4 sm:px-10 lg:px-12 3xl:px-15 flex-1 space-y-4 py-4 md:space-y-6 md:py-6';

export const NEW_DAO_PAGE_FRAME = DAO_PAGE_FRAME;

// The dashboard's priority alerts and their placeholder: four in a row, two on a tablet, a sideways strip on a phone
// (it runs to the screen's edges, so the cut card shows there is more).
export const ALERT_STRIP =
  'relative flex gap-2 overflow-x-auto max-sm:-mx-4 max-sm:px-4 sm:grid sm:grid-cols-2 sm:overflow-visible xl:grid-cols-4';
export const ALERT_STRIP_ITEM = 'max-sm:w-72 max-sm:shrink-0';

// The alert centre's five kinds of alert and their placeholder: five in a row, 3 + 2 on a tablet, 2 + 2 + 1 on a phone,
// every row filled to the same edges.
export const ALERT_TILES = 'grid grid-cols-2 gap-2 md:grid-cols-6 md:gap-3 xl:grid-cols-5';
export const ALERT_TILE =
  'max-md:last:col-span-2 md:col-span-2 md:[&:nth-child(n+4)]:col-span-3 xl:col-span-1 xl:[&:nth-child(n+4)]:col-span-1';

// The fields of a list's filters (FilterBar) and their placeholder: equal columns, so the fields of every row share the
// same edges and « Toutes les directions » is never cut.
export const FILTER_GRID = 'grid gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-5';

// Keep labels and counts readable when there is too little room for one row.
export const DAO_TAB_COLUMNS: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-2 min-[420px]:grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-4',
  5: 'grid-cols-2 min-[420px]:grid-cols-3 md:grid-cols-5',
  6: 'grid-cols-2 min-[420px]:grid-cols-3 lg:grid-cols-6',
};
