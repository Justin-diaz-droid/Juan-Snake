# 🍎 Durr Durr Juan — Snake Game

Open `index.html` in a browser to play.

## Controls
- **Arrow keys / WASD / swipe** — move
- **Space** — pause, or play again after game over
- **Esc** — back to the main menu
- On the main menu, arrow keys pick a button and Enter selects it

## Modes
| Mode | What's different |
|---|---|
| 🐢 Easy | Slow snake, walls wrap around |
| 🍎 Normal | Classic snake |
| 🔥 Hard | Fast, speeds up, rocks drop with every apple |
| ♾️ Endless | Can't die; biting yourself chops off your tail |
| 🍽️ Feast | Five apples at once |
| 🌀 Portal | Two pairs of portals teleport you |
| 🗿 Tomb Run | Slide until you hit a wall, grab apples, dodge rotten apples, reach the exit before the lava rises. Every level is checked to be beatable |

High scores are saved per mode in your browser.

## 🌐 Multiplayer (slither.io style)
Main menu → **MULTIPLAYER**:
- **CREATE ROOM** gives you a 4-letter room code. Press **🔗 Invite** in the top bar to copy a link like
  `https://YOUR-NAME.github.io/Juan-Snake/?room=ABCD` and send it to friends.
- Friends open the link (or type the code and press **JOIN**). Up to 8 players; bots fill empty spots.
- **PLAY WITH BOTS** works offline, just you against bots.

Controls: steer with the mouse (or ←/→ or A/D), hold click / Space / ↑ to boost (boosting costs length).
On phones, drag to steer and put a second finger down to boost.
Eat apples to grow. If your head hits another snake, you die and turn into food.

How it works: there's no game server. The room creator's browser runs the game and friends connect
straight to it (WebRTC through the free PeerJS service). If the creator closes the page, the room ends.
Invite links only work when the game is online (e.g. GitHub Pages), not when opened as a local file.

## Custom pictures
```
Juan-Snake-main/
├── index.html
├── multiplayer.js  ← online mode (upload this too!)
└── assets/
    ├── head.png    ← your snake head (required for the custom look)
    └── apple.png   ← optional: a real apple photo replaces the drawn apple
```
