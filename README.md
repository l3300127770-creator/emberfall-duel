# Emberfall Duel

[![make.fun](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/l3300127770-creator/emberfall-duel/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/l3300127770-creator/emberfall-duel/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

A head-to-head card duel in the browser: you face Kael, an AI rival who telegraphs his intent every turn. Both duelists start at 24 life with a hand of cards drawn from an 18-card deck across four suits — Ember, Tide, Thorn and Gale. Spend energy to strike, summon Guard allies that soak up hits, stack poison, raise shields, heal and draw, and chain cards of the same suit to charge a combo meter for bonus damage. Every match is seeded and deterministic, runs fully offline as static files, and is animated with particles, a combat log and synthesized WebAudio sound — no downloads, no build step, just open and duel.

## How to play

- You and Kael each start at **24 life**. Reduce Kael to **0** to win; if you reach 0, you lose.
- Each turn you gain **energy** and draw cards into your **hand**. Play cards by paying their energy cost.
- **Allies** you summon stay on the board; allies with **Guard** must be attacked before their owner can be hit directly.
- Playing cards of the **same suit** in a row charges the **combo meter** — fill it for bonus damage.
- Cards cover direct damage, **poison** (damage over time), **shield** (absorbs incoming damage), **heal** and **draw** effects across the four suits.
- Kael is an AI rival with an **intent line** showing what he plans to do next, so you can plan your defence. Three difficulty levels change how hard he plays.
- End your turn when you are out of energy or plays, then watch Kael act.

## Controls

- **Mouse click** — select a card, then click a target.
- **Double-click** — play a card that needs no target.
- **Keys 1–7** — select a card in hand by position.
- **Enter** — confirm the selected card / target.
- **E** — end turn.
- **H** — toggle help.
- **M** — mute / unmute sound.

## Features

- 18 cards across 4 suits (Ember, Tide, Thorn, Gale), each with its own flavour and effects.
- Guard allies, poison, shield, heal, draw and a same-suit combo meter.
- AI rival Kael with a visible intent line and 3 difficulty levels.
- Combat log narrating every play, hit and effect.
- Particle effects and screen feedback for attacks and big plays.
- Fully synthesized WebAudio sound effects and music — no audio files.
- Deterministic seed: the same seed replays the same shuffle and draws.
- Offline, static, zero-dependency: plain HTML/CSS/JS, no build step.

## Run locally

Serve the `game/` folder with any static server and open it in a browser, for example:

```sh
cd game
python3 -m http.server 8000
# then open http://localhost:8000/
```

You can also open `game/index.html` directly in a browser. The entry point for the make.fun runtime is `main.ts` in the repository root.

## Screenshots

![Gameplay](screenshots/1-play.jpg)

![Title screen](screenshots/2-title.jpg)

![Victory](screenshots/3-win.jpg)

![Defeat](screenshots/4-loss.jpg)
