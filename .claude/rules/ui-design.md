---
paths:
  - "src/**/*.tsx"
  - "src/**/*.css"
  - "src/lib/page-frames.ts"
  - "tailwind.config.ts"
---

# UI design guidelines

These say what good looks like. The exact values (radius, spacing, type, colour, shadow) are in
`src/docs/design-system/Tokens.mdx`: use those tokens, never one-off values.

## 1. Corner radius and shapes

1. Use different corner radii for components of different sizes.
2. Adjust inner corner radii based on the outer corner radius and the spacing between them.
3. Don't make all buttons and tags pill-shaped.
4. Keep the corner radius consistent for components of the same type.

## 2. Spacing and white space

5. Prioritize these pixel spacings: 4, 8, 12, 16, 24, 32, 48 (Tailwind steps `1, 2, 3, 4, 6, 8, 12`).
6. Spacing within a group should be smaller than spacing between groups.
7. Text must not sit flush against card edges.
8. Avoid large areas of pointless white space.

## 3. Alignment and layout

9. Strictly align headings, body text, icons and buttons.
10. Standardize icon size, stroke weight and text spacing.
11. Use indentation to distinguish menu levels.
12. Don't make all content into cards of the same size.

## 4. Typography and information hierarchy

13. Every section needs a clear visual focal point.
14. Avoid bolding all text at once.
15. Secondary text should be de-emphasized but still clearly readable.
16. Highlight key numbers and align numbers consistently.

## 5. Color and decoration

17. Don't default to blue-purple gradients and glow effects.
18. Don't give every icon a colored background.
19. Reduce nested cards and redundant borders.
20. Keep shadows soft and natural; avoid heavy shadows.
21. Don't rely on color alone to distinguish different states.

## 6. Product identity

22. Avoid cookie-cutter homepage design templates.
23. Choose a design style based on the product's purpose.
24. Use real content; don't make up data and features.
25. Keep the brand, typography and interaction style consistent.

## Before delivery

Checking the code is not enough to call UI work done:

1. Open the changed screens in a browser and take actual screenshots at computer, tablet and phone sizes
   (for example 1440, 768 and 375 px wide).
2. Check each of these on the screenshots: corner radius, spacing, alignment, visual focal points, decoration,
   information density, color, multi-screen adaptation, product identity.
3. Fix any issue found, then take new screenshots and check again.
4. Report what was checked and at which sizes. If a screen could not be opened, say so.
