// The files the scenarios download to the cloud, made for the recordings:
// the same bytes in the recorder and in the specs, so a replayed upload
// sends the size the recording holds. No Node API: they are built in the
// browser too.

/** A one-page PDF reading "YoLeo test PDF": `golden/internal_api/test_document.pdf`. */
const PDF_TEXT = '%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n4 0 obj\n<< /Length 45 >>\nstream\nBT /F1 24 Tf 72 760 Td (YoLeo test PDF) Tj ET\nendstream\nendobj\n5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\nxref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \n0000000336 00000 n \ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n406\n%%EOF\n'

/** A minimal EPUB 3 ("Recorded EPUB": a package, a table of contents and one page), as base64. */
const EPUB_BASE64 = 'UEsDBBQAAAAAAAAAhV1vYassFAAAABQAAAAIAAAAbWltZXR5cGVhcHBsaWNhdGlvbi9lcHViK3ppcFBLAwQUAAAACAAAAIVdUNQe2o0AAADUAAAAFgAAAE1FVEEtSU5GL2NvbnRhaW5lci54bWxVjUEOwiAQRa9CZmtadEsKPctIp0oKMwSo0dtLXFTd/eS/vDfNzxTVg0oNwhYu4xlmN3nhhoGp/D+qs1wt7IWNYA3VMCaqpnkjmXgRvyfiZj6YOSTgpiLS1hCpfqda9xiHjO1u4SqyjZJXUImWgEN7ZbKAOcfgsfW+Frrm2mm/4Y1OPQDaTfpHq4+cewNQSwMEFAAAAAgAAACFXQF2dj44AQAAPwIAAAgAAABib29rLm9wZo2ST0vEMBDFv0rIVdq0FRVK2wXBu4hevMVmujuYf6bT3e63N03rrt6EQCaZ9368CWl2s9HsCGFEZ1te5gXfdY2X/afcA4s9O7b8QORrIU6nU47KD7kLe1EVxYNwfuBX8200s8ni1wQZKrCEA0JoOSreNQZIKklyZdaqv2D9FHRCql6ABhONoyjzUkSX6usriaFaYWenwWUBehcUqAz89NGIP9LkJCQN3csmY0/Pb49Jtt4vCi3tfoqDdmBT53JOcZkPzkOgc8tVTxDMWBunFn7MUBXVfVZWWXH3WhR1Wu+NWGzdui3DRo60OMBIXYMEJk1g5ZGzQ4Ahlfl8IKM5M6BQZnT20HLpvcZeUnxVkdo38yLZ4iCMK0T8ghLM9ENd6v9jxZL3knL0aGHlRlZEX4hJuLXF9kG6b1BLAwQUAAAACAAAAIVdM6A6K64AAAD1AAAACQAAAG5hdi54aHRtbFWOTQrCMBBGr1JygEyrC2mZRlDci+AB2mZqAzUJ7dif25uYlZuBme99j8Hz9h6zhabZOFuLQubirHDgcAyBnWsxMPsKYF1XuR6lm15QlGUJW2REgiryn/aPNNr3P/aQ5ydwfhZBSo1WyIZHUldnmSzPCGlHSGnr9K7QNksWlRXvnmrBrgt1NyocjcImGybqw5U2lukL9aDOTZp0drs/LwhN8EUUYgeCLcxkhsirL1BLAwQUAAAACAAAAIVd4pJ9XIgAAACnAAAACgAAAHRleHQueGh0bWwljUEOgjAQRa8y6QE6EleYoSQm7lwYjQuXQCdCgh1SJhZub5Ht++/lU718RvhynAcJlSnswdSOes0wD2GuTK86nRBTSjYdrcQ3FmVZ4rI5JqvceEc66Mjuzp1Ezx4ut+eZcIeEu9KKXx1N7sFBoV3hJVcWUIH4r6CBuePQxEEs4ZSzPcDtx/0AUEsBAhQDFAAAAAAAAACFXW9hqywUAAAAFAAAAAgAAAAAAAAAAAAAAIABAAAAAG1pbWV0eXBlUEsBAhQDFAAAAAgAAACFXVDUHtqNAAAA1AAAABYAAAAAAAAAAAAAAIABOgAAAE1FVEEtSU5GL2NvbnRhaW5lci54bWxQSwECFAMUAAAACAAAAIVdAXZ2PjgBAAA/AgAACAAAAAAAAAAAAAAAgAH7AAAAYm9vay5vcGZQSwECFAMUAAAACAAAAIVdM6A6K64AAAD1AAAACQAAAAAAAAAAAAAAgAFZAgAAbmF2LnhodG1sUEsBAhQDFAAAAAgAAACFXeKSfVyIAAAApwAAAAoAAAAAAAAAAAAAAIABLgMAAHRleHQueGh0bWxQSwUGAAAAAAUABQAfAQAA3gMAAAAA'

const bytesOf = (base64) => Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))

/**
 * @typedef {object} ScenarioFiles
 * @property {File} pdf a PDF (`application/pdf`)
 * @property {File} epub an EPUB (`application/epub+zip`)
 */

/**
 * The files the scenarios download, new each time.
 *
 * @returns {ScenarioFiles}
 */
export function scenarioFiles () {
  return {
    pdf: new File([PDF_TEXT], 'recorded.pdf', { type: 'application/pdf' }),
    epub: new File([bytesOf(EPUB_BASE64)], 'recorded.epub', { type: 'application/epub+zip' })
  }
}
