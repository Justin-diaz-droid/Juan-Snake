import apple from "./apple/apple.js";
import createRows from "./grid/row.js";
import snake from "./snake/snake.js";

function main() {
  // grid system
  createRows();

  // snake
  snake();

  // apple
  apple();
}
main();
