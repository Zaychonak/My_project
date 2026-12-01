import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {palettes} from '../src/palettes.ts';

function luminance(hex) {
  const channels = hex.slice(1).match(/../g).map(channel => {
    const value = parseInt(channel, 16) / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return channels[0]*.2126 + channels[1]*.7152 + channels[2]*.0722;
}
function contrast(a,b) {
  const values = [luminance(a),luminance(b)].sort((x,y)=>y-x);
  return (values[0]+.05)/(values[1]+.05);
}
const rules = [];
for (const [palette, modes] of Object.entries(palettes)) {
  for (const [theme, tokens] of Object.entries(modes)) {
    const {ink,bg,on,ac} = tokens;
    assert(contrast(ink,bg)>=4.5 && contrast(on,ac)>=4.5, palette+' '+theme);
    const declarations = Object.entries(tokens).map(([key,value])=>'  --'+key+': '+value+';');
    const fallback = palette==='terracotta' && theme==='light' ? ':root, ' : '';
    rules.push(fallback+'html[data-palette="'+palette+'"][data-theme="'+theme+'"] {\n'+declarations.join('\n')+'\n}');
  }
}
writeFileSync(new URL('../src/tokens.css',import.meta.url),rules.join('\n'));
