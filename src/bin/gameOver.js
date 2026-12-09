import { Snake } from "../snake/snake.js";

export function gameOver() {
  Snake.started = false;
  clearInterval(Snake.growthTimer); // stop growth
  document.getElementById("game-over-overlay").classList.add("show");
  document.getElementById("restart-btn").addEventListener("click", restartGame);
}

export function restartGame() {
  window.location.reload();
}
