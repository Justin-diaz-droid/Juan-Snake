import moveApple from "./appleMove.js";
import appleRender from "./appleRender.js";

export let applePos = { row: 5, col: 8 };
export let direction = null;

export default function apple() {
  appleRender();

  document.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") direction = "right";
    if (e.key === "ArrowLeft") direction = "left";
    if (e.key === "ArrowUp") direction = "up";
    if (e.key === "ArrowDown") direction = "down";

    moveApple();
  });
}
