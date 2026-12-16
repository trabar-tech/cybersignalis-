---
id: 07-persons
title: Persons, Wounds, Care & Character Models
type: mechanics
status: implemented (M2.5)
milestone: 2
tags: [person, appearance, wounds, body-parts, models, replika, care, memory]
up: "[[00_Master_GDD]]"
links: ["[[01_Engine_&_Camera]]", "[[02_PZ_Combat_&_Signalis_Aim]]", "[[03_AI_GOAP_&_Reactions]]", "[[04_Cybernetics_&_Moodles]]"]
---

# 07 · Persons, Wounds, Care & Character Models

> A person is no longer a coloured capsule with an HP bar. Each one has a face, a history, a body that can be hurt in specific places — and Unit 07 has opinions about all of that.

## 1. Identity (`src/game/person.ts`)

Every entity carries `look: Appearance` and `bio: Bio`, generated deterministically from its id so a crewmember looks the same in every system (sprite, ghost, examine, carried pose).

| Field | Values |
|---|---|
| `skin` / `hair` | 7 tones each |
| `hairStyle` | `crop · bob · bun · buzz · long · cap` |
| `build` / `height` | `0.90–1.14` shoulder width · `0.94–1.06` scale |
| `suit` / `trim` | Role coverall + SIGNALIS collar/stripe colour (ENG amber, MED mint, SEC rust, LOG violet) |
| `bio` | age, pronoun, origin habitat, one personal note (surfaced in `Examine`) |

Unit 07's bio: *"Hums something low while she walks. It might be a lullaby."*

## 2. Body-Part Wounds (PZ health panel)

Six parts: `head · torso · armL · armR · legL · legR`. Every damage event becomes a located `Wound { part, kind, severity, bandaged, splint }`:

| Cause | Kind | Likely parts |
|---|---|---|
| Sidearm / misfire | `gunshot` | torso 45%, limbs 50%, head 5% |
| Unit 07 claws | `claw` | torso, arms |
| Throw / wall slam | `fracture` or `bruise` | anywhere |
| Scalpel | `laceration` | torso, arms |
| Wrench (on Unit 07) | `bruise` | torso, arms |

```
legLoad  → speed  ×(1 − legSeverity × 0.006)      (min 0.45)   → visible limp
armLoad  → aim    −(arm × 0.0035 + head × 0.004)  (max −0.40)
armLoad  → melee  ×(1 − arm × 0.006), grapple −(arm × 0.02)
open & undressed wounds → +severity × 0.012 bleed/s   (bleeding does not stop on its own)
dressed wounds heal 0.35/s (fractures 0.12/s, splinted 0.30/s) and count at half weight
```

A bandage dresses **every** wound. The HUD shows a body doll (grey = fine, amber → red = undressed, bone = dressed) and `Examine` lists each wound in prose.

## 3. Character Models (`src/game/models.ts`)

- **Crew (PZ proportions):** chunky boots, two-tone coverall, belt, collar band + side stripe in role colour, ID patch, six hair styles, eyes that track facing, back view when walking away, walk cycle, limp, hunched panic posture, hands-up pose, weapon arm that follows the aim, blood marks and gauze strips on the wounded part.
- **Unit 07 (SIGNALIS Replika):** 1.42× height, matte bodysuit, bone chest plate / pauldrons / flared hip plates, red waist band, heeled boots, long loose arms with talon fingers, porcelain face, blunt black bob, a very small smile.
- **Poses:** idle sway · long stride · strike · **kneel with open arms** (`SOOTHE`) · **bridal carry** (the carried person is drawn in her arms, not dragged) · eyes shift red → teal when she is being gentle.
- **Prone bodies:** share the same look data; dead bodies desaturate; tucked-in bodies get a blanket and `z z`.

## 4. Unit 07's Care Verbs

She is still the strongest thing aboard. She would simply rather not have to prove it.

| Verb | Input | Effect |
|---|---|---|
| **Soothe** | `H` | Kneels, arms open. Crew who can see her within 5.5 m lose 14 Stress; `+0.38` non-hostile |
| **Tend** | `B` near a wounded crewmember | Stops bleeding, dresses all wounds, `+10 HP`, `−20` Stress; `+0.45` non-hostile |
| **Carry** | `E` on a downed / unconscious body | Bridal carry at 90% speed (no drag streaks) |
| **Tuck in** | `E` while carrying, next to a bunk or medbed | Lays them down under a blanket for 16 s: bleeding stops, `+2.2 HP/s`, `−5 Stress/s`, then they wake; `+0.55` non-hostile |
| Quick-chat | `1–5` | `HUSH` · `COME HERE` · `YOU'RE HURT` · `ENOUGH` (the only hostile line) · `BEDTIME` |

**AI Unit 07** uses the same verbs: after choking someone unconscious she carries them to the nearest bunk and tucks them in whenever `aggression < 1.25`; at `1.25+` she walks them to the Airlock instead. Her grab bark is *"Shh. Be still, little one."*

## 5. Memory: Kindness, Refusal & Cross-Shift Dossiers

- **Kindness memory:** a tucked-in crewmember keeps `rememberedKindness = true`, which floors their `nonHostileScore` at `0.8` for the rest of the shift. `Examine` notes it.
- **Drag refusal:** a merely `downed` (not unconscious) crewmember can weakly refuse being hauled (`40%`, `5 s` cooldown, *"No— leave me— I can walk—"*). Unit 07's carry is exempt.
- **Cross-shift dossiers:** `trust` / `kills` / `shifts` persist in `localStorage` (`hollow_vessel_relationships_v1`). Next run they start with `nonHostileScore = trust × 0.15` and `hostileScore = kills × 0.2`. The title screen shows **CREW REMEMBERS YOU**; `Examine` shows a crew dossier line.

## 6. Open Questions

1. Should a tucked-in crewmember wake up permanently `HESITATE`-or-better toward Unit 07 (currently a `0.8` non-hostile floor)?
2. Should fractures require a splint **and** a later surgical reset, or is the scrap splint sufficient?
3. Should crew be able to refuse being **carried by Unit 07** (currently exempt), or is her strength absolute?

## M2.6 — Wife Carry

The carry is also called the wife carry or bridal carry, and it's the same hold for everyone:

- **Crew:** `Shift+E` near a downed, unconscious, or dead body lifts it into your arms. You move at `0.8×` speed. The body is drawn over your shoulder, and the examine text says it is carried in someone's arms.
- **Unit 07:** `E` on a body does the same, at `0.9×` speed.
- **Tuck in:** `E` beside a bunk or medbed while carrying lays the body down under a blanket. When **Unit 07** tucks a crewmember in, they keep `rememberedKindness` (a `0.8` non-hostile floor); crew-to-crew tuck-ins heal without inflating trust toward Unit 07.
- **Crew rescue:** crew NPCs use the same carry on downed allies. Carriers drop the body if Unit 07 gets within 6 m.
