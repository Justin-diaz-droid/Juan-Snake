import { applePos } from "./apple.js";
import createApple from "./createApple.js";

export default function appleRender() {
  document.querySelectorAll(".apple").forEach((a) => a.remove());

  const block = document.getElementById(
    `path-${applePos.row}-block-${applePos.col}`,
  );

  if (!block) return;

  const apple = createApple();
  block.append(apple);
}
