# Inkblade Journey Roadmap

## Current Slice

- Browser prototype: fast playable reference in `web-prototype`.
- Cocos component: `InkbladeGame` builds the playable scene from code when attached to a Canvas.
- Gameplay present: movement, jump, melee, crescent projectile, dash, ultimate, potion, enemy pursuit, hit reactions, combo, soul gain, HUD.
- Cocos art path: hero, enemy, and attack FX SpriteFrame sets are present under `assets/resources/sprites` and are loaded first when available.
- Graphics fallback: code-drawn actors, effects, and HUD rendering remain in place so the playable slice still runs when a SpriteFrame set is missing or being replaced.

## Next Pass

1. Establish a stronger character art direction before expanding the current SpriteFrame set or moving to Spine/DragonBones assets.
2. Split `InkbladeGame` into simulation modules and renderer modules before the next major asset integration.
3. Create enemy archetypes: light guard, brute, ranged caster, elite mini-boss.
4. Add platform and room data instead of the current single bridge line.
5. Add hit-stop, screen shake tuning, and animation timing tables.
6. Save player progression: max HP, max qi, unlocked skills, soul count.

## Asset Targets

- Hero: idle, run, jump, fall, attack 1-3, skill, dash, hurt, death.
- Enemy guard: idle, run, attack, hurt, death.
- Enemy brute: idle, walk, heavy attack, hurt, death.
- FX: sword arc, crescent wave, shadow dash, impact ink splash, ultimate slash field.
- Environment: bridge tiles, distant mountains, bamboo silhouettes, pavilion layers, mist overlays.
