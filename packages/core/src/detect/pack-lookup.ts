/** Tags whose pack is neither the tag itself nor its language. The first match decides. */
const REDIRECTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^zh-(hant-)?(hk|mo)\b/, 'zh-hk'],
  [/^zh-(hant|tw)\b/, 'zh-hant'],
  [/^zh\b/, 'zh-hans'],
  [/^pt-(pt|ao|mz)\b/, 'pt-pt'],
  [/^pt\b/, 'pt-br'],
  // Spanish in the Americas. es-US has a pack of its own.
  [/^es-(ar|bo|br|bz|cl|co|cr|cu|do|ec|gt|hn|mx|ni|pa|pe|pr|py|sv|uy|ve)\b/, 'es-419'],
  [/^(no|nn)\b/, 'nb'],
  [/^iw\b/, 'he'],
  [/^in\b/, 'id'],
];

/**
 * The BCP 47 lookup of a language pack: the first of the `requested` tags for which `available` has
 * the tag itself, else the pack REDIRECTS names, else the tag without what follows its second
 * subtag, else its language. 'en' when no requested tag has one.
 */
export function lookUpPack(requested: ReadonlyArray<string | undefined>, available: ReadonlyArray<string>): string {
  for (const tag of requested) {
    const wanted = String(tag).trim().toLowerCase();
    const subtags = wanted.split('-');
    const candidates = [
      wanted,
      REDIRECTS.find(([pattern]) => pattern.test(wanted))?.[1],
      subtags.slice(0, 2).join('-'),
      subtags[0],
    ];
    for (const candidate of candidates) {
      const pack = available.find((name) => name.toLowerCase() === candidate);
      if (pack) {return pack;}
    }
  }
  return 'en';
}
