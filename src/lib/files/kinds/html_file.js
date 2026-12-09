import { BaseFile } from '../base_file.js'

/** How many of the first bytes are read as text to find an HTML page's start. */
const HTML_WINDOW = 512

const HTML_STARTS = ['<!doctype html', '<html']

/** A web page, often a sign-in page the site answered with instead of the file: YoLeo cannot send it. */
export class HtmlFile extends BaseFile {
  static {
    this.format('html')
  }

  /**
   * Whether the file is an HTML page: `<!DOCTYPE html` or `<html`, in any
   * case, after whitespace or a byte-order mark (which the decoder drops).
   *
   * @param {import('../file_head.js').FileHead} head the file's first bytes
   * @returns {boolean}
   */
  static matches (head) {
    const text = head.text({ within: HTML_WINDOW }).trimStart().toLowerCase()
    return HTML_STARTS.some(start => text.startsWith(start))
  }
}
