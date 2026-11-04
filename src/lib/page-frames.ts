// Frames of the pages that render their own <main> under the app header, shared with their loading skeletons so the
// placeholder and the page sit in exactly the same box.

// DAO page, in every state (loading, error, content), so nothing jumps when the dossier arrives: 50 px side margins
// from md up (16 px on phones, where 50 would leave too little width), 24 px between sections on phones and 32 px
// from md up.
export const DAO_PAGE_FRAME = 'w-full flex-1 space-y-6 p-4 md:space-y-8 md:px-[50px] md:py-8';

export const NEW_DAO_PAGE_FRAME = 'flex-1 space-y-8 p-4 md:p-8';

// The <main> the other app layouts wrap their pages in
export const APP_MAIN_FRAME = 'flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-6 lg:p-8';
