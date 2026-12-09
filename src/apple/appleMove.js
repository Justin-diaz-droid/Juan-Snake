import { gameOver } from "../bin/gameOver.js";
import { Snake } from "../snake/snake.js";
import { startSnakeTimers } from "../snake/snakeTimers.js";
import { applePos, direction } from "./apple.js";
import appleRender from "./appleRender.js";

export default function moveApple() {
  if (!Snake.started) {
    Snake.started = true;
    startSnakeTimers();
  }
  const snakeHead = { ...Snake.snakePos[0] };

  if (direction === "right" && applePos.col < 14) applePos.col++;
  if (direction === "left" && applePos.col > 0) applePos.col--;
  if (direction === "up" && applePos.row > 0) applePos.row--;
  if (direction === "down" && applePos.row < 11) applePos.row++;

  appleRender();

  if (applePos.row === snakeHead.row && applePos.col === snakeHead.col) {
    gameOver();
  }
  Snake.snakePos.forEach((p) => {
    if (applePos.row === p.row && applePos.col === p.col) {
      gameOver();
    }
  });
}
