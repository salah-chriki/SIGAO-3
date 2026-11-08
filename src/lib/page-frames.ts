// Frames of the app pages under the header, shared by the layouts, the pages that render their own <main> and their
// loading skeletons, so every page has the same side margins and a placeholder sits in exactly the page's box.
// (tailwind.config.ts scans src/lib so these class strings are generated.)

// Side gutters that grow with the screen: 16 px on phones, 49 px on tablets, 57 px on laptops, 73 px on wide screens (2036 px and up).
// The header uses the same ones, so the logo lines up with the page content.
export const PAGE_GUTTER = 'px-4 sm:px-[49px] lg:px-[57px] min-[2036px]:px-[73px]';

// Content stops widening at 2036 px and stays centred, so lines and tables don't stretch across a wide monitor.
export const PAGE_WIDTH = 'mx-auto w-full max-w-[2036px]';

// The <main> the app layouts wrap their pages in
export const APP_MAIN_FRAME =
  'mx-auto w-full max-w-[2036px] px-4 sm:px-[49px] lg:px-[57px] min-[2036px]:px-[73px] flex flex-1 flex-col gap-4 py-4 md:gap-8 md:py-6 lg:py-8';

// DAO page, in every state (loading, error, content), so nothing jumps when the dossier arrives: 24 px between
// sections on phones and 32 px from md up.
export const DAO_PAGE_FRAME =
  'mx-auto w-full max-w-[2036px] px-4 sm:px-[49px] lg:px-[57px] min-[2036px]:px-[73px] flex-1 space-y-6 py-4 md:space-y-8 md:py-8';

export const NEW_DAO_PAGE_FRAME =
  'mx-auto w-full max-w-[2036px] px-4 sm:px-[49px] lg:px-[57px] min-[2036px]:px-[73px] flex-1 space-y-8 py-4 md:py-8';

// Profile: the same gutters, its card centred in the remaining height
export const PROFILE_MAIN_FRAME =
  'mx-auto w-full max-w-[2036px] px-4 sm:px-[49px] lg:px-[57px] min-[2036px]:px-[73px] flex flex-1 items-center justify-center py-4 md:py-6 lg:py-8';
