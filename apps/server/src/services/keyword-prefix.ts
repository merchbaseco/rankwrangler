export type MerchProductKind =
    | 'apparel'
    | 'headwear'
    | 'bag'
    | 'phoneAccessory'
    | 'home'
    | 'drinkware'
    | 'stationery';

// WARNING: Phrases match normalized text: write spaces, not hyphens ("t shirt", "quarter zip").
export const MERCH_PRODUCT_PHRASES: Readonly<Record<MerchProductKind, readonly string[]>> = {
    apparel: [
        ...plural('shirt', 't shirt', 'tshirt', 'tee shirt', 'tee', 'tank', 'tank top', 'top'),
        ...plural('crop top', 'raglan', 'jersey', 'sweatshirt', 'crewneck', 'crew neck', 'v neck'),
        ...plural('hoodie', 'pullover', 'polo', 'polo shirt', 'quarter zip', 'jacket'),
        ...plural('quarter zip pullover', 'zip up hoodie'),
        ...plural('long sleeve', 'long sleeve shirt', 'long sleeve t shirt', 'pullover hoodie'),
        ...plural('zip hoodie', 'baseball jersey', 'soccer jersey'),
        ...plural('basketball jersey', 'softshell jacket', 'crop sweatshirt'),
        'hoody',
        'zip up',
        'zip',
    ],
    headwear: [
        ...plural('hat', 'cap', 'baseball cap', 'baseball hat', 'trucker hat', 'dad hat'),
        ...plural('snapback', 'visor', 'sun visor'),
    ],
    bag: [
        ...plural('backpack', 'tote', 'tote bag', 'bag', 'crossbody', 'crossbody bag'),
        ...plural('cross body bag', 'laptop sleeve', 'laptop case'),
    ],
    phoneAccessory: [
        ...plural('popsocket', 'pop socket', 'popgrip', 'pop grip', 'phone grip'),
        ...plural('phone case', 'iphone case', 'case'),
    ],
    home: [
        ...plural('mouse pad', 'mousepad', 'pillow', 'throw pillow', 'pillow case', 'pillow cover'),
        ...plural('throw pillow cover', 'blanket', 'throw blanket', 'throw', 'poster'),
    ],
    drinkware: [
        ...plural('tumbler', 'travel tumbler', 'mug', 'coffee mug', 'travel mug', 'cup'),
        ...plural('coffee cup', 'water bottle', 'bottle'),
    ],
    stationery: plural('journal', 'notebook', 'pen'),
};

export const PREFIX_FILLER_WORDS: ReadonlySet<string> = new Set([
    'a',
    'an',
    'and',
    'of',
    'the',
    'to',
    'for',
    'with',
    'women',
    'womens',
    "women's",
    'men',
    'mens',
    "men's",
    'ladies',
    'kids',
    'kid',
    "kid's",
    'boys',
    "boy's",
    'girls',
    "girl's",
    'toddler',
    'toddlers',
    'youth',
    'adult',
    'adults',
    'unisex',
    'funny',
    'cute',
    'cool',
    'gift',
    'gifts',
    'idea',
    'ideas',
    'novelty',
    'graphic',
]);

export const extractKeywordPrefix = (term: string) => parseTerm(term).prefix;

export const merchProductTermKind = (term: string) => parseTerm(term).kind;

export const prefixContains = (prefix: string, seed: string) => ` ${prefix} `.includes(` ${seed} `);

export const prefixTrialTerms = (seed: string, suggestions: readonly string[]) =>
    suggestions.filter(suggestion => {
        const parsed = parseTerm(suggestion);
        return (
            parsed.kind !== null && parsed.prefix !== null && prefixContains(parsed.prefix, seed)
        );
    });

type Phrase = { tokens: readonly string[]; kind: MerchProductKind };

const phrases: readonly Phrase[] = Object.entries(MERCH_PRODUCT_PHRASES)
    .flatMap(([kind, list]) =>
        list.map(phrase => ({ tokens: phrase.split(' '), kind: kind as MerchProductKind }))
    )
    .sort((a, b) => b.tokens.length - a.tokens.length);
const phraseKeys: ReadonlySet<string> = new Set(phrases.map(phrase => phrase.tokens.join(' ')));

const parseTerm = (term: string) => {
    const tokens = normalizeTokens(term);
    dropTrailingFiller(tokens);
    const product = phrases.find(phrase => endsWith(tokens, phrase.tokens)) ?? null;
    if (product) tokens.splice(tokens.length - product.tokens.length);
    dropTrailingFiller(tokens);
    while (tokens.length && PREFIX_FILLER_WORDS.has(tokens[0])) tokens.shift();
    const prefix = tokens.join(' ');
    return {
        kind: product?.kind ?? null,
        prefix: prefix.length < 2 || phraseKeys.has(prefix) ? null : prefix,
    };
};

const normalizeTokens = (term: string) =>
    term
        .toLowerCase()
        .replace(/[‘’]/gu, "'")
        .replace(/(^|\s)1\/4(?=\s|-|$)/gu, '$1quarter')
        .replace(/[^\p{L}\p{N}'\s]+/gu, ' ')
        .split(/\s+/u)
        .map(token => token.replace(/^'+|'+$/gu, ''))
        .filter(Boolean);

const dropTrailingFiller = (tokens: string[]) => {
    while (tokens.length && PREFIX_FILLER_WORDS.has(tokens[tokens.length - 1])) tokens.pop();
};

const endsWith = (tokens: readonly string[], suffix: readonly string[]) =>
    suffix.length <= tokens.length &&
    suffix.every((token, index) => tokens[tokens.length - suffix.length + index] === token);

function plural(...words: string[]) {
    return words.flatMap(word => [word, `${word}s`]);
}
