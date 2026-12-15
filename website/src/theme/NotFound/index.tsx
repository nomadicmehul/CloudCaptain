/**
 * Swizzled @theme/NotFound — renders the custom CloudCaptain 404 page for
 * Docusaurus's client-side catch-all route (`*`).
 *
 * Why this exists: `src/pages/404.tsx` only registers the literal `/404`
 * route. In production that file is prerendered to `build/404.html` and
 * static hosts serve it for unknown URLs, so it already works there.
 * But the dev server (`npm start`) and client-side navigation fall
 * through to the catch-all route, which loads `@theme/NotFound` — by
 * default theme-classic's generic "Page Not Found" page. Swizzling this
 * component to render the same custom page makes the design appear in
 * every context, with a single source of truth in `src/pages/404.tsx`
 * (styles live in `src/pages/404.module.css`; no inline styles).
 */
import type {JSX} from 'react';
import React from 'react';
import CustomNotFound from '@site/src/pages/404';

export default function NotFound(): JSX.Element {
  return <CustomNotFound />;
}
