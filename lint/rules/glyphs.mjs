export const glyphChars = '▲▼△▽▴▾▸▹◂◃►◄▶◀⏎↵↩↪↑↓←→⇧⇡⇣❚⏸⏵⏯⏹✓✔✕✖✗';
export const glyphHex = [...glyphChars].map(glyph => glyph.codePointAt(0).toString(16)).join('|');
