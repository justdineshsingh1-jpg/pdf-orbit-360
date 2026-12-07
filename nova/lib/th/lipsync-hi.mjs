/**
* Hindi (Devanagari) lip-sync processor for Nova.
* Devanagari and Bengali Unicode blocks are parallel (offset 0x80), so the
* text is mapped letter-by-letter onto Bengali code points and the rule-based
* Bengali processor does the rest, with Hindi-specific viseme tweaks:
* inherent vowel /ə/ -> aa, स -> SS, व -> FF, फ़/ज़ handled, ऑ -> O.
*/
import { LipsyncBnx as LipsyncBn } from './lipsync-bnx.mjs';
class LipsyncHi extends LipsyncBn {
  constructor() {
    super();
    this.vowels['অ'] = ['aa']; this.inh = 'aa'; this.anus = 'nn';
    this.vowels['ঐ'] = ['E']; this.vowels['ঔ'] = ['O']; this.vowelSigns['ৈ'] = ['E']; this.vowelSigns['ৌ'] = ['O'];
    Object.assign(this.consonants, { 'স': 'SS', 'ফ': 'PP', 'ৱ': 'FF', 'য': 'I', 'ল': 'nn' });
    this.hiDigits = '०१२३४५६७८९';
  }
  toBn(s) {
    let o = '';
    s = s.normalize('NFC').replace(/्य/g, 'िय़');
    for (const ch of s) {
      const c = ch.codePointAt(0);
      if (ch === 'व') o += 'ৱ';
      else if (ch === 'ऑ') o += 'ও';
      else if (ch === 'ॉ') o += 'ো';
      else if (ch === 'ॅ') o += 'ে';
      else if (ch === 'ऍ') o += 'এ';
      else if (c >= 0x0966 && c <= 0x096F) o += String(c - 0x0966);
      else if (ch === '।' || ch === '॥') o += '.';
      else if (c >= 0x0900 && c <= 0x097F) o += String.fromCodePoint(c + 0x80);
      else o += ch;
    }
    return o;
  }
  preProcessText(s) { return super.preProcessText(this.toBn(s)); }
  wordsToVisemes(w) { const r = super.wordsToVisemes(this.toBn(w)); r.words = w; return r; }
}
export { LipsyncHi };
