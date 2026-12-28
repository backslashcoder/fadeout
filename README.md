# Fadeout

A last-one-standing paint duel in a hill camp at sunset, played in the phone browser. Three lives each, and a circle that drains the colour from everything outside it.

This is the first playable version: you against three computer players. Playing with friends comes next.

## Run it

Needs Node 22 or newer.

```
npm install
npm run dev
```

Open the address marked **Network** on a phone that is on the same Wi-Fi, or the **Local** one on the computer. `npm run build` writes the finished site to `dist`, and `npm test` plays 16 whole matches between bots to check the rules.

## Controls

| | Phone | Keyboard and mouse |
|---|---|---|
| Move | Left thumb, push to the edge to run | WASD, Shift to walk |
| Aim | Right thumb, or drag while firing | Mouse |
| Fire | Hold the big button | Left click |
| Balloon | Balloon button | Right click or G |
| Jump, crouch, reload | Buttons | Space, C, R |

Stand next to a rock, tree or fallen trunk and hold fire: you lean out or stand up to shoot, then tuck back in.

## Where things are

| File | What it does |
|---|---|
| `src/config.js` | The name, speeds, lives, circle timings and colours. Tune the game here. |
| `src/map.js` | The camp: ground, rocks, trees, tents, and what blocks people, paint and sight |
| `src/sim.js` | The rules of a match |
| `src/bots.js` | Computer players |
| `src/world.js`, `src/plants.js`, `src/textures.js`, `src/sky.js` | Scenery |
| `src/people.js`, `src/paint.js` | Players and paint |
| `src/post.js` | Glow, sun rays, colour, and automatic resolution |
| `src/input.js`, `src/hud.js`, `src/audio.js` | Controls, screens and sound |
| `src/main.js` | Puts it together |

`config`, `util`, `map`, `sim` and `bots` have no graphics or browser code, so the online server can run the same rules.
