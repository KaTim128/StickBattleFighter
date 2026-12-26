# Arena design sheet: The House

**Status:** playable (rebuilt 26/12/2026, TD-474). **Data:** `src/arenas/house-fight.ts`. **Look:** `src/rendering/home-view.ts`, `src/rendering/home-furniture.ts`. 28 m × 22 m.

- North row: bedroom, bath, study, each behind an oak door; the open kitchen with a stone island beside them.
- One living floor south of it: sofa corner by the pool windows, books, a fireplace wall, dining table, piano, entrance, garden seat. The middle stays clear.
- Palette: warm plaster, oak, walnut, travertine and marble, bouclé, brass and black steel, with rust, sage and ink-blue accents.
- Rules: furniture keeps its physical kind (weight, breaking, throwing). Long runs are built from near-square modules. Nothing within 10 cm of an inner wall. A new piece is a `HomeArt` with a case in `drawHomePiece`.
