import { unsupportedFormatOf } from '../../../src/lib/files/signatures.js'

const encoder = new TextEncoder()
const text = (value) => encoder.encode(value)
const concat = (...parts) => Uint8Array.from(parts.flatMap((part) => [...part]))

describe('unsupportedFormatOf', () => {
  test.each([
    ['an HTML page with a doctype', text('<!DOCTYPE html>\n<html></html>'), 'html'],
    ['an HTML page starting with <html>, in capitals', text('<HTML><BODY></BODY></HTML>'), 'html'],
    ['an HTML page after whitespace and a byte-order mark', text('﻿ \n\t<!doctype html>'), 'html'],
    ['a ZIP', text('PK\x03\x04\x14\x00'), 'zip'],
    ['an empty ZIP', text('PK\x05\x06'), 'zip'],
    ['a PNG', Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00), 'png'],
    ['a JPEG', Uint8Array.of(0xff, 0xd8, 0xff, 0xe0), 'jpeg'],
    ['a GIF87a', text('GIF87a'), 'gif'],
    ['a GIF89a', text('GIF89a'), 'gif'],
    ['a MOBI book', concat(new Uint8Array(60), text('BOOKMOBI')), 'mobi'],
    ['an old Word document', Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00), 'doc'],
    ['an RTF document', text('{\\rtf1\\ansi'), 'rtf'],
    ['a file with no bytes', new Uint8Array(0), 'empty'],
    ['plain text', text('Just a few words.'), 'unknown'],
    ['a page that only mentions HTML', text('About <html> tags'), 'unknown']
  ])('names %s', (_, head, format) => {
    expect(unsupportedFormatOf(head)).toBe(format)
  })
})
