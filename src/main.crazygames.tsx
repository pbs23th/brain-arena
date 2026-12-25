import { startCrazyGames } from "./platform/crazygames";
import { finishLoading } from "./platform/portal";

// The game reads the saved name, language and progress while it loads, so the SDK comes first
void startCrazyGames()
  .then(() => import("./main"))
  .then(finishLoading);
