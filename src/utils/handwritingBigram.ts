/**
 * Tiny offline English character transition (bigram + trigram) probability tie-breaker.
 *
 * STRICT POLICY:
 *   - ZERO dictionary word list.
 *   - NEVER replaces written text with pre-existing English words.
 *   - ONLY applies a tiny bounded log-odds tie-breaker (±0.045 max) in Viterbi beam search
 *     when two visual readings are nearly tied (e.g., "qu" vs "qv", "th" vs "lh", "rn" vs "m").
 */

const COMMON_BIGRAMS = new Set([
  'th', 'he', 'in', 'er', 'an', 're', 'on', 'at', 'en', 'nd', 'ti', 'es', 'or', 'te', 'of', 'ed',
  'is', 'it', 'al', 'ar', 'st', 'to', 'nt', 'ng', 'se', 'ha', 'as', 'ou', 'io', 'le', 've', 'co',
  'me', 'de', 'hi', 'ri', 'ro', 'ic', 'ne', 'ea', 'ra', 'ce', 'li', 'ch', 'll', 'be', 'ma', 'si',
  'om', 'ur', 'ca', 'el', 'ta', 'la', 'ns', 'di', 'fo', 'ho', 'pe', 'ec', 'pr', 'no', 'ct', 'us',
  'ac', 'ot', 'il', 'tr', 'ly', 'nc', 'et', 'ut', 'ss', 'so', 'rs', 'un', 'lo', 'wa', 'ge', 'ie',
  'wh', 'ee', 'wi', 'em', 'ad', 'ol', 'rt', 'po', 'we', 'na', 'ul', 'ni', 'ts', 'mo', 'ow', 'pa',
  'im', 'mi', 'ai', 'sh', 'ir', 'su', 'id', 'os', 'iv', 'ia', 'am', 'fi', 'ci', 'vi', 'pl', 'ig',
  'tu', 'ev', 'ld', 'ry', 'mp', 'fe', 'bl', 'ab', 'gh', 'ty', 'op', 'wo', 'sa', 'ay', 'ex', 'ke',
  'fr', 'oo', 'av', 'ag', 'if', 'ap', 'gr', 'od', 'bo', 'sp', 'rd', 'do', 'uc', 'bu', 'ei', 'ov',
  'by', 'rm', 'ep', 'tt', 'oc', 'fa', 'ef', 'cu', 'rn', 'sc', 'gi', 'da', 'yo', 'cr', 'cl', 'du',
  'ga', 'qu', 'ue', 'ua', 'ui', 'ck', 'ph', 'wr', 'kn', 'gn', 'ff', 'pp', 'rr', 'nn', 'mm', 'dd',
  'gg', 'cc', 'bb', 'ug', 'up', 'ak', 'aw', 'ew', 'oy', 'ey', 'gu', 'hy', 'my', 'ny', 'py', 'sy',
  'dy', 'fy', 'cy', 'br', 'dr', 'fl', 'gl', 'sl', 'sm', 'sn', 'sw', 'tw', 'sk', 'pt', 'lt', 'lk',
  'lf', 'lp', 'mb', 'mn', 'nk', 'nx', 'xt', 'xp', 'xc', 'eq', 'oa', 'au', 'oi', 'eu', 'ae', 'ip',
  'ob', 'ib', 'ub', 'ok', 'ik', 'uk', 'og', 'eg', 'iz', 'ez', 'az', 'oz', 'ax', 'ix', 'ux',
]);

const VERY_STRONG_BIGRAMS = new Set([
  'qu', 'th', 'he', 'in', 'er', 'an', 're', 'on', 'at', 'en', 'nd', 'ti', 'es', 'or', 'te', 'ed',
  'ing', 'sh', 'ch', 'wh', 'ck', 'ng', 'st', 'nt', 'ar', 'al', 'se', 'ha', 'ou', 'ea', 'io', 'll',
  'ee', 'oo', 'tt', 'ss',
]);

const IMPOSSIBLE_OR_RARE_BIGRAMS = new Set([
  'qx', 'qz', 'qj', 'qk', 'qv', 'qw', 'qb', 'qc', 'qd', 'qf', 'qg', 'qh', 'ql', 'qm', 'qn', 'qp',
  'qr', 'qs', 'qt', 'qy', 'qq', 'jz', 'jx', 'jq', 'jf', 'jg', 'jh', 'jk', 'jl', 'jm', 'jn', 'jp',
  'jr', 'js', 'jt', 'jv', 'jw', 'zx', 'zq', 'zj', 'zv', 'zx', 'bx', 'cx', 'fx', 'gx', 'hx', 'kx',
  'mx', 'px', 'vx', 'wx', 'xx', 'yy', 'vv', 'ww', 'kk', 'hh', 'jj', 'fv', 'gv', 'hv', 'kv', 'mv',
  'pv', 'tv', 'wv', 'xv', 'fq', 'gq', 'hq', 'kq', 'mq', 'pq', 'tq', 'vq', 'wq', 'xq', 'yq', 'dq',
  'bq', 'cq', 'lq', 'rq', 'sq', 'nq', 'pf', 'pg', 'pk', 'pm', 'pv', 'pz', 'fb', 'fc', 'fd', 'fg',
  'fh', 'fk', 'fm', 'fn', 'fp', 'fv', 'fw', 'fx', 'fz', 'vb', 'vc', 'vd', 'vf', 'vg', 'vh', 'vj',
  'vk', 'vl', 'vm', 'vn', 'vp', 'vq', 'vt', 'vw', 'vx', 'vz', 'cb', 'cf', 'cg', 'cj', 'cm', 'cn',
  'cp', 'cs', 'cv', 'cw', 'cx', 'cz', 'bk', 'bm', 'bn', 'bp', 'bq', 'bv', 'bw', 'bx', 'bz', 'dk',
  'dm', 'dp', 'dt', 'dv', 'dx', 'dz', 'gk', 'gm', 'gp', 'gt', 'gv', 'gw', 'gx', 'gz', 'mk', 'mt',
  'mv', 'mw', 'mx', 'mz', 'td', 'tf', 'tg', 'tj', 'tk', 'tp', 'tq', 'tv', 'tx',
]);

const COMMON_TRIGRAMS = new Set([
  'the', 'and', 'ing', 'ion', 'tio', 'ent', 'ati', 'for', 'her', 'ter', 'hat', 'tha', 'ere', 'ate',
  'his', 'con', 'res', 'ver', 'all', 'ons', 'nce', 'men', 'ith', 'ted', 'ers', 'pro', 'thi', 'wit',
  'are', 'ess', 'not', 'ive', 'was', 'ect', 'rea', 'com', 'eve', 'per', 'int', 'est', 'sta', 'cti',
  'ica', 'ist', 'ear', 'ain', 'one', 'our', 'iti', 'rat', 'ble', 'ght', 'igh', 'oug', 'ugh', 'ous',
  'ful', 'ness', 'ment', 'tion', 'sion', 'ture', 'sure', 'ack', 'eck', 'ick', 'ock', 'uck', 'tch',
  'que', 'qui', 'qua', 'quo', 'whi', 'whe', 'wha', 'sho', 'she', 'cha', 'che', 'chi', 'cho', 'str',
  'spr', 'thr', 'pre', 'dis', 'mis', 'sub', 'out', 'ove', 'und', 'fro', 'abo', 'bec', 'hav', 'mor',
]);

const GOOD_WORD_STARTS = new Set([
  'th', 'ch', 'sh', 'wh', 'ph', 'qu', 'st', 'sp', 'sl', 'sm', 'sn', 'sc', 'sk', 'sw', 'tr', 'pr',
  'br', 'cr', 'dr', 'fr', 'gr', 'pl', 'bl', 'cl', 'fl', 'gl', 'wr', 'kn', 'in', 're', 'un', 'de',
  'co', 'ma', 'be', 'al', 'an', 'ar', 'as', 'at', 'en', 'ex', 'ha', 'he', 'hi', 'ho', 'it', 'is',
  'le', 'li', 'lo', 'me', 'mo', 'ne', 'no', 'of', 'on', 'op', 'or', 'ou', 'ov', 'pa', 'pe', 'po',
  'ra', 'ri', 'ro', 'sa', 'se', 'si', 'so', 'su', 'ta', 'te', 'ti', 'to', 'wa', 'we', 'wi', 'wo',
]);

const BAD_WORD_STARTS = new Set([
  'ng', 'nt', 'nd', 'nk', 'rt', 'rd', 'rk', 'rn', 'rm', 'ld', 'lt', 'lk', 'lp', 'lf', 'ck', 'ct',
  'pt', 'xt', 'zz', 'tt', 'ss', 'll', 'rr', 'nn', 'mm', 'ff', 'pp', 'dd', 'gg', 'bb', 'cc', 'ee',
]);

/**
 * Computes a tiny bounded transition tie-breaker score in [-0.045, +0.045] for placing `char`
 * immediately after `prevChar` (and optional `prevPrevChar`). Never alters clearly written text.
 */
export function scoreEnglishCharTransition(
  prevPrevChar: string | null,
  prevChar: string | null,
  char: string,
  isWordStart: boolean
): number {
  const c = char.toLowerCase();
  if (c < 'a' || c > 'z') return 0;

  let adj = 0;

  if (prevChar) {
    const p = prevChar.toLowerCase();
    if (p >= 'a' && p <= 'z') {
      const bi = p + c;
      if (p === 'q') {
        adj += c === 'u' ? 0.036 : -0.04;
      } else if (VERY_STRONG_BIGRAMS.has(bi)) {
        adj += 0.022;
      } else if (COMMON_BIGRAMS.has(bi)) {
        adj += 0.012;
      } else if (IMPOSSIBLE_OR_RARE_BIGRAMS.has(bi)) {
        adj -= 0.032;
      }

      if (isWordStart) {
        if (GOOD_WORD_STARTS.has(bi)) adj += 0.012;
        else if (BAD_WORD_STARTS.has(bi)) adj -= 0.022;
      }

      if (prevPrevChar) {
        const pp = prevPrevChar.toLowerCase();
        if (pp >= 'a' && pp <= 'z') {
          const tri = pp + p + c;
          if (COMMON_TRIGRAMS.has(tri)) {
            adj += 0.016;
          }
          // Penalize triple identical letters (e.g. "lll" from split/noise)
          if (pp === p && p === c) {
            adj -= 0.038;
          }
        }
      }
    }
  }

  return Math.max(-0.045, Math.min(0.045, adj));
}
