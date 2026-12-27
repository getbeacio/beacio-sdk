/** What tsdown reads of a rolldown plugin. */
interface DeliveryPlugin {
  readonly name: string;
  readonly load: (id: string) => string | { code: string; moduleType: 'ts' } | undefined;
  readonly transform?: (code: string, id: string) => string | undefined;
}

export const packTags: ReadonlyArray<string>;
export const lazyTags: ReadonlyArray<string>;
export function languageBundle(tag: string): string;
export function lazyPacks(tags?: ReadonlyArray<string>): DeliveryPlugin;
export function onlyPack(tag: string): DeliveryPlugin;
export function withoutComponents(): DeliveryPlugin;
