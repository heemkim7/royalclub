import { useEffect, useRef } from 'react';
import { evaluateBlackjackHand } from '../games/blackjack';
import { GOSTOP_BOMB_PASS_CARD_ID } from '../games/gostop';
import { findValidLexioMoves } from '../games/lexio';
import { isValidLiarsBid } from '../games/liarsDice';
import { findValidPresidentMoves } from '../games/president';
import { pickBestSeotdaPairFrom3 } from '../games/seotda';
import { decideSkullKingBotBid, decideSkullKingBotCard } from '../games/skullKing';
import type { AnyGameSnapshot } from '../games/snapshotTypes';
import { evaluateYachtCategory, YACHT_CATEGORIES } from '../games/yachtDice';
import type { ActionKind } from '../poker/types';

export interface AutoPlayActions {
  sendAction: (action: ActionKind, amount?: number) => void;
  sendSevenChoice: (discardIndex: number, openIndex: number) => void;
  sendSeotdaPick2: (indices: [number, number]) => void;
  sendGostopPlay: (cardId: string) => void;
  sendGostopChooseFloor: (cardId: string) => void;
  sendGostopDecision: (decision: 'GO' | 'STOP') => void;
  sendLiarsBid: (count: number, face: number) => void;
  sendLiarsChallenge: () => void;
  sendYachtRoll: () => void;
  sendYachtSelect: (category: string) => void;
  sendPresidentPlay: (cardIds: string[]) => void;
  sendPresidentPass: () => void;
  sendLexioPlay: (tileIds: string[]) => void;
  sendLexioPass: () => void;
  sendBlackjackBet: (amount?: number) => void;
  sendBlackjackAction: (action: 'HIT' | 'STAND' | 'DOUBLE' | 'SPLIT') => void;
  sendOneCardPlay: (cardId: string) => void;
  sendOneCardDraw: () => void;
  sendOneCardSuit: (suit: 's' | 'h' | 'd' | 'c') => void;
  sendLiarWordChecked: () => void;
  sendLiarHint: (hint: string) => void;
  sendLiarVote: (targetSeatIndex: number) => void;
  sendLiarGuess: (guess: string) => void;
  sendMarbleRoll: (payBail?: boolean) => void;
  sendMarbleBuy: (targetLevel: number) => void;
  sendMarbleKeyOk: () => void;
  sendMarbleTravel: (targetTileIndex: number) => void;
  sendSkullKingBid: (bid: number) => void;
  sendSkullKingPlay: (cardId: string) => void;
  sendCatchMindWord: (choiceIndex: number) => void;
}

interface UseAutoPlayParams {
  enabled: boolean;
  snapshot: AnyGameSnapshot | null;
  actions: AutoPlayActions;
}

const AUTO_DELAY_MS = 750;

export function useAutoPlay({ enabled, snapshot, actions }: UseAutoPlayParams): void {
  const lastFiredKeyRef = useRef<string | null>(null);
  const actionsRef = useRef(actions);
  actionsRef.current = actions;

  useEffect(() => {
    if (!enabled || !snapshot || snapshot.paused || snapshot.youSeatIndex < 0) {
      lastFiredKeyRef.current = null;
      return;
    }

    const g = snapshot;
    const youIdx = g.youSeatIndex;
    let turnKey: string | null = null;
    let run: (() => void) | null = null;

    if (g.gameType === 'holdem') {
      const seat = g.seats[youIdx];
      if (g.street !== 'WAITING' && g.street !== 'SHOWDOWN' && seat?.isTurn && g.validActions) {
        const va = g.validActions;
        turnKey = `holdem:${g.handNumber}:${g.street}:${youIdx}:${g.currentBet}:${g.pots[0]?.amount ?? 0}`;
        run = () => {
          if (va.canCheck) actionsRef.current.sendAction('CHECK');
          else if (va.canCall) actionsRef.current.sendAction('CALL');
          else if (va.canFold) actionsRef.current.sendAction('FOLD');
        };
      }
    } else if (g.gameType === 'seven_poker') {
      const seat = g.seats[youIdx];
      if (g.phase === 'CHOICE' && seat && !seat.folded && !seat.choiceDone && seat.cards.length >= 4) {
        turnKey = `seven_choice:${g.handNumber}:${youIdx}`;
        run = () => {
          // Pick lowest rank card to discard and highest openable card to show
          const withRank = seat.cards.map((c, idx) => ({ idx, rank: c.card?.rank ?? 0 }));
          withRank.sort((a, b) => a.rank - b.rank);
          const discardIdx = withRank[0]?.idx ?? 0;
          const openIdx = withRank[withRank.length - 1]?.idx ?? 1;
          actionsRef.current.sendSevenChoice(discardIdx, openIdx === discardIdx ? (discardIdx + 1) % 4 : openIdx);
        };
      } else if (
        g.phase !== 'WAITING' &&
        g.phase !== 'SHOWDOWN' &&
        g.phase !== 'CHOICE' &&
        g.currentTurnIndex === youIdx &&
        g.validActions
      ) {
        const va = g.validActions;
        turnKey = `seven_bet:${g.handNumber}:${g.phase}:${g.currentBet}:${g.totalPot}`;
        run = () => {
          if (va.canCheck) actionsRef.current.sendAction('CHECK');
          else if (va.canCall) actionsRef.current.sendAction('CALL');
          else if (va.canFold) actionsRef.current.sendAction('FOLD');
        };
      }
    } else if (g.gameType === 'seotda_2' || g.gameType === 'seotda_3') {
      const seat = g.seats[youIdx];
      if (g.phase === 'PICK_2' && seat && !seat.folded && !seat.chosenIndices && seat.cards && seat.cards.length === 3) {
        turnKey = `seotda_pick:${g.handNumber}:${youIdx}`;
        run = () => {
          const best = g.yourBestPairIndices ?? pickBestSeotdaPairFrom3(seat.cards!).indices;
          actionsRef.current.sendSeotdaPick2(best);
        };
      } else if (
        (g.phase === 'BET_1' || g.phase === 'BET_2') &&
        g.currentTurnIndex === youIdx &&
        g.validActions
      ) {
        const va = g.validActions;
        turnKey = `seotda_bet:${g.handNumber}:${g.phase}:${g.currentBet}:${g.totalPot}`;
        run = () => {
          if (va.canCheck) actionsRef.current.sendAction('CHECK');
          else if (va.canCall) actionsRef.current.sendAction('CALL');
          else if (va.canFold) actionsRef.current.sendAction('FOLD');
        };
      }
    } else if (g.gameType === 'gostop') {
      const seat = g.seats[youIdx];
      if (g.turnSeatIndex === youIdx && seat) {
        if ((g.phase === 'CHOOSE_FLOOR_HAND' || g.phase === 'CHOOSE_FLOOR_FLIP') && g.pending && g.pending.floorChoices.length > 0) {
          turnKey = `gostop_floor:${g.handNumber}:${g.phase}:${g.pending.floorChoices.map((c) => c.id).join(',')}`;
          run = () => actionsRef.current.sendGostopChooseFloor(g.pending!.floorChoices[0].id);
        } else if (g.phase === 'GO_STOP_DECISION') {
          turnKey = `gostop_dec:${g.handNumber}:${seat.score.baseScore}:${seat.goCount}`;
          run = () => actionsRef.current.sendGostopDecision('STOP');
        } else if (
          g.phase === 'PLAY_HAND' &&
          ((seat.hand && seat.hand.length > 0) || (seat.bombPassCount ?? 0) > 0)
        ) {
          const handKey = (seat.hand ?? []).map((c) => c.id).join(',');
          turnKey = `gostop_play:${g.handNumber}:${handKey}:${seat.bombPassCount ?? 0}:${g.deckCount}`;
          run = () => {
            if (seat.hand && seat.hand.length > 0) {
              const floorMonths = new Set(g.floor.map((c) => c.month));
              const matching = seat.hand.find((c) => floorMonths.has(c.month));
              const chosen = matching ?? seat.hand[0];
              actionsRef.current.sendGostopPlay(chosen.id);
            } else if ((seat.bombPassCount ?? 0) > 0) {
              actionsRef.current.sendGostopPlay(GOSTOP_BOMB_PASS_CARD_ID);
            }
          };
        }
      }
    } else if (g.gameType === 'liars_dice') {
      const seat = g.seats[youIdx];
      if (g.phase === 'BIDDING' && g.currentTurnIndex === youIdx && seat && seat.dice) {
        const cur = g.currentBid;
        const halfRule = Boolean(g.rules?.halfRuleForOnes);
        turnKey = `liars:${g.matchNumber}:${g.roundNumber}:${cur ? `${cur.quantity}x${cur.face}` : 'init'}`;
        run = () => {
          if (!cur) {
            const freq = new Map<number, number>();
            for (const d of seat.dice!) freq.set(d, (freq.get(d) ?? 0) + 1);
            let bestFace = seat.dice![0] ?? 2;
            let bestCnt = 0;
            for (const [f, c] of freq.entries()) {
              if (c > bestCnt) {
                bestCnt = c;
                bestFace = f;
              }
            }
            actionsRef.current.sendLiarsBid(Math.max(1, Math.min(g.totalDiceCount, bestCnt)), bestFace);
          } else if (cur.quantity >= Math.max(2, Math.ceil(g.totalDiceCount * 0.42))) {
            actionsRef.current.sendLiarsChallenge();
          } else if (cur.face < 6 && isValidLiarsBid(cur, cur.quantity, cur.face + 1, g.totalDiceCount, halfRule)) {
            actionsRef.current.sendLiarsBid(cur.quantity, cur.face + 1);
          } else {
            const nextQty = cur.face === 1 && halfRule ? cur.quantity * 2 + 1 : cur.quantity + 1;
            if (isValidLiarsBid(cur, nextQty, 2, g.totalDiceCount, halfRule)) {
              actionsRef.current.sendLiarsBid(nextQty, 2);
            } else {
              actionsRef.current.sendLiarsChallenge();
            }
          }
        };
      }
    } else if (g.gameType === 'yacht_dice') {
      const seat = g.seats[youIdx];
      if (g.phase === 'PLAYING' && g.currentTurnIndex === youIdx && seat) {
        turnKey = `yacht:${g.matchNumber}:${g.roundNumber}:${g.rollsLeft}:${g.dice.join('')}`;
        run = () => {
          if (g.rollsLeft > 0 && g.rollsUsed === 0) {
            actionsRef.current.sendYachtRoll();
            return;
          }
          const openCats = YACHT_CATEGORIES.filter((c) => typeof seat.scores[c.id] !== 'number');
          if (openCats.length === 0) return;
          let best = openCats[0].id;
          let bestScore = -1;
          for (const cat of openCats) {
            const sc = evaluateYachtCategory(g.dice, cat.id);
            if (sc > bestScore) {
              bestScore = sc;
              best = cat.id;
            }
          }
          if (g.rollsLeft > 0 && bestScore < 20) {
            actionsRef.current.sendYachtRoll();
          } else {
            actionsRef.current.sendYachtSelect(best);
          }
        };
      }
    } else if (g.gameType === 'president') {
      const seat = g.seats[youIdx];
      if (g.phase === 'PLAYING' && g.currentTurnIndex === youIdx && seat && seat.hand && seat.hand.length > 0) {
        const trickKey = g.currentTrick ? g.currentTrick.cards.map((c) => c.id).join(',') : 'lead';
        turnKey = `president:${g.handNumber}:${seat.hand.length}:${trickKey}`;
        run = () => {
          const moves = findValidPresidentMoves(seat.hand!, g.currentTrick, g.revolution);
          if (moves.length > 0) {
            actionsRef.current.sendPresidentPlay(moves[0].map((c) => c.id));
          } else if (g.currentTrick) {
            actionsRef.current.sendPresidentPass();
          }
        };
      }
    } else if (g.gameType === 'lexio') {
      const seat = g.seats[youIdx];
      if (g.phase === 'PLAYING' && g.currentTurnIndex === youIdx && seat && seat.hand && seat.hand.length > 0) {
        const trickKey = g.currentTrick ? g.currentTrick.tiles.map((t) => t.id).join(',') : 'lead';
        turnKey = `lexio:${g.handNumber}:${seat.hand.length}:${trickKey}:${g.mustPlayCloud3 ? 1 : 0}`;
        run = () => {
          const moves = findValidLexioMoves(seat.hand!, g.currentTrick, g.maxNumberInDeck, g.mustPlayCloud3);
          if (moves.length > 0) {
            actionsRef.current.sendLexioPlay(moves[0].map((t) => t.id));
          } else if (g.currentTrick) {
            actionsRef.current.sendLexioPass();
          }
        };
      }
    } else if (g.gameType === 'blackjack') {
      const seat = g.seats[youIdx];
      if (g.phase === 'BETTING' && seat && seat.inRound && !seat.betConfirmed) {
        turnKey = `bj_bet:${g.handNumber}:${youIdx}`;
        run = () => actionsRef.current.sendBlackjackBet(seat.pendingBet || g.ante);
      } else if (g.phase === 'PLAYING' && g.currentTurnIndex === youIdx && seat) {
        const hand = seat.hands[seat.activeHandIndex];
        if (hand) {
          turnKey = `bj_play:${g.handNumber}:${seat.activeHandIndex}:${hand.cards.length}`;
          run = () => {
            const ev = evaluateBlackjackHand(hand.cards, seat.hands.length === 1);
            actionsRef.current.sendBlackjackAction(ev.total >= 17 ? 'STAND' : 'HIT');
          };
        }
      }
    } else if (g.gameType === 'onecard') {
      const seat = g.seats[youIdx];
      if (g.phase === 'SUIT_PICK' && g.pendingSuitSeatIndex === youIdx) {
        turnKey = `oc_suit:${g.handNumber}:${g.deckCount}`;
        run = () => actionsRef.current.sendOneCardSuit('s');
      } else if (g.phase === 'PLAYING' && g.currentTurnIndex === youIdx && seat) {
        turnKey = `oc_play:${g.handNumber}:${seat.handCount}:${g.topCard?.id ?? ''}:${g.attackPending}`;
        run = () => {
          if (g.playableCardIds.length > 0) {
            actionsRef.current.sendOneCardPlay(g.playableCardIds[0]);
          } else {
            actionsRef.current.sendOneCardDraw();
          }
        };
      }
    } else if (g.gameType === 'liar_game') {
      const seat = g.seats[youIdx];
      if (g.phase === 'WORD_CHECK' && seat && seat.inRound && !seat.checkedWord) {
        turnKey = `liar_chk:${g.handNumber}:${youIdx}`;
        run = () => actionsRef.current.sendLiarWordChecked();
      } else if (g.phase === 'HINTING' && g.currentTurnIndex === youIdx) {
        turnKey = `liar_hint:${g.handNumber}:${youIdx}`;
        run = () =>
          actionsRef.current.sendLiarHint(
            g.youAreLiar ? '사람마다 취향이 조금씩 달라지는 편이에요.' : '생각보다 우리 일상에서 자주 접하게 됩니다.'
          );
      } else if (g.phase === 'VOTING' && seat && seat.inRound && seat.votedTargetIndex === null) {
        const target = g.seats.find((s) => s && s.inRound && s.seatIndex !== youIdx);
        if (target) {
          turnKey = `liar_vote:${g.handNumber}:${youIdx}`;
          run = () => actionsRef.current.sendLiarVote(target.seatIndex);
        }
      } else if (g.phase === 'LIAR_GUESS' && g.liarSeatIndex === youIdx && g.candidateWords.length > 0) {
        turnKey = `liar_guess:${g.handNumber}`;
        run = () => actionsRef.current.sendLiarGuess(g.candidateWords[0]);
      }
    } else if (g.gameType === 'bluemarble') {
      const seat = g.seats[youIdx];
      if (g.currentTurnIndex === youIdx && seat) {
        if (g.phase === 'ROLL_DICE') {
          turnKey = `mb_roll:${g.matchNumber}:${g.roundNumber}:${seat.position}:${g.extraTurnPending ? 1 : 0}`;
          run = () => actionsRef.current.sendMarbleRoll(false);
        } else if (g.phase === 'BUY_OR_BUILD') {
          const tile = g.board[seat.position];
          turnKey = `mb_buy:${g.matchNumber}:${g.roundNumber}:${seat.position}`;
          run = () => {
            if (tile && tile.ownerSeatIndex === null && seat.chips >= tile.landCostMult * g.ante * 1.4) {
              actionsRef.current.sendMarbleBuy(1);
            } else {
              actionsRef.current.sendMarbleBuy(0);
            }
          };
        } else if (g.phase === 'GOLDEN_KEY_MODAL') {
          turnKey = `mb_key:${g.matchNumber}:${g.roundNumber}:${seat.position}`;
          run = () => actionsRef.current.sendMarbleKeyOk();
        } else if (g.phase === 'WORLD_TRAVEL') {
          turnKey = `mb_travel:${g.matchNumber}:${g.roundNumber}`;
          run = () => actionsRef.current.sendMarbleTravel(0);
        }
      }
    } else if (g.gameType === 'skull_king') {
      const seat = g.seats[youIdx];
      if (g.phase === 'BIDDING' && seat && seat.inRound && !seat.bidSubmitted && seat.hand) {
        turnKey = `sk_bid:${g.matchNumber}:${g.roundNumber}:${youIdx}`;
        run = () => {
          const fakeState = { roundNumber: g.roundNumber, seats: [{ hand: seat.hand! }] };
          const bid = decideSkullKingBotBid(fakeState as Parameters<typeof decideSkullKingBotBid>[0], 0);
          actionsRef.current.sendSkullKingBid(bid);
        };
      } else if (g.phase === 'PLAYING' && g.currentTurnIndex === youIdx && seat && seat.inRound) {
        turnKey = `sk_play:${g.matchNumber}:${g.roundNumber}:${g.trickNumber}:${seat.handCount}:${g.currentTrick.length}`;
        run = () => {
          const cardId =
            g.playableCardIds[0] ??
            (seat.hand && seat.hand.length > 0
              ? decideSkullKingBotCard(
                  {
                    roundNumber: g.roundNumber,
                    trickNumber: g.trickNumber,
                    currentTrick: g.currentTrick,
                    seats: g.seats.map((s) => (s ? { ...s, hand: s.hand ?? [] } : null)),
                  } as Parameters<typeof decideSkullKingBotCard>[0],
                  youIdx
                )
              : '');
          if (cardId) actionsRef.current.sendSkullKingPlay(cardId);
        };
      }
    } else if (g.gameType === 'catch_mind') {
      if (g.phase === 'WORD_SELECT' && g.drawerSeatIndex === youIdx && g.wordChoices && g.wordChoices.length > 0) {
        turnKey = `cm_word:${g.matchNumber}:${g.roundNumber}`;
        run = () => actionsRef.current.sendCatchMindWord(0);
      }
    } else if (g.gameType === 'indian_poker') {
      if (g.phase === 'BETTING' && g.currentTurnIndex === youIdx) {
        const va = g.validActions;
        turnKey = `ip:${g.handNumber}:${g.currentBet}`;
        run = () => {
          if (va.canCheck) actionsRef.current.sendAction('CHECK');
          else if (va.canCall) actionsRef.current.sendAction('CALL');
          else actionsRef.current.sendAction('FOLD');
        };
      }
    }

    if (!turnKey || !run) {
      lastFiredKeyRef.current = null;
      return;
    }

    if (lastFiredKeyRef.current === turnKey) return;

    const timer = window.setTimeout(() => {
      if (lastFiredKeyRef.current === turnKey) return;
      lastFiredKeyRef.current = turnKey;
      run?.();
    }, AUTO_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [enabled, snapshot]);
}
