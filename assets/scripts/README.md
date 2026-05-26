# Inkblade Journey Cocos Prototype

`InkbladeGame.ts` is the first Cocos-side playable slice of the ink-wash action game.

## How to Run

1. Open this project in Cocos Creator 3.8.8.
2. Create or open a 2D scene with a `Canvas`.
3. Add the `InkbladeGame` component to the `Canvas`.
4. Press Preview.

Controls:

- `A/D` or arrow keys: move
- `W` / `Space`: jump
- `J`: sword attack
- `K`: crescent sword wave
- `L`: shadow step
- `R`: ultimate slash
- `Q`: potion

## Asset Status

The Cocos slice now supports SpriteFrame-based hero, enemy, and attack FX
animation sets under `assets/resources/sprites`. `InkbladeGame` tries to load
those frames first and uses them when the matching animation folders are
available.

The `Graphics` renderer is still kept as a fallback path. If a frame set is
missing, fails to load, or needs to be replaced during an art pass, the gameplay
can still run with code-drawn actors, effects, and HUD elements.

Future art passes should keep adding or replacing SpriteFrame, Spine, or
DragonBones assets through a deliberate asset manifest instead of relying on
temporary generated placeholders.
