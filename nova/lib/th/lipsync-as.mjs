/**
* Assamese lip-sync processor for Nova, built on the Bengali processor
* (same script). Assamese letters: ৰ (ra) -> RR, ৱ (wa) -> U, and স/শ/ষ are
* the velar fricative /x/ -> kk; চ/ছ are /s/ -> SS.
*/
import { LipsyncBnx as LipsyncBn } from './lipsync-bnx.mjs';
class LipsyncAs extends LipsyncBn {
  constructor() {
    super();
    Object.assign(this.consonants, { 'ৰ': 'RR', 'ৱ': 'U', 'স': 'kk', 'শ': 'kk', 'ষ': 'kk', 'চ': 'SS', 'ছ': 'SS' });
  }
}
export { LipsyncAs };
