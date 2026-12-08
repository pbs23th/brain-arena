import React from "react";
import type { PublicPuzzle, PuzzleSubmission } from "../../../shared/puzzles/types";
import { BalanceScaleView } from "./BalanceScaleView";
import { BlindEquationView } from "./BlindEquationView";
import { CipherView } from "./CipherView";
import { CountdownNumbersView } from "./CountdownNumbersView";
import { DiceNetView } from "./DiceNetView";
import { EquationPyramidView } from "./EquationPyramidView";
import { GyulHapView } from "./GyulHapView";
import { HexagonSumView } from "./HexagonSumView";
import { LightsOutView } from "./LightsOutView";
import { LogicMazeView } from "./LogicMazeView";
import { MakeTargetView } from "./MakeTargetView";
import { MatchstickShapeView } from "./MatchstickShapeView";
import { MatchstickView } from "./MatchstickView";
import { MemoryMazeView } from "./MemoryMazeView";
import { MensaMatrixView } from "./MensaMatrixView";
import { PixelNumberView } from "./PixelNumberView";
import { SameNumberBoardView } from "./SameNumberBoardView";
import { TenMadeView } from "./TenMadeView";

interface Props {
  puzzle: PublicPuzzle;
  disabled: boolean;
  revealCanonical?: unknown;
  onSubmit: (submission: PuzzleSubmission) => void;
}

export const PuzzleRenderer: React.FC<Props> = ({
  puzzle,
  disabled,
  revealCanonical,
  onSubmit,
}) => {
  const { payload, id } = puzzle;

  switch (payload.type) {
    case "matchstick_eq":
      return (
        <MatchstickView
          data={payload}
          puzzleId={id}
          disabled={disabled}
          revealCanonical={revealCanonical}
          onSubmit={onSubmit}
        />
      );
    case "matchstick_shape":
      return (
        <MatchstickShapeView
          data={payload}
          puzzleId={id}
          disabled={disabled}
          revealCanonical={revealCanonical}
          onSubmit={onSubmit}
        />
      );
    case "make_target":
      return <MakeTargetView data={payload} puzzleId={id} disabled={disabled} onSubmit={onSubmit} />;
    case "countdown_numbers":
      return <CountdownNumbersView data={payload} puzzleId={id} disabled={disabled} onSubmit={onSubmit} />;
    case "blind_equation":
      return <BlindEquationView data={payload} puzzleId={id} disabled={disabled} onSubmit={onSubmit} />;
    case "equation_pyramid":
      return (
        <EquationPyramidView
          data={payload}
          puzzleId={id}
          disabled={disabled}
          revealCanonical={revealCanonical}
          onSubmit={onSubmit}
        />
      );
    case "mensa_matrix":
      return (
        <MensaMatrixView
          data={payload}
          puzzleId={id}
          disabled={disabled}
          revealCanonical={revealCanonical}
          onSubmit={onSubmit}
        />
      );
    case "dice_net":
      return (
        <DiceNetView
          data={payload}
          disabled={disabled}
          revealCanonical={revealCanonical}
          onSubmit={onSubmit}
        />
      );
    case "pixel_number":
      return (
        <PixelNumberView
          data={payload}
          puzzleId={id}
          disabled={disabled}
          revealCanonical={revealCanonical}
          onSubmit={onSubmit}
        />
      );
    case "lights_out":
      return (
        <LightsOutView
          data={payload}
          puzzleId={id}
          disabled={disabled}
          revealCanonical={revealCanonical}
          onSubmit={onSubmit}
        />
      );
    case "logic_maze":
      return (
        <LogicMazeView
          data={payload}
          puzzleId={id}
          disabled={disabled}
          revealCanonical={revealCanonical}
          onSubmit={onSubmit}
        />
      );
    case "memory_maze":
      return (
        <MemoryMazeView
          data={payload}
          puzzleId={id}
          disabled={disabled}
          revealCanonical={revealCanonical}
          onSubmit={onSubmit}
        />
      );
    case "ten_made":
      return (
        <TenMadeView
          data={payload}
          puzzleId={id}
          disabled={disabled}
          revealCanonical={revealCanonical}
          onSubmit={onSubmit}
        />
      );
    case "gyul_hap":
      return (
        <GyulHapView
          data={payload}
          puzzleId={id}
          disabled={disabled}
          revealCanonical={revealCanonical}
          onSubmit={onSubmit}
        />
      );
    case "hexagon_sum":
      return (
        <HexagonSumView
          data={payload}
          puzzleId={id}
          disabled={disabled}
          revealCanonical={revealCanonical}
          onSubmit={onSubmit}
        />
      );
    case "same_number_board":
      return (
        <SameNumberBoardView
          data={payload}
          puzzleId={id}
          disabled={disabled}
          revealCanonical={revealCanonical}
          onSubmit={onSubmit}
        />
      );
    case "balance_scale":
      return <BalanceScaleView data={payload} puzzleId={id} disabled={disabled} onSubmit={onSubmit} />;
    case "cipher":
      return <CipherView data={payload} puzzleId={id} disabled={disabled} onSubmit={onSubmit} />;
  }
};
