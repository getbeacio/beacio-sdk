/** The declarations that name a left or right side and are not the same on both. */
export function sidedDeclarations(sheetText: string): Array<string> {
  const found: Array<string> = [];
  for (const [, block] of sheetText.matchAll(/\{([^{}]*)\}/g)) {
    const declarations = block.split(';').map((d) => d.trim().replaceAll(/\s+/g, ' ')).filter(Boolean);
    const centred = declarations.includes('left:50%') && declarations.includes('transform:translateX(-50%)');
    const spans = declarations.includes('left:0') && declarations.includes('right:0');
    for (const declaration of declarations) {
      const [property, value = ''] = declaration.split(/:(.*)/s).map((part) => part.trim());
      const sides = value.split(' ');
      const sided =
        (/^(left|right)$/.test(property) && !centred && !spans) ||
        /-(left|right)\b/.test(property) ||
        (/^(text-align|float|clear)$/.test(property) && /^(left|right)$/.test(value)) ||
        (/^(padding|margin|inset)$/.test(property) && sides.length === 4 && sides[1] !== sides[3]);
      if (sided) {found.push(declaration);}
    }
  }
  return found;
}
