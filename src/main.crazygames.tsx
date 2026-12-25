import { finishLoading, startCrazyGames } from "./platform/crazygames";

// The game reads the saved name, language and progress while it loads, so the SDK comes first
void startCrazyGames()
  .then(() => import("./main"))
  .then(finishLoading);
