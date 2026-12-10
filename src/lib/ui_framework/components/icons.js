/**
 * YoLeo's icon set: icon name → the SVG markup inside a 16×16 `<svg>`, which
 * the Icon component draws. Names are kebab-case and describe the shape, not
 * one use (`retry`, not `send-again`), so one icon serves every place that
 * means the same.
 *
 * Drawing rules, for icons added later:
 * - 16×16 viewBox; everything drawn stays inside the 12px live area (2 to
 *   14), counting square caps and mitre tips;
 * - the same keylines for the same kind of shape: circles r 5.25 centred on
 *   8,8; squares 9.5 (3.25 to 12.75); portrait shapes 8.5 × 10.5 (file,
 *   tablet); landscape shapes 10.5 × 8.5 (folder);
 * - stroke only, 1.5px, square caps, mitred joins; no fills, no rounded joins
 *   (the Icon component sets the stroke, so the markup never does);
 * - one arrowhead: a right angle with 3.5px legs, its tip at the end of the
 *   shaft; chevrons use the same angle and legs;
 * - centred optically: a shape is centred by its visible edges (tips and
 *   caps included), not by its points;
 * - one meaning per shape: a new meaning gets a new icon, never an existing
 *   one recoloured.
 *
 * The markup is ours, never user input: the Icon component renders it as
 * markup, which the name rule limits to this set.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const icons = Object.freeze({
  alert: '<path d="M8 3.5L13 12.5H3Z M8 6.75V9.25 M8 11V11.25"></path>',
  'arrow-right': '<path d="M3 8H12.5 M9 4.5L12.5 8L9 11.5"></path>',
  bell: '<path d="M4.25 10.25V6.75a3.75 3.75 0 0 1 7.5 0V10.25L13.25 11.75H2.75Z M6.75 13.75H9.25"></path>',
  browser: '<path d="M2.75 3.75H13.25V12.25H2.75Z M2.75 6.25H13.25"></path>',
  check: '<path d="M3 8.25L6.5 11.75L13 5.25"></path>',
  'chevron-down': '<path d="M4.5 6.25L8 9.75L11.5 6.25"></path>',
  'chevron-left': '<path d="M9.75 4.5L6.25 8L9.75 11.5"></path>',
  'chevron-right': '<path d="M6.25 4.5L9.75 8L6.25 11.5"></path>',
  'chevron-up': '<path d="M4.5 9.75L8 6.25L11.5 9.75"></path>',
  clock: '<path d="M8 2.75a5.25 5.25 0 1 0 0 10.5a5.25 5.25 0 1 0 0-10.5 M8 4.75V8H10.75"></path>',
  'cloud-off': '<path d="M4.5 11.75H11a2.75 2.75 0 0 0 .4-5.47A3.75 3.75 0 0 0 4.3 7.2A2.3 2.3 0 0 0 4.5 11.75Z M2.75 2.75L13.25 13.25"></path>',
  download: '<path d="M8 2.75V10.25 M4.5 6.75L8 10.25L11.5 6.75 M2.75 13.25H13.25"></path>',
  'download-tray': '<path d="M8 2.75V9.5 M4.5 6L8 9.5L11.5 6 M2.75 10.25V13.25H13.25V10.25"></path>',
  external: '<path d="M11.25 9.25V12.75H3.25V4.75H6.75 M9.25 3.25H12.75V6.75 M12.75 3.25L7.75 8.25"></path>',
  'eye-off': '<path d="M2.25 8S4.25 4 8 4 13.75 8 13.75 8 11.75 12 8 12 2.25 8 2.25 8Z M3.25 12.75L12.75 3.25"></path>',
  file: '<path d="M3.75 2.75H9.25L12.25 5.75V13.25H3.75Z M9.25 2.75V5.75H12.25"></path>',
  filter: '<path d="M2.75 3.25H13.25L9.25 8.25V12L6.75 13.25V8.25Z"></path>',
  folder: '<path d="M2.75 3.75H6.5L8 5.25H13.25V12.25H2.75Z"></path>',
  'folder-move': '<path d="M2.75 3.75H6.5L8 5.25H13.25V12.25H2.75Z M5.25 8.75H10.25 M8.25 6.75L10.25 8.75L8.25 10.75"></path>',
  globe: '<path d="M8 2.75a5.25 5.25 0 1 0 0 10.5a5.25 5.25 0 1 0 0-10.5 M2.75 8H13.25 M8 2.75C9.75 4.25 10.5 6 10.5 8S9.75 11.75 8 13.25 M8 2.75C6.25 4.25 5.5 6 5.5 8S6.25 11.75 8 13.25"></path>',
  hourglass: '<path d="M4.25 2.75H11.75L4.25 13.25H11.75Z"></path>',
  info: '<path d="M8 2.75a5.25 5.25 0 1 0 0 10.5a5.25 5.25 0 1 0 0-10.5 M8 7.25V11 M8 5V5.25"></path>',
  link: '<path d="M6.75 9.25L9.25 6.75 M7.25 4.75L8.5 3.5a2.475 2.475 0 0 1 3.5 3.5L10.75 8.25 M8.75 11.25L7.5 12.5a2.475 2.475 0 0 1-3.5-3.5L5.25 7.75"></path>',
  list: '<path d="M2.75 4.25H3 M2.75 8H3 M2.75 11.75H3 M6 4.25H13.25 M6 8H13.25 M6 11.75H13.25"></path>',
  menu: '<path d="M2.75 4.25H13.25 M2.75 8H13.25 M2.75 11.75H13.25"></path>',
  more: '<path d="M3.25 8H3.5 M7.875 8H8.125 M12.5 8H12.75"></path>',
  'no-access': '<path d="M3.25 3.25H12.75V12.75H3.25Z M3.25 12.75L12.75 3.25"></path>',
  pause: '<path d="M5.75 3.25V12.75 M10.25 3.25V12.75"></path>',
  pencil: '<path d="M2.75 13.25L3.5 10L10.25 3.25L12.75 5.75L6 12.5Z M8.75 4.75L11.25 7.25"></path>',
  person: '<path d="M8 7.75a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z M3 13.25C3.5 10.75 5.5 9.5 8 9.5S12.5 10.75 13 13.25"></path>',
  play: '<path d="M5.25 3.5L12.5 8L5.25 12.5Z"></path>',
  plus: '<path d="M8 3.25V12.75 M3.25 8H12.75"></path>',
  pulse: '<path d="M2.75 8H5.5L7 4.75L9.25 11.25L10.75 8H13.25"></path>',
  question: '<path d="M8 2.75a5.25 5.25 0 1 0 0 10.5a5.25 5.25 0 1 0 0-10.5 M6.25 6.5a1.75 1.75 0 1 1 2.5 1.58C8.25 8.32 8 8.68 8 9.25V9.5 M8 11.25V11.5"></path>',
  retry: '<path d="M13.25 8A5.25 5.25 0 1 1 12.55 5.375 M12.55 2.375V5.375H9.55"></path>',
  search: '<path d="M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z M10.25 10.25L13.25 13.25"></path>',
  sliders: '<path d="M2.75 4.25H13.25 M2.75 8H13.25 M2.75 11.75H13.25 M5.25 2.75V5.75 M10.75 6.5V9.5 M7 10.25V13.25"></path>',
  square: '<path d="M3.25 3.25H12.75V12.75H3.25Z"></path>',
  star: '<path d="M8.00 3.35L9.23 6.65L12.76 6.80L10.00 9.00L10.94 12.40L8.00 10.45L5.06 12.40L6.00 9.00L3.24 6.80L6.77 6.65Z"></path>',
  tablet: '<path d="M3.75 2.75H12.25V13.25H3.75Z M6.75 11H9.25"></path>',
  tag: '<path d="M13 3.75H7.5L3.25 8L7.5 12.25H13Z M6.5 8H6.75"></path>',
  text: '<path d="M2.75 4.25H13.25 M2.75 8H13.25 M2.75 11.75H9.75"></path>',
  trash: '<path d="M2.75 4.75H13.25 M6.25 4.75V3H9.75V4.75 M4.25 4.75L5 13.25H11L11.75 4.75"></path>',
  upload: '<path d="M2.75 2.75H13.25 M8 13.25V5.75 M4.5 9.25L8 5.75L11.5 9.25"></path>',
  x: '<path d="M3.75 3.75L12.25 12.25 M12.25 3.75L3.75 12.25"></path>'
})
