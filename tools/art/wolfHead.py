"""
The wolf head (Brian, 2026-12-03: "make a wolf head icon"), drawn pixel by pixel to the rules of his six animal heads
(src/skin/assets/heads/px): a one-pixel dark outline, three tones of fur, small eyes, a pale muzzle.
  python3 tools/art/wolfHead.py src/skin/assets/raid/wolf-head.png <preview.png>
The second file is a 12x preview on the game's night blue.
"""
import sys
from PIL import Image
ROWS = [
"....O..............O....",
"...OMO............OMO...",
"...OEMO..........OMEO...",
"..OEEMO..........OMEEO..",
"..OEEMMO........OMMEEO..",
"..OEEEMOOOOOOOOOOMEEEO..",
"..OSEEMLLLLLLLLLLMEESO..",
"..OSSEMLLLLLLLLLLMESSO..",
"..OSSMLLLLLMMLLLLLMSSO..",
"..OSMMBBLWLMMLWLBBMMSO..",
"..OSMLYKLLLMMLLLKYLMSO..",
".OSSMLLLWWLMMLWWLLLMSSO.",
"OSSMLLWWWWWMMWWWWWLLMSSO",
"OSMLLWWWWWNNNNWWWWWLLMSO",
".OSLLLWWWWWNNWWWWWLLLSO.",
"OSSLLWWWWWwKKwWWWWWLLSSO",
".OSSLwWWWwKwwKwWWWwLSSO.",
"..OSLLwWWWWwwWWWWwLLSO..",
"...OSLLwWWWWWWWWwLLSO...",
"....OOSLwwWWWWwwLSOO....",
"......OOOwwwwwwOOO......",
".........OOOOOO.........",
]
PAL = {
 'O': (10, 7, 16), 'L': (169, 175, 191), 'M': (133, 139, 156), 'S': (92, 97, 115), 'E': (59, 52, 69),
 'W': (236, 232, 220), 'w': (201, 196, 184), 'N': (26, 23, 32), 'K': (36, 31, 43), 'Y': (240, 165, 49), 'B': (74, 78, 94),
}
assert all(len(r) == 24 for r in ROWS), [len(r) for r in ROWS]
im = Image.new('RGBA', (24, len(ROWS)), (0, 0, 0, 0))
for y, r in enumerate(ROWS):
    for x, c in enumerate(r):
        if c != '.': im.putpixel((x, y), PAL[c] + (255,))
im.save(sys.argv[1])
big = Image.new('RGBA', (24 * 12 + 24, len(ROWS) * 12 + 24), (27, 42, 82, 255))
s = im.resize((24 * 12, len(ROWS) * 12), Image.NEAREST); big.paste(s, (12, 12), s); big.save(sys.argv[2])
