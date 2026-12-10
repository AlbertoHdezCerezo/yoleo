/**
 * The tags a Bitácora post can carry: the only ones the build accepts, so a
 * mistyped tag in a post's header fails it. A post names a tag by its `id`;
 * its page is at `bitacora/tags/<id>/`.
 *
 * @type {ReadonlyArray<{ id: string, name: string }>}
 */
export const TAGS = Object.freeze([
  { id: 'story', name: 'Story' },
  { id: 'how-it-works', name: 'How it works' },
  { id: 'remarkable-cloud', name: 'reMarkable cloud' },
  { id: 'privacy', name: 'Privacy' }
])
