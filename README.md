# 🍎 Snake Game — But You're the Apple

> **Beta** — the game is still under active development.

A twist on the classic Snake game: **you don't control the snake — you control the apple.**  
Your goal is to survive as long as possible while an AI-controlled snake hunts you down using **Breadth-First Search (BFS)** pathfinding.

---

## 🎮 How to Play

- Use the **Arrow Keys** to move the apple around the grid.
- The snake will **always** find the shortest path to you — so keep moving!
- **Game Over** when the snake's head (or body) lands on your apple.

---

## 🧠 How the AI Works

The snake uses **BFS (Breadth-First Search)** to find the shortest path to the apple every tick.

- The entire snake body is treated as **blocked cells** — the snake won't run into itself.
- If no path exists, the snake stops until a route opens up.
- The snake gets **faster** and **longer** over time, making survival increasingly difficult.

### Difficulty scaling (every 10 seconds)
| What changes | Amount |
|---|---|
| Snake grows | +1 segment |
| Snake speed | +1 step faster (min interval: 50 ms) |

---

## 🗂️ Project Structure

```
├── index.html          # Entry point
├── style.css           # All game styles
└── src/
    ├── main.js         # Initializes grid, snake, and apple
    ├── grid/
    │   ├── row.js      # Creates the 12×15 grid rows
    │   └── blocks.js   # Fills each row with cell blocks
    ├── snake/
    │   ├── snake.js        # Snake state and keyboard listener
    │   ├── snakeMove.js    # Movement logic (runs BFS each tick)
    │   ├── snakeTimers.js  # Growth and speed-up intervals
    │   ├── pathFinding.js  # BFS algorithm implementation
    │   ├── snakeAi.js      # Fallback greedy direction helper
    │   ├── renderSnake.js  # DOM rendering for snake
    │   ├── helper.js       # Path → direction converter + movement loop
    │   └── snakePart.js    # Snake segment helpers
    ├── apple/
    │   ├── apple.js        # Apple state and keyboard listener
    │   ├── appleMove.js    # Apple movement + collision detection
    │   ├── appleRender.js  # DOM rendering for apple
    │   └── createApple.js  # Apple initialization
    └── bin/
        └── gameOver.js     # Game-over overlay and restart logic
```

---

## 🚀 Getting Started

No build step or dependencies required — it's **pure vanilla JavaScript** using ES Modules.

1. Clone the repository:
   ```bash
   git clone https://github.com/Epic2077/snake-game-but-you-re-the-apple.git
   cd snake-game-but-you-re-the-apple
   ```

2. Serve the files with any static file server (ES Modules require HTTP, not `file://`):
   ```bash
   # Using Node.js (npx)
   npx serve .

   # Or Python
   python -m http.server 8080
   ```

3. Open `http://localhost:8080` (or the port shown) in your browser.

4. Press any **Arrow Key** to start — the snake begins moving as soon as you do.

---

## 🛠️ Tech Stack

| | |
|---|---|
| Language | Vanilla JavaScript (ES Modules) |
| Markup | HTML5 |
| Styling | CSS3 |
| AI | BFS (Breadth-First Search) |
| Dependencies | None |

---

## ⚠️ Beta Notice

This project is in **beta**. You may encounter:
- Edge cases where the snake gets stuck at the borders
- Minor visual glitches during fast movement

Contributions and bug reports are welcome!

---

## 📄 License

This project is open source. See [LICENSE](LICENSE) for details.
