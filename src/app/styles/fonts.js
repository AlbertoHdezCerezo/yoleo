// Bundled fonts (Fontsource): shipped with the extension, no runtime
// requests to Google Fonts. Both are OFL 1.1 variable fonts, Latin
// subset only (see fonts.css). Imported from JS (not from yoleo.css) so
// each bundler (Rspack for the extension, Vite for Storybook) resolves
// the woff2 URLs itself: Tailwind's CSS import inlining does not
// rebase them.
import './fonts.css'
