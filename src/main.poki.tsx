import { startPoki } from "./platform/poki";
import { finishLoading } from "./platform/portal";

void startPoki()
  .then(() => import("./main"))
  .then(finishLoading);
