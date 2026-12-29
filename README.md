# Fadeout

A last-one-standing paint duel in a hill camp at sunset, played in the phone browser. Three lives each, and a circle that drains the colour from everything outside it.

Play with up to 8 friends through a room link, or practise against bots.

## Run it

Needs Node 22 or newer.

```
npm install
npm run dev
```

Open the address marked **Network** on a phone that is on the same Wi-Fi, or the **Local** one on the computer. `npm run build` writes the finished site to `dist`, and `npm test` checks the rules with whole bot matches, and online play over a pretend bad connection.

`npm run dev` gives you practice only. To try rooms on your own Wi-Fi, run `npm run online` and open `http://<your computer's address>:8787` on each phone.

## Put it online, free

The game runs on Cloudflare's free plan: the pages, plus one small room server per group of friends.

From the Cloudflare dashboard, import this GitHub repository as a Worker with build command `npm run build` and deploy command `npx wrangler deploy`. After that, every push to `main` updates the game. Or from this folder:

```
npx wrangler login
npm run deploy
```

Either way you get an address ending in `workers.dev`. Open it, choose **Play with friends**, create a room and send the link.

## How online play works

- The server runs the match and decides every hit (`server/room.js`). Phones send what your thumbs do, never where you are.
- Your own player moves at once and is quietly corrected if the server disagrees (`src/net.js`).
- Shots are judged against what the shooter could see, up to 0.35 seconds back, so nobody has to aim ahead for lag.
- If someone drops out, a bot plays for them. Their place is kept for 3 minutes.
- Nothing is stored. A room disappears once everyone has left.

## Controls

| | Phone | Keyboard and mouse |
|---|---|---|
| Move | Left thumb, push to the edge to run | WASD, Shift to walk |
| Aim | Right thumb, or drag while firing | Mouse |
| Fire | Hold the big button | Left click |
| Balloon | Balloon button | Right click or G |
| Jump, crouch | Buttons | Space, C |
| Reload | Tap the paint counter | R |

Aim speed and button size are in the pause menu.

Stand next to a rock, tree or fallen trunk and hold fire: you lean out or stand up to shoot, then tuck back in.

## Sideways and full screen

The game always plays sideways. If a phone or app keeps the page upright, `src/stage.js` turns the whole game a quarter, so just hold the phone sideways with its top edge on the left. Pressing Play also asks the browser for full screen. A browser that refuses still gets the sideways game; on an iPhone, open your own hosted copy in Safari and add it to the Home Screen to hide the browser bars.

## Keeping it smooth

- The camp's shadows are drawn once. Only players' shadows are redrawn, so every frame costs the same.
- Each player is one model, however many parts they have.
- If a phone falls behind, `src/post.js` lowers the drawing resolution a little and sharpens the result. It climbs back when there is room.
- On High, screens faster than 100 Hz are drawn at half their rate to keep the phone cool. Medium and Low use the full rate.
- Things that hide players (bushes, tall grass, fog) are never thinned out, so no setting gives an advantage.

Bark, leaf, grass and dirt pictures come from [EZ-Tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck, under the MIT License. See `src/photos/README.md`.

## Where things are

| File | What it does |
|---|---|
| `src/config.js` | The name, speeds, lives, circle timings and colours. Tune the game here. |
| `src/map.js` | The camp: ground, rocks, trees, tents, and what blocks people, paint and sight |
| `src/sim.js` | The rules of a match |
| `src/bots.js` | Computer players |
| `src/world.js`, `src/plants.js`, `src/textures.js`, `src/sky.js` | Scenery |
| `src/people.js`, `src/paint.js` | Players and paint |
| `src/photos.js` | Photo textures |
| `src/post.js` | Glow, sun rays, colour, and automatic resolution |
| `src/stage.js` | Sideways layout and full screen |
| `src/input.js`, `src/hud.js`, `src/audio.js` | Controls, screens and sound |
| `src/net.js`, `src/wire.js` | The phone's side of online play, and the messages both sides share |
| `server/room.js`, `server/worker.js` | Rooms and online matches, and the part that plugs them into Cloudflare |
| `src/main.js` | Puts it together |

`config`, `util`, `map`, `sim` and `bots` have no graphics or browser code, so the server runs exactly the same rules.
