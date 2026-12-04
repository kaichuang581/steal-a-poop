import { useEffect, useRef, useState } from 'react';
import { rejectMessage } from '../../lib/messages';
import { useStore } from '../../state/store';
import type { MessageView } from '../model/types';
import { fuseLit } from '../model/turnClock';
import { everydayIdeas } from '../tour/ideas';
import { neededLetter } from '../../engine/raid/chain';
import { barEmptiesOn, barTakesKeys, raidBarStage } from './raidBar';

/**
 * The classic InputBar's behaviour, kept as local state the same way: typed text, the typo fix (submit the same text
 * again to confirm, edit to cancel), rejection messages, and tutorial hints. Calls only the store's existing act().
 */
export function useWordInput() {
  const game = useStore((s) => s.game)!;
  const act = useStore((s) => s.act);
  const mode = useStore((s) => s.mode);
  const mySeat = useStore((s) => s.mySeat);
  // Whether the fuse is lit, not the clock itself: the clock moves every frame and would render the table every frame.
  const lit = useStore(fuseLit);
  const suggest = useStore((s) => s.suggest);
  const dict = useStore((s) => s.dict);
  const [typed, setTyped] = useState('');
  const [hint, setHint] = useState('');
  const [ideas, setIdeas] = useState<string[]>([]);
  const [fix, setFix] = useState<{ from: string; to: string } | null>(null);
  // Bumps on every accepted word of yours, for the bar's flash.
  const [acceptKey, setAcceptKey] = useState(0);
  // The last word sent back and why (the engine's reason), for Practice's coach to say so.
  const [reject, setReject] = useState<{ reason: string; word: string; key: number } | null>(null);

  const playing = game.phase === 'playing' && !!game.turn;
  // A Wolf Raid's race (src/engine/raid): everyone types at once, each word onto your own chain, starting with the raid
  // letter and then the last letter of your last word. The same bar and keys as a turn.
  const raid = game.phase === 'raid' ? game.raid ?? null : null;
  const raiding = !!raid && raid.phase === 'race' && raid.sheep.some((x) => x.seat === mySeat && !x.gone);
  const myChain = raid?.entries.find((e) => e.seat === mySeat)?.words ?? [];
  const raidLetter = raid ? neededLetter(myChain, raid.letter) : '';
  // Yours once your fuse is lit: in the beat after a bomb has gone off a word can be typed ahead, not sent.
  const myTurn = raiding || (playing && game.turn!.seat === mySeat && lit);
  const learning = mode === 'tour';

  useEffect(() => setIdeas([]), [game.turn?.seat]);
  // Every way into and out of a raid empties the bar (docs/raid/look/07, section 2: letters typed in the raid stayed in
  // the normal round and could not be deleted). Going in, a word half typed for the table is not the raid's; through the
  // warning a word typed ahead is kept for the race; when the race ends (time up, a raid nobody won, a raid called off,
  // the game over) whatever was not sent is thrown away; and coming back to the table the bar starts empty.
  const raidStage = raidBarStage(game);
  const lastStage = useRef(raidStage);
  useEffect(() => {
    if (barEmptiesOn(lastStage.current, raidStage)) { setTyped(''); setFix(null); setHint(''); }
    lastStage.current = raidStage;
  }, [raidStage]);
  // Between the race and the table (the result, the choice, the fleece) the bar is hidden: nothing typed there is kept.
  const typing = barTakesKeys(raidStage);
  useEffect(() => {
    if (!hint) return;
    const id = setTimeout(() => setHint(''), 2500);
    return () => clearTimeout(id);
  }, [hint]);

  const send = async (type: 'play') => {
    const word = typed.trim();
    if (!word) return;
    const confirmed = fix !== null && word.toLowerCase() === fix.from;
    const res = await act({ type, seat: mySeat, word: confirmed ? fix.to : word });
    if (res?.suggestion) {
      setFix({ from: word.toLowerCase(), to: res.suggestion });
      setHint('');
      return;
    }
    setFix(null);
    if (res?.reason) { setHint(rejectMessage(res.reason, game.chainLetter)); if (!res.accepted) setReject({ reason: res.reason, word, key: Date.now() }); }
    if (res?.accepted) {
      setTyped('');
      if (!res.reason) setAcceptKey((k) => k + 1);
    }
  };
  // A raid word: right, it joins your chain; wrong (not a word, the wrong letter, already in your chain), the bar shakes,
  // the word is cleared and your chain stays as it was. A mistake costs only time (plan 1.4).
  const sendRaid = async () => {
    const word = typed.trim();
    if (!word) return;
    const res = await act({ type: 'raidWord', seat: mySeat, word });
    setTyped('');
    setFix(null);
    if (res?.accepted) { setAcceptKey((k) => k + 1); return; }
    if (res?.reason) {
      setHint(res.reason === 'already_used' ? 'Already in your chain.' : rejectMessage(res.reason, raidLetter));
      setReject({ reason: res.reason, word, key: Date.now() });
    }
  };
  const submit = () => {
    if (raiding) void sendRaid();
    else if (myTurn) void send('play');
  };
  const onChange = (next: string) => {
    if (!typing) return;
    setTyped(next);
    if (fix && next.trim().toLowerCase() !== fix.from) setFix(null);
  };

  const message: MessageView | null = fix
    ? { kind: 'typo', text: fix.from, fix: fix.to }
    : hint
      ? { kind: 'invalid', text: hint }
      : null;

  return {
    game, typed, onChange, submit, message, ideas, learning, myTurn, acceptKey, reject, raiding, raidLetter,
    // Everyday words when the tutorial has its list in (tour/ideas.ts); the engine's picker until then.
    hintIdeas: () => setIdeas((dict && everydayIdeas(dict, game, 3)) || suggest(3)),
    useIdea: (w: string) => setTyped(w),
  };
}
