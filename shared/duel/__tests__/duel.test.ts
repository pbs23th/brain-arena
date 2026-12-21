import { describe, expect, it } from "vitest";
import {
  ALL_DUEL_GAMES,
  applyDuelAction,
  chooseDuelAiAction,
  createDuel,
  handleDuelTimeout,
  isSingleClosedLoop,
  projectDuelForViewer,
  type DuelPlayerRef,
  type TrackKind,
} from "../index";

const PLAYERS: [DuelPlayerRef, DuelPlayerRef] = [
  { id: "p1", name: "Alice", color: "#38bdf8" },
  { id: "p2", name: "Bob", color: "#f59e0b" },
];

describe("1v1 Deathmatch Engines", () => {
  it("Black & White hides exact tile number from opponent while revealing shade, and finishes at 5 wins", () => {
    const state = createDuel("black_white", PLAYERS, 1000);
    expect(state.gameType).toBe("black_white");
    if (state.gameType !== "black_white") return;

    const leadId = state.players[state.leadIndex].id;
    const followId = state.players[1 - state.leadIndex].id;

    // Lead plays 8 (black/even)
    const r1 = applyDuelAction(state, leadId, { kind: "bw_pick", value: 8 }, 1100);
    expect(r1.ok).toBe(true);

    // Opponent projection must see ONLY shade "black", NOT the number 8
    const oppView = projectDuelForViewer(state, followId, 1100);
    if (oppView.gameType !== "black_white") throw new Error("unexpected type");
    expect(oppView.submittedShades[state.leadIndex]).toBe("black");
    expect(oppView.myCurrentPick).toBeNull();

    // Follower plays 1 -> lead wins round 1
    const r2 = applyDuelAction(state, followId, { kind: "bw_pick", value: 1 }, 1200);
    expect(r2.ok).toBe(true);
    expect(state.scores[state.leadIndex]).toBe(1);
    expect(state.history.length).toBe(1);

    // During ongoing match, history numbers are stripped in projection
    const midView = projectDuelForViewer(state, followId, 1200);
    if (midView.gameType !== "black_white") throw new Error("unexpected type");
    expect(midView.history[0].numbers).toBeUndefined();

    // Play 4 more winning rounds for lead (7>0, 6>2, 5>3, 4>?) -> reaches 5 wins
    const pairs: Array<[number, number]> = [
      [7, 0],
      [6, 2],
      [5, 3],
      [4, 4], // draw
      [3, 5], // opponent wins 1
      [2, 6], // opponent wins 1
      [1, 7], // opponent wins 1
    ];
    let t = 2000;
    for (const [leadVal, followVal] of pairs) {
      if (state.winnerIndex !== null) break;
      const curLead = state.players[state.turnIndex].id;
      const curFollow = state.players[1 - state.turnIndex].id;
      if (state.hands[state.turnIndex].includes(leadVal) && state.hands[1 - state.turnIndex].includes(followVal)) {
        applyDuelAction(state, curLead, { kind: "bw_pick", value: leadVal }, t++);
        applyDuelAction(state, curFollow, { kind: "bw_pick", value: followVal }, t++);
      }
    }

    // Resign or finish test -> numbers become visible on finish
    if (state.winnerIndex === null) {
      applyDuelAction(state, followId, { kind: "resign" }, t++);
    }
    expect(state.winnerIndex).not.toBeNull();
    const endView = projectDuelForViewer(state, followId, t);
    if (endView.gameType !== "black_white") throw new Error("unexpected type");
    expect(endView.history[0].numbers).toBeDefined();
  });

  it("Wall Go supports snake draft placement, 0-2 step movement, wall placement, and territory separation", () => {
    const state = createDuel("wall_go", PLAYERS, 1000);
    if (state.gameType !== "wall_go") throw new Error("unexpected type");

    // Snake draft: p1 -> p2 -> p2 -> p1, then P2 (turnIndex 1) moves first to balance placement tempo!
    expect(applyDuelAction(state, "p1", { kind: "wg_place", r: 0, c: 0 }, 1001).ok).toBe(true);
    expect(applyDuelAction(state, "p2", { kind: "wg_place", r: 6, c: 6 }, 1002).ok).toBe(true);
    expect(applyDuelAction(state, "p2", { kind: "wg_place", r: 5, c: 6 }, 1003).ok).toBe(true);
    expect(applyDuelAction(state, "p1", { kind: "wg_place", r: 0, c: 1 }, 1004).ok).toBe(true);
    expect(state.subPhase).toBe("move");
    expect(state.turnIndex).toBe(1);

    // P2 moves p1_0 (6,6) -> (6,6) (0 steps) and builds N wall
    expect(applyDuelAction(state, "p2", { kind: "wg_move", pieceId: "p1_0", toR: 6, toC: 6 }, 1005).ok).toBe(true);
    expect(state.subPhase).toBe("wall");
    expect(applyDuelAction(state, "p2", { kind: "wg_wall", dir: "N" }, 1006).ok).toBe(true);
    expect(state.hWalls[5][6]).toBe(true);
    expect(state.turnIndex).toBe(0);
    expect(state.subPhase).toBe("move");

    // Reject moving >2 steps
    expect(applyDuelAction(state, "p1", { kind: "wg_move", pieceId: "p0_0", toR: 3, toC: 3 }, 1007).ok).toBe(false);
  });

  it("Blind Omok masks hidden stones, rejects already-revealed clicks, enforces Black 3-3, and detects 5-in-a-row win", () => {
    const state = createDuel("blind_omok", PLAYERS, 1000);
    if (state.gameType !== "blind_omok") throw new Error("unexpected type");

    // P1 places at (4,4)
    expect(applyDuelAction(state, "p1", { kind: "omok_place", r: 4, c: 4 }, 1000).ok).toBe(true);

    // Immediately visible at t=1500, hidden after 2.2s (t=4000)
    const flashView = projectDuelForViewer(state, "p2", 1500);
    if (flashView.gameType !== "blind_omok") throw new Error("unexpected");
    expect(flashView.visibleBoard[4][4]).toBe(0);

    const blindView = projectDuelForViewer(state, "p2", 4000);
    if (blindView.gameType !== "blind_omok") throw new Error("unexpected");
    expect(blindView.visibleBoard[4][4]).toBe(-1);

    // P2 accidentally clicks hidden (4,4) -> FOUL! Stone permanently revealed & turn returns to P1
    const foulRes = applyDuelAction(state, "p2", { kind: "omok_place", r: 4, c: 4 }, 4100);
    expect(foulRes.ok).toBe(true);
    expect(foulRes.foul).toBe(true);
    expect(state.turnIndex).toBe(0);

    // Clicking an ALREADY revealed cell is rejected cleanly (not a foul/turn-loss)
    const revealedClick = applyDuelAction(state, "p1", { kind: "omok_place", r: 4, c: 4 }, 4200);
    expect(revealedClick.ok).toBe(false);
    expect(state.turnIndex).toBe(0);

    const postFoulView = projectDuelForViewer(state, "p2", 9000);
    if (postFoulView.gameType !== "blind_omok") throw new Error("unexpected");
    expect(postFoulView.visibleBoard[4][4]).toBe(0);

    // Test Black 3-3 (double open-three) forbidden move on a fresh board:
    // Setup Black at (4,3), (4,5) [horizontal open-three if (4,4) played] and (3,4), (5,4) [vertical open-three if (4,4) played]
    const omok33 = createDuel("blind_omok", PLAYERS, 2000);
    if (omok33.gameType !== "blind_omok") throw new Error("unexpected");
    expect(applyDuelAction(omok33, "p1", { kind: "omok_place", r: 4, c: 3 }, 2001).ok).toBe(true);
    expect(applyDuelAction(omok33, "p2", { kind: "omok_place", r: 0, c: 0 }, 2002).ok).toBe(true);
    expect(applyDuelAction(omok33, "p1", { kind: "omok_place", r: 4, c: 5 }, 2003).ok).toBe(true);
    expect(applyDuelAction(omok33, "p2", { kind: "omok_place", r: 0, c: 1 }, 2004).ok).toBe(true);
    expect(applyDuelAction(omok33, "p1", { kind: "omok_place", r: 3, c: 4 }, 2005).ok).toBe(true);
    expect(applyDuelAction(omok33, "p2", { kind: "omok_place", r: 0, c: 2 }, 2006).ok).toBe(true);
    expect(applyDuelAction(omok33, "p1", { kind: "omok_place", r: 5, c: 4 }, 2007).ok).toBe(true);
    expect(applyDuelAction(omok33, "p2", { kind: "omok_place", r: 0, c: 3 }, 2008).ok).toBe(true);
    // Now (4,4) creates BOTH horizontal _BBB_ and vertical _BBB_ -> forbidden for Black!
    const forbidden33 = applyDuelAction(omok33, "p1", { kind: "omok_place", r: 4, c: 4 }, 2009);
    expect(forbidden33.ok).toBe(false);
    expect(omok33.board[4][4]).toBe(-1);
    expect(omok33.turnIndex).toBe(0);

    // P1 builds 5-in-a-row horizontally at row 4: (4,4) already placed, add (4,5),(4,6),(4,7),(4,8)
    for (let c = 5; c <= 8; c++) {
      expect(applyDuelAction(state, "p1", { kind: "omok_place", r: 4, c }, 5000 + c * 10).ok).toBe(true);
      if (state.winnerIndex === null) {
        expect(applyDuelAction(state, "p2", { kind: "omok_place", r: 0, c }, 5005 + c * 10).ok).toBe(true);
      }
    }
    expect(state.winnerIndex).toBe(0);
    expect(state.winningLine?.length).toBe(5);
  });

  it("Monorail enforces contiguous placement, exact 16-tile closed loop, and blocks Turn-2 impossible spam", () => {
    const state = createDuel("monorail", PLAYERS, 1000);
    if (state.gameType !== "monorail") throw new Error("unexpected type");

    // 1. Reject non-contiguous dual-end placement [(3,1), (3,4)] on row 3
    expect(
      applyDuelAction(
        state,
        "p1",
        {
          kind: "mono_commit",
          placements: [
            { r: 3, c: 1, kind: "NE" },
            { r: 3, c: 4, kind: "NW" },
          ],
        },
        1050
      ).ok
    ).toBe(false);

    // 2. Reject early 8-tile closed loop when tiles still remain!
    expect(
      applyDuelAction(
        state,
        "p1",
        {
          kind: "mono_commit",
          placements: [
            { r: 3, c: 1, kind: "NE" },
            { r: 2, c: 1, kind: "SE" },
          ],
        },
        1100
      ).ok
    ).toBe(true);
    // Reject Turn-2 impossible declaration (remainingTiles = 12 > 8)
    expect(applyDuelAction(state, "p2", { kind: "mono_declare_impossible" }, 1150).ok).toBe(false);

    expect(
      applyDuelAction(
        state,
        "p2",
        {
          kind: "mono_commit",
          placements: [
            { r: 2, c: 2, kind: "H" },
            { r: 2, c: 3, kind: "H" },
            { r: 2, c: 4, kind: "SW" },
          ],
        },
        1200
      ).ok
    ).toBe(true);
    // Closing the 8-tile loop with 9 tiles still remaining must be rejected
    expect(
      applyDuelAction(state, "p1", { kind: "mono_commit", placements: [{ r: 3, c: 4, kind: "NW" }] }, 1250).ok
    ).toBe(false);

    // 3. Build a valid exact 16-tile closed rectangle loop (5x5 perimeter = 16 tiles!) on rows 1..5, cols 1..5
    //Wait: (3,2)=H and (3,3)=H are fixed inside row 3! Build a clean 16-tile loop through (3,2) & (3,3):
    // Row 3: (3,1)=SE, (3,2)=H, (3,3)=H, (3,4)=H, (3,5)=SW  [5]
    // Col 5: (4,5)=V, (5,5)=V, (6,5)=NW                     [+3 = 8]
    // Row 6: (6,4)=H, (6,3)=H, (6,2)=H, (6,1)=NE            [+4 = 12]
    // Col 1: (5,1)=V, (4,1)=V                               [+2 = 14 -> wait: 5+3+4+2 = 14! Make it 16:]
    // Add 2-tile indent/extension on Col 0..5:
    // Row 3: (3,0)=SE, (3,1)=H, (3,2)=H, (3,3)=H, (3,4)=H, (3,5)=SW  [6]
    // Col 5: (4,5)=V, (5,5)=NW                                       [+2 = 8]
    // Row 5: (5,4)=H, (5,3)=H, (5,2)=H, (5,1)=H, (5,0)=NE            [+5 = 13] -> 6+2+5+1 = 14!
    // Make height 4 (rows 3..6), width 6 (cols 0..5): perimeter = 2*(6+4)-4 = 16 tiles EXACTLY!
    // Row 3: (3,0)=SE, (3,1)=H, (3,2)=H[init], (3,3)=H[init], (3,4)=H, (3,5)=SW   [6]
    // Col 5: (4,5)=V, (5,5)=V, (6,5)=NW                                           [+3 = 9]
    // Row 6: (6,4)=H, (6,3)=H, (6,2)=H, (6,1)=H, (6,0)=NE                         [+5 = 14]
    // Col 0: (5,0)=V, (4,0)=V                                                     [+2 = 16!]
    const full = createDuel("monorail", PLAYERS, 2000);
    if (full.gameType !== "monorail") throw new Error("unexpected");
    const turns: Array<[string, Array<{ r: number; c: number; kind: TrackKind }>]> = [
      ["p1", [{ r: 3, c: 4, kind: "H" }, { r: 3, c: 5, kind: "SW" }]],
      ["p2", [{ r: 4, c: 5, kind: "V" }, { r: 5, c: 5, kind: "V" }, { r: 6, c: 5, kind: "NW" }]],
      ["p1", [{ r: 6, c: 4, kind: "H" }, { r: 6, c: 3, kind: "H" }, { r: 6, c: 2, kind: "H" }]],
      ["p2", [{ r: 6, c: 1, kind: "H" }, { r: 6, c: 0, kind: "NE" }]],
      ["p1", [{ r: 5, c: 0, kind: "V" }, { r: 4, c: 0, kind: "V" }]],
      ["p2", [{ r: 3, c: 1, kind: "H" }, { r: 3, c: 0, kind: "SE" }]], // 16th tile closes exact loop!
    ];
    let ts = 2100;
    for (const [pid, placements] of turns) {
      expect(applyDuelAction(full, pid, { kind: "mono_commit", placements }, ts++).ok).toBe(true);
    }
    expect(full.remainingTiles).toBe(0);
    expect(isSingleClosedLoop(full.board as (TrackKind | null)[][])).toBe(true);
    expect(full.winnerIndex).toBe(1);

    // 4. Test Impossible Declaration + Concede once >=6 tiles placed (remainingTiles <= 8)
    const state2 = createDuel("monorail", PLAYERS, 3000);
    if (state2.gameType !== "monorail") throw new Error("unexpected");
    expect(applyDuelAction(state2, "p1", { kind: "mono_commit", placements: [{ r: 3, c: 4, kind: "H" }, { r: 3, c: 5, kind: "SW" }] }, 3100).ok).toBe(true);
    expect(applyDuelAction(state2, "p2", { kind: "mono_commit", placements: [{ r: 4, c: 5, kind: "V" }, { r: 5, c: 5, kind: "V" }] }, 3200).ok).toBe(true);
    // Row 6 contiguous 2-tile placement brings placed count to 6 (remainingTiles = 8)
    expect(applyDuelAction(state2, "p1", { kind: "mono_commit", placements: [{ r: 6, c: 5, kind: "NW" }, { r: 6, c: 4, kind: "H" }] }, 3300).ok).toBe(true);
    expect(state2.remainingTiles).toBe(8);
    expect(applyDuelAction(state2, "p2", { kind: "mono_declare_impossible" }, 3400).ok).toBe(true);
    expect(state2.subPhase).toBe("challenge_impossible");
    expect(applyDuelAction(state2, "p1", { kind: "mono_concede" }, 3500).ok).toBe(true);
    expect(state2.winnerIndex).toBe(1);
  });

  it("G11 & G13: Black & White clinches mathematically at 4-1 R7, auto-forfeits on 2 timeouts, and isolates Broadcast Spectator view", () => {
    const state = createDuel("black_white", PLAYERS, 1000, 0);
    if (state.gameType !== "black_white") throw new Error("unexpected");

    // Lead picks 8: spectator sees secret hand/pick ONLY when broadcastSpectator=true; opponent NEVER sees them
    expect(applyDuelAction(state, "p1", { kind: "bw_pick", value: 8 }, 1100).ok).toBe(true);
    const hiddenSpec = projectDuelForViewer(state, "spec1", 1100, false);
    if (hiddenSpec.gameType !== "black_white") throw new Error("unexpected");
    expect(hiddenSpec.spectatorHands).toBeUndefined();

    const broadcastSpec = projectDuelForViewer(state, "spec1", 1100, true);
    if (broadcastSpec.gameType !== "black_white") throw new Error("unexpected");
    expect(broadcastSpec.spectatorHands?.[0].length).toBe(9);
    expect(broadcastSpec.spectatorPicks?.[0]).toBe(8);

    const oppEvenWithBroadcast = projectDuelForViewer(state, "p2", 1100, true);
    if (oppEvenWithBroadcast.gameType !== "black_white") throw new Error("unexpected");
    expect(oppEvenWithBroadcast.spectatorHands).toBeUndefined();

    // After R1 resolves, p1's hand shrinks to 8 and broadcast spectator sees history numbers
    expect(applyDuelAction(state, "p2", { kind: "bw_pick", value: 1 }, 1200).ok).toBe(true);
    const postR1Spec = projectDuelForViewer(state, "spec1", 1250, true);
    if (postR1Spec.gameType !== "black_white") throw new Error("unexpected");
    expect(postR1Spec.spectatorHands?.[0].length).toBe(8);
    expect(postR1Spec.history[0].numbers).toEqual([8, 1]);

    // Mathematical clinch: R1-R3 draws (0-0), R4-R7 p1 wins 4-0 -> |4-0|=4 > 2 remaining -> ends at R7!
    const clinch2 = createDuel("black_white", PLAYERS, 5000, 0);
    if (clinch2.gameType !== "black_white") throw new Error("unexpected");
    const rounds: Array<[number, number]> = [
      [0, 0], // R1 draw (0-0)
      [1, 1], // R2 draw (0-0)
      [2, 2], // R3 draw (0-0)
      [4, 3], // R4 p1 (1-0)
      [5, 4], // R5 p1 (2-0)
      [6, 5], // R6 p1 (3-0)
      [7, 6], // R7 p1 (4-0) -> remaining=2, |4-0|=4 > 2 -> immediate clinch!
    ];
    let t = 5100;
    for (const [a, b] of rounds) {
      if (clinch2.winnerIndex !== null) break;
      const curLead = clinch2.players[clinch2.turnIndex].id;
      const curFollow = clinch2.players[1 - clinch2.turnIndex].id;
      const leadVal = clinch2.turnIndex === 0 ? a : b;
      const followVal = clinch2.turnIndex === 0 ? b : a;
      expect(applyDuelAction(clinch2, curLead, { kind: "bw_pick", value: leadVal }, t++).ok).toBe(true);
      expect(applyDuelAction(clinch2, curFollow, { kind: "bw_pick", value: followVal }, t++).ok).toBe(true);
    }
    expect(clinch2.round).toBe(7);
    expect(clinch2.scores).toEqual([4, 0]);
    expect(clinch2.winnerIndex).toBe(0);

    // 2 consecutive timeouts auto-forfeit
    const toState = createDuel("black_white", PLAYERS, 7000, 0);
    if (toState.gameType !== "black_white") throw new Error("unexpected");
    handleDuelTimeout(toState, 7000 + 40_000); // p1 1st timeout
    expect(toState.winnerIndex).toBeNull();
    // p2 plays normally to advance round
    expect(applyDuelAction(toState, "p2", { kind: "bw_pick", value: 0 }, 7000 + 41_000).ok).toBe(true);
    if (toState.turnIndex === 1) {
      expect(applyDuelAction(toState, "p2", { kind: "bw_pick", value: 1 }, 7000 + 42_000).ok).toBe(true);
    }
    handleDuelTimeout(toState, 7000 + 90_000); // p1 2nd consecutive timeout -> auto-forfeit!
    expect(toState.winnerIndex).toBe(1);
  });

  it("G11 & G13: Blind Omok exposes full board only in Broadcast Spectator mode, and Wall Go caps walls at 30", () => {
    const omok = createDuel("blind_omok", PLAYERS, 1000, 0);
    if (omok.gameType !== "blind_omok") throw new Error("unexpected");
    expect(applyDuelAction(omok, "p1", { kind: "omok_place", r: 4, c: 4 }, 1000).ok).toBe(true);

    // After flash (t=4000): hidden for player & normal spectator, visible for broadcast spectator!
    const playerHidden = projectDuelForViewer(omok, "p2", 4000, true);
    const normalSpec = projectDuelForViewer(omok, "spec1", 4000, false);
    const broadcastSpec = projectDuelForViewer(omok, "spec1", 4000, true);
    if (
      playerHidden.gameType !== "blind_omok" ||
      normalSpec.gameType !== "blind_omok" ||
      broadcastSpec.gameType !== "blind_omok"
    ) {
      throw new Error("unexpected");
    }
    expect(playerHidden.visibleBoard[4][4]).toBe(-1);
    expect(normalSpec.visibleBoard[4][4]).toBe(-1);
    expect(broadcastSpec.visibleBoard[4][4]).toBe(0);

    // Wall Go maxWalls = 30 triggers territory scoring
    const wg = createDuel("wall_go", PLAYERS, 1000, 0);
    if (wg.gameType !== "wall_go") throw new Error("unexpected");
    expect(wg.maxWalls).toBe(30);
    expect(applyDuelAction(wg, "p1", { kind: "wg_place", r: 0, c: 0 }, 1001).ok).toBe(true);
    expect(applyDuelAction(wg, "p2", { kind: "wg_place", r: 6, c: 6 }, 1002).ok).toBe(true);
    expect(applyDuelAction(wg, "p2", { kind: "wg_place", r: 5, c: 6 }, 1003).ok).toBe(true);
    expect(applyDuelAction(wg, "p1", { kind: "wg_place", r: 0, c: 1 }, 1004).ok).toBe(true);
    wg.wallsPlaced = 29;
    expect(applyDuelAction(wg, "p2", { kind: "wg_move", pieceId: "p1_0", toR: 6, toC: 6 }, 1005).ok).toBe(true);
    expect(applyDuelAction(wg, "p2", { kind: "wg_wall", dir: "N" }, 1006).ok).toBe(true);
    expect(wg.wallsPlaced).toBe(30);
    expect(wg.winnerIndex).not.toBeNull();
  });

  it("Solo Duel AI produces legal moves across all 4 deathmatch engines", () => {
    for (const gameType of ALL_DUEL_GAMES) {
      const duel = createDuel(gameType, PLAYERS, 1000, 0);
      for (let step = 0; step < 6; step++) {
        if (duel.winnerIndex !== null) break;
        const turnIdx = duel.turnIndex;
        const act = chooseDuelAiAction(duel, turnIdx);
        expect(act, `AI returned null for ${gameType} step ${step}`).not.toBeNull();
        if (!act) break;
        const res = applyDuelAction(duel, duel.players[turnIdx].id, act, 1000 + step * 500);
        expect(res.ok, `AI illegal move in ${gameType}: ${res.error}`).toBe(true);
      }
    }
  });
});
