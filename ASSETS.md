# God Sim - art asset list

The game draws every sprite in code as a placeholder. To replace one, drop a PNG with the exact filename into `assets/`
and list it in `assets/manifest.json` (this avoids 404 noise for files that do not exist yet).

```json
{ "files": ["grass_0", "grass_1", "tree_0", "house"] }
```
or `{ "all": true }` once every file below exists. You can mix: any sprite not listed keeps its code-drawn placeholder.

All art: PNG with transparency, pixel art, **no smoothing** (the game scales with nearest-neighbour). Base tile = **32x32 px**.
Draw at the native size below; the game scales for zoom.

## Terrain (32x32, opaque, tiles seamlessly)
| File | Size | Notes |
|---|---|---|
| `grass_0.png` ... `grass_3.png` | 32x32 | 4 grass variants, picked per tile by a hash. Keep them close in colour so the grid does not show. |
| `water_0.png`, `water_1.png` | 32x32 | 2 water variants (checkerboard mix; could be 2 animation frames in future). |

## Objects (drawn bottom-aligned and centred on their tile, so they can be taller than 32 px; width should be 32)
| File | Size | Notes |
|---|---|---|
| `tree_0.png`, `tree_1.png` | 32x40 | Tree, trunk base at bottom-centre. Two variants. Blocks walking. |
| `bush_full.png` | 32x32 | Berry bush with berries. |
| `bush_empty.png` | 32x32 | Same bush, no berries (shown when 0 berries). |
| `field_0.png` | 32x32 | Crop field, just tilled / sprouting (growth 0-24%). |
| `field_1.png` | 32x32 | Growth 25-49%. |
| `field_2.png` | 32x32 | Growth 50-74%. |
| `field_3.png` | 32x32 | Growth 75-99%. |
| `field_ripe.png` | 32x32 | Ripe, ready to harvest (golden). |
| `house.png` | 32x40 | Villager house. The game draws a small village-colour pennant on top in code, so keep the roof peak clear on the right. |
| `hall.png` | 32x44 | Village hall / storehouse, the village centre. Pennant is added in code. |
| `fire_0.png`, `fire_1.png` | 32x32 | 2-frame flame, transparent background. Drawn over burning trees, bushes, fields and houses; frames swap every ~140 ms. |

## People (horizontal strip of **2 walk frames**, so each file is **64x32**: frame 0 at x=0, frame 1 at x=32)
Characters face **right**; the game mirrors them to face left. Feet at the bottom centre of the frame (about y=26). A village-colour ring and shadow are drawn under them in code.
| File | Size | Notes |
|---|---|---|
| `adult_m.png` | 64x32 | Adult man. |
| `adult_f.png` | 64x32 | Adult woman. |
| `child.png` | 64x32 | Child of either sex (smaller figure, about 20 px tall). |
| `elder.png` | 64x32 | Elder of either sex (grey hair). |
A single 32x32 frame also works (no walk animation; the game bobs the sprite by 1 px).
A longer strip (N x 32 wide, N frames) is also accepted; frames cycle every ~160 ms while walking, frame 0 when standing.

## Small icons (16x16, transparent), drawn above the head
| File | Size | Notes |
|---|---|---|
| `icon_crown.png` | 16x16 | Chief marker. |
| `icon_sick.png` | 16x16 | Plague marker (drawn at 10x10). |
| `icon_sword.png` | 16x16 | Raiding / defending marker (drawn at 10x10). |

Total: 26 files (4 grass, 2 water, 2 tree, 2 bush, 5 field, 1 house, 1 hall, 2 fire, 4 people, 3 icons).

## Not art-driven (still drawn in code)
Rain, lightning, bless sparkles, plague cloud, night tint, speech bubble, the village-colour rings and pennants, UI panels.
Wish list for later: temple, graveyard, fence, road tile, caravan, banners, god-power cursor icons, a 2-frame water animation.
