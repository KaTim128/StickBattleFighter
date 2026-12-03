import { describe, expect, it } from 'vitest';
import {
  fieldKindOf,
  keypadWanted,
  numberAdd,
  numberCommit,
  numberFinal,
  pasteAt,
  pasteInto,
} from '../../../src/interface/field-keypad';

/** The in-game keypad for typed fields (owner, 03/12/2026): which fields get it, when it is used, and the number pad's rules. */
describe('field keypad: which fields need it', () => {
  it('text, password and search boxes get the text keypad; a text area gets the long one; numbers get the number pad', () => {
    expect(fieldKindOf('input', 'text')).toBe('text');
    expect(fieldKindOf('INPUT', '')).toBe('text');
    expect(fieldKindOf('input', 'password')).toBe('text');
    expect(fieldKindOf('input', 'search')).toBe('text');
    expect(fieldKindOf('textarea', '')).toBe('longtext');
    expect(fieldKindOf('input', 'number')).toBe('number');
    expect(fieldKindOf('input', 'text', 'number')).toBe('number');
  });
  it('checkboxes, sliders, colours, buttons and dropdowns never get it, and a field can opt out', () => {
    for (const type of ['checkbox', 'radio', 'range', 'color', 'file', 'button', 'submit', 'date'])
      expect(fieldKindOf('input', type)).toBeNull();
    expect(fieldKindOf('select', '')).toBeNull();
    expect(fieldKindOf('input', 'text', 'off')).toBeNull();
  });
});

describe('field keypad: when it is used', () => {
  it('on touch devices, with ?keypad=1, and not in an automated browser unless asked', () => {
    expect(keypadWanted('', true, false)).toBe(true);
    expect(keypadWanted('', false, false)).toBe(false);
    expect(keypadWanted('?mute&keypad=1', false, false)).toBe(true);
    expect(keypadWanted('?keypad=1', false, true)).toBe(true);
    expect(keypadWanted('', true, true)).toBe(false);
    expect(keypadWanted('?keypad=10', false, false)).toBe(false);
  });
});

describe('field keypad: number pad', () => {
  const type = (keys: string) => [...keys].reduce(numberAdd, '');
  it('digits, one decimal point, a sign that flips, no leading zeros', () => {
    expect(type('125')).toBe('125');
    expect(type('1.5.2')).toBe('1.52');
    expect(type('.5')).toBe('0.5');
    expect(type('007')).toBe('7');
    expect(numberAdd('5', '-')).toBe('-5');
    expect(numberAdd('-5', '-')).toBe('5');
    expect(numberAdd('', '-')).toBe('-');
    expect(numberAdd('-', '.')).toBe('-0.');
    expect(numberAdd('1', 'x')).toBe('1');
  });
  it('stops at twelve digits', () => {
    expect(type('1234567890123456')).toHaveLength(12);
  });
  it('gives the field only whole numbers while typing, and cleans up at the end', () => {
    expect(numberCommit('')).toBe('');
    expect(numberCommit('1.')).toBeNull();
    expect(numberCommit('-')).toBeNull();
    expect(numberCommit('-0.5')).toBe('-0.5');
    expect(numberFinal('1.')).toBe('1');
    expect(numberFinal('-')).toBe('');
    expect(numberFinal('2.50')).toBe('2.50');
  });
});

describe('field keypad: paste', () => {
  it('numbers go through the number pad rules', () => {
    expect(pasteInto('number', '', '12.5')).toBe('12.5');
    expect(pasteInto('number', '3', ' 4x5 ')).toBe('345');
    expect(pasteInto('number', '', '-2')).toBe('-2');
  });
  it('single-line text loses line breaks and is cut to the field limit; text areas keep their lines', () => {
    expect(pasteInto('text', 'ab', 'cd\nef')).toBe('abcd ef');
    expect(pasteInto('text', 'ab', 'cdefgh', 5)).toBe('abcde');
    expect(pasteInto('longtext', 'a', 'b\r\nc')).toBe('ab\nc');
    expect(pasteInto('text', '', 'a\u0000b')).toBe('ab');
  });
});

describe('field keypad: paste at the caret', () => {
  it('inserts where the caret is and moves the caret past the pasted text', () => {
    expect(pasteAt('text', 'abef', 'cd', -1, 2)).toEqual({ text: 'abcdef', caret: 4 });
    expect(pasteAt('text', 'abef', 'cd')).toEqual({ text: 'abefcd', caret: 6 });
    expect(pasteAt('text', 'abef', 'cd', -1, 99)).toEqual({ text: 'abefcd', caret: 6 });
    expect(pasteAt('text', 'abef', 'cdxyz', 6, 2)).toEqual({ text: 'abcdef', caret: 4 });
    expect(pasteAt('text', 'a😀b', 'X', -1, 2)).toEqual({ text: 'a😀Xb', caret: 3 });
  });
});
