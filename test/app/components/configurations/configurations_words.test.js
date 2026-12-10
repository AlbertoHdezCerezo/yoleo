import { BATCH_WORDS, CONFIRMATION_WORDS, SECTION_WORDS, SITE_HAS_ONE, TOAST_WORDS } from '../../../../src/app/components/configurations/configurations_words.js'

// The words are the module's output: the specs read them as the user does.

describe('SECTION_WORDS', () => {
  describe('.sitesCount', () => {
    test('counts one site, or several', () => {
      expect(SECTION_WORDS.sitesCount(1, 1)).toBe('1 site')
      expect(SECTION_WORDS.sitesCount(4, 4)).toBe('4 sites')
    })

    test('while a search leaves some out, says how many of how many', () => {
      expect(SECTION_WORDS.sitesCount(1, 4)).toBe('1 of 4 sites')
    })
  })

  describe('.sitesCounter', () => {
    test('counts one site, or several', () => {
      expect(SECTION_WORDS.sitesCounter(1)).toBe('1 site')
      expect(SECTION_WORDS.sitesCounter(0)).toBe('0 sites')
    })
  })
})

describe('SITE_HAS_ONE', () => {
  test('names the site', () => {
    expect(SITE_HAS_ONE('arxiv.org')).toBe('arxiv.org already has a configuration.')
  })
})

describe('TOAST_WORDS', () => {
  describe('.saved', () => {
    test('names the site, or none for the default', () => {
      expect(TOAST_WORDS.saved('arxiv.org')).toBe('Saved. New downloads from arxiv.org use it.')
      expect(TOAST_WORDS.saved(null)).toBe('Saved. New downloads use it.')
    })
  })
})

describe('CONFIRMATION_WORDS', () => {
  describe('.several', () => {
    test('counts the sites and names each', () => {
      const words = CONFIRMATION_WORDS.several(['arxiv.org', 'gutenberg.org'])

      expect(words.heading).toBe('Delete 2 site configurations?')
      expect(words.subtitle).toContain('arxiv.org, gutenberg.org')
      expect(words.confirmButton).toBe('Delete 2')
    })
  })
})

describe('BATCH_WORDS', () => {
  describe('.title', () => {
    test('says every site was deleted, or how many of them', () => {
      expect(BATCH_WORDS.title(1, 1)).toBe('Deleted 1 site configuration.')
      expect(BATCH_WORDS.title(1, 2)).toBe('Deleted 1 of 2 site configurations.')
    })
  })

  describe('.alreadyDeleted', () => {
    test('names the site', () => {
      expect(BATCH_WORDS.alreadyDeleted('arxiv.org')).toBe('arxiv.org: it was already deleted')
    })
  })
})
