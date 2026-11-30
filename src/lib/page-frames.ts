// Frames of the app pages under the header, shared by the layouts, the pages that render their own <main> and their
// loading skeletons, so every page has the same side margins and a placeholder sits in exactly the page's box.
// (tailwind.config.ts scans src/lib so these class strings are generated.)
//
// Spacing scale (4 px grid), used the same way on every page:
//   page gutters   16 / 48 / 56 / 72 px (PAGE_GUTTER)
//   page sections  24 px on phones, 32 px from md (PAGE_STACK, the gap of the app <main>)
//   cards          16 px inset on phones, 24 px from sm (Card parts); 16 px between fields or blocks inside a card,
//                  24 px between groups of fields
//   heading → its content 8–12 px; label → field 8 px (FormField); icon → label 8 px (Button gap)

// Side gutters that grow with the screen: 16 px on phones, 48 px on tablets, 56 px on laptops, 72 px on wide screens (2036 px and up, the 3xl screen).
// The header uses the same ones, so the logo lines up with the page content.
export const PAGE_GUTTER = 'px-4 sm:px-12 lg:px-14 3xl:px-18';

// Content stops widening at 2036 px and stays centred, so lines and tables don't stretch across a wide monitor.
export const PAGE_WIDTH = 'mx-auto w-full max-w-page';

// Vertical rhythm between a page's sections (header → filters → table, or card → card): 24 px on phones, 32 px from md.
// Every page root uses it, so moving from one page to the next never changes the distance under the title.
export const PAGE_STACK = 'space-y-6 md:space-y-8';

// The <main> the app layouts wrap their pages in: 16 px above the title on phones, 24 px from md, 32 px from lg;
// its direct children (e.g. the reports tabs and the report) are spaced like page sections.
export const APP_MAIN_FRAME =
  'mx-auto w-full max-w-page px-4 sm:px-12 lg:px-14 3xl:px-18 flex flex-1 flex-col gap-6 py-4 md:gap-8 md:py-6 lg:py-8';

// DAO pages (dossier and creation), in every state (loading, error, content), so nothing jumps when the dossier
// arrives: same top padding and section rhythm as APP_MAIN_FRAME.
export const DAO_PAGE_FRAME =
  'mx-auto w-full max-w-page px-4 sm:px-12 lg:px-14 3xl:px-18 flex-1 space-y-6 py-4 md:space-y-8 md:py-6 lg:py-8';

export const NEW_DAO_PAGE_FRAME = DAO_PAGE_FRAME;

// Keep labels and counts readable when there is too little room for one row.
export const DAO_TAB_COLUMNS: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-2 min-[420px]:grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-4',
  5: 'grid-cols-2 min-[420px]:grid-cols-3 md:grid-cols-5',
  6: 'grid-cols-2 min-[420px]:grid-cols-3 lg:grid-cols-6',
};
