import type { NavEvent } from '../core/inputMapping';
import type { ChallengeMetric, Medal } from '../game/Challenges';
import type { RunOutcome } from '../game/RunController';
import type { ScoreBreakdown } from '../game/Scoring';
import { el, fmtScore, Menu, Screen, type UiContext } from './dom';

export type ResultsChoice = 'continue' | 'again' | 'change' | 'title' | 'feedback';

/** A medal this run earned, for one line under the tally. */
export interface MedalAward {
  medal: Medal;
  name: string;
  metric: ChallengeMetric;
  value: number;
  /** Better than the stored best for this challenge. */
  isNew: boolean;
}

/** Everything about the run the panel shows besides the outcome itself. */
export interface ResultsView {
  /** Exit name, with the line for exits that have several. */
  exitName: string;
  zoneName: string | null;
  qualifies: boolean;
  /** Settings' Zen mode: exit, landing zone and air time only, no points, no medals. */
  zen: boolean;
  medals: MedalAward[];
  /** The line COPY RESULT puts on the clipboard. */
  shareText: string;
}

export interface TallyRow {
  label: string;
  points: number;
  /** Shown instead of a counted number (Zen rows). */
  text?: string;
}

/** The tally's lines before TOTAL. Zen keeps only where the run ended and how long it flew. */
export function tallyRows(b: ScoreBreakdown, zen: boolean, zoneName: string | null): TallyRow[] {
  if (zen) {
    return [
      { label: 'LANDING ZONE', points: 0, text: (zoneName ?? 'NONE').toUpperCase() },
      { label: 'AIR TIME', points: 0, text: `${b.airTimeS.toFixed(1)} S` },
    ];
  }
  return [
    { label: `DISTANCE ${fmtScore(b.distanceM)} M`, points: b.distanceScore },
    { label: `AIR TIME ${b.airTimeS.toFixed(1)} S`, points: b.airTimeScore },
    { label: 'PROXIMITY', points: b.proximityScore },
    { label: `NEAR MISSES ${b.nearMissCount}`, points: b.nearMissScore },
    { label: 'LANDING', points: b.landingScore },
    { label: 'BONUSES', points: b.bonusScore },
  ];
}

function metricText(metric: ChallengeMetric, v: number): string {
  switch (metric) {
    case 'zoneDistanceM':
      return `${Math.round(v)} M`;
    case 'flightTimeS':
    case 'airTimeS':
      return `${v.toFixed(1)} S`;
    case 'nearMisses':
      return String(v);
    default:
      return fmtScore(v);
  }
}

/** The one-line note under the tally: why the run ended the way it did. */
export function resultNote(o: RunOutcome, zen: boolean): string {
  if (o.breakdown.surface === 'water') return zen ? 'WET SUIT! THE SEA GOT YOU.' : 'WET SUIT! NO POINTS FOR SWIMMING.';
  if (o.reason === 'out-of-bounds') return 'YOU LEFT THE MAP. THE SEA GOT YOU.';
  // A canopy touchdown too fast to count as a landing ends as a crash; say why (playtest note 26).
  if (o.reason === 'crashed' && o.deployed && !o.lowPull && o.touchdown) return 'TOO FAST UNDER CANOPY. HOLD FLARE ON THE BEEP.';
  if (o.reason === 'crashed') return zen ? 'HARD CUT TO BLACK.' : 'HARD CUT TO BLACK. DISTANCE COUNTED HALF.';
  if (o.lowPull) return 'LOW PULL. THAT WAS CLOSE.';
  if (o.landingClass === 'hard') return 'HARD LANDING. HOLD FLARE ON THE BEEP.';
  if (o.breakdown.surface === 'land') return 'NOT IN A LANDING ZONE. LOOK FOR THE GREEN RINGS.';
  return '';
}

/** One line per medal, e.g. `GOLD  GLEN PINPOINT  4 M  NEW`. */
export function medalText(a: MedalAward): string {
  return `${a.medal.toUpperCase()}  ${a.name.toUpperCase()}  ${metricText(a.metric, a.value)}${a.isNew ? '  NEW' : ''}`;
}

/** Seconds the COPIED confirmation stays up. */
const COPIED_SHOW_S = 2;

/** Seconds the black WIPEOUT card holds before the tally. */
export const WIPEOUT_HOLD_S = 1.8;
/** Points counted per second on the tally, and the pause between lines. */
const COUNT_RATE = 2600;
const LINE_PAUSE_S = 0.25;
const COUNT_STEP = 10;

interface TallyLine {
  label: string;
  target: number;
  shown: number;
  row: HTMLElement;
  value: HTMLElement;
  text?: string;
}

/**
 * Results: the replay backdrop is the Game's job; this draws the tally panel (DISTANCE, AIR TIME,
 * PROXIMITY, LANDING, BONUSES, TOTAL counting up in steps, one tick per 100 points) and, for a
 * crash or leaving the map, the black WIPEOUT card first.
 */
export class ResultsScreen extends Screen {
  private readonly panel = el('div', 'panel tally');
  private readonly wipeout = el('div', 'wipeout');
  private readonly wipeTitle = el('div', 'card-w');
  private readonly body = el('div');
  private readonly menu: Menu;
  private lines: TallyLine[] = [];
  private lineIndex = 0;
  private pauseS = 0;
  private tickCarry = 0;
  private wipeLeftS = 0;
  private tallyDone = true;
  private qualifies = false;
  private zen = false;
  private shareText = '';
  private readonly copyNote = el('div', 'copy-note');
  /** Medal lines appear when the tally has finished counting, as its payoff. */
  private medalList: HTMLElement | null = null;
  private copiedLeftS = 0;
  private onBackdrop: (() => void) | null = null;

  constructor(
    ctx: UiContext,
    private readonly onChoose: (c: ResultsChoice) => void,
    private readonly showFeedback = false,
  ) {
    super(ctx, 'results');
    this.menu = new Menu([], (id) => (id === 'copy' ? this.copy() : this.onChoose(id as ResultsChoice)), ctx.bus);
    this.wipeout.appendChild(this.wipeTitle);
    this.root.append(this.panel, this.wipeout);
  }

  /** `onBackdrop` fires when the replay should start behind the panel. */
  present(outcome: RunOutcome, view: ResultsView, onBackdrop: () => void): void {
    this.qualifies = view.qualifies && !view.zen;
    this.zen = view.zen;
    this.shareText = view.shareText;
    this.onBackdrop = onBackdrop;
    const b = outcome.breakdown;
    this.panel.textContent = '';
    this.panel.appendChild(el('h2', '', view.exitName.toUpperCase()));
    this.body.textContent = '';
    this.panel.append(this.body);

    this.lines = tallyRows(b, view.zen, view.zoneName).map((r) => this.addLine(r.label, r.points, '', r.text));
    if (!view.zen) {
      const bonusList = el('div', 'bonus-list');
      if (b.bonuses.length === 0) bonusList.textContent = 'NO STYLE BONUSES';
      for (const x of b.bonuses) bonusList.appendChild(el('div', '', `${x.label}  +${x.points}`));
      this.lines[5].row.after(bonusList);
      this.lines.push(this.addLine('TOTAL', b.total, 'total'));
      this.medalList = null;
      if (view.medals.length > 0) {
        this.medalList = el('div', 'medal-list hidden');
        for (const m of view.medals) this.medalList.appendChild(el('div', `medal-line ${m.medal}`, medalText(m)));
        this.body.appendChild(this.medalList);
      }
    }

    const note = resultNote(outcome, this.zen);
    if (note) this.panel.appendChild(el('div', 'note', note));
    this.copyNote.textContent = '';
    this.copiedLeftS = 0;
    this.panel.appendChild(this.copyNote);
    this.panel.appendChild(this.menu.root);
    this.menu.root.style.visibility = 'hidden';

    this.lineIndex = 0;
    this.pauseS = 0.4;
    this.tickCarry = 0;
    this.tallyDone = false;
    this.pop(this.panel);

    const wipe = outcome.reason === 'crashed' || outcome.reason === 'out-of-bounds';
    this.wipeout.classList.toggle('show', wipe);
    this.panel.style.visibility = wipe ? 'hidden' : 'visible';
    if (wipe) {
      this.wipeTitle.textContent = '';
      this.wipeTitle.append(
        outcome.reason === 'out-of-bounds' ? 'OUT OF BOUNDS' : 'WIPEOUT',
        ...(view.zen ? [] : [el('small', '', 'RUN SCORED ANYWAY')]),
      );
      this.wipeLeftS = WIPEOUT_HOLD_S;
    } else {
      this.wipeLeftS = 0;
      this.onBackdrop?.();
    }
  }

  override update(dtS: number): void {
    if (this.copiedLeftS > 0) {
      this.copiedLeftS -= dtS;
      if (this.copiedLeftS <= 0) this.copyNote.textContent = '';
    }
    if (this.wipeLeftS > 0) {
      this.wipeLeftS -= dtS;
      if (this.wipeLeftS <= 0) {
        this.wipeout.classList.remove('show');
        this.panel.style.visibility = 'visible';
        this.pop(this.panel);
        this.onBackdrop?.();
      }
      return;
    }
    if (this.tallyDone) return;
    if (this.pauseS > 0) {
      this.pauseS -= dtS;
      return;
    }
    const line = this.lines[this.lineIndex];
    if (!line) return;
    if (line.target === 0) {
      this.finishLine(line);
      return;
    }
    const before = line.shown;
    line.shown = Math.min(line.target, line.shown + COUNT_RATE * dtS);
    const stepped =
      line.shown >= line.target ? line.target : Math.floor(line.shown / COUNT_STEP) * COUNT_STEP;
    line.value.textContent = fmtScore(stepped);
    this.tickCarry += line.shown - before;
    while (this.tickCarry >= 100) {
      this.tickCarry -= 100;
      this.ctx.bus.emit('tally-tick');
    }
    if (line.shown >= line.target) this.finishLine(line);
  }

  override handleNav(e: NavEvent): boolean {
    if (this.wipeLeftS > 0) {
      if (e === 'confirm' || e === 'skip') this.wipeLeftS = 0.001;
      return true;
    }
    if (!this.tallyDone) {
      if (e === 'confirm' || e === 'skip') this.finishAll();
      return true;
    }
    return this.menu.handleNav(e);
  }

  private addLine(label: string, target: number, cls = '', text?: string): TallyLine {
    const row = el('div', `line hidden ${cls}`);
    const value = el('span', 'v', text ?? '0');
    row.append(el('span', '', label), value);
    this.body.appendChild(row);
    return { label, target, shown: 0, row, value, text };
  }

  private finishLine(line: TallyLine): void {
    line.shown = line.target;
    line.value.textContent = line.text ?? fmtScore(line.target);
    line.row.classList.remove('hidden');
    this.lineIndex++;
    this.pauseS = LINE_PAUSE_S;
    const next = this.lines[this.lineIndex];
    if (next) next.row.classList.remove('hidden');
    else this.finishAll();
  }

  private finishAll(): void {
    for (const l of this.lines) {
      l.shown = l.target;
      l.value.textContent = l.text ?? fmtScore(l.target);
      l.row.classList.remove('hidden');
    }
    this.tallyDone = true;
    if (this.medalList) {
      this.medalList.classList.remove('hidden');
      this.ctx.bus.emit('stamp', { id: 'medal', label: 'MEDAL', points: 0 });
    }
    // FEEDBACK sits right after a run, when the opinion is fresh; it opens the form in a new tab and
    // leaves this screen as it is.
    // COPY RESULT sits beside FEEDBACK: both act on the run just flown and leave this screen as it is.
    const feedback = [
      ...(this.showFeedback ? [{ id: 'feedback', label: 'FEEDBACK' }] : []),
      { id: 'copy', label: 'COPY RESULT' },
    ];
    // A qualifying run still offers the other exits (playtest note 21): the Game saves the score
    // under the last initials when the player leaves without entering new ones.
    this.menu.setItems(
      this.qualifies
        ? [
            { id: 'continue', label: 'NEW HIGH SCORE!' },
            { id: 'again', label: 'JUMP AGAIN' },
            { id: 'change', label: 'CHANGE EXIT' },
            ...feedback,
            { id: 'title', label: 'TITLE' },
          ]
        : [
            { id: 'again', label: 'JUMP AGAIN' },
            { id: 'change', label: 'CHANGE EXIT' },
            ...feedback,
            { id: 'title', label: 'TITLE' },
          ],
    );
    this.menu.reset();
    this.menu.root.style.visibility = 'visible';
  }

  protected override onShow(): void {
    const first = this.lines[0];
    if (first) first.row.classList.remove('hidden');
  }

  /**
   * Puts the share line on the clipboard. Some in-app browsers and insecure pages have no clipboard
   * or refuse it; then the line is shown in the panel, selectable, to copy by hand.
   */
  private copy(): void {
    const text = this.shareText;
    const done = (): void => {
      this.copyNote.textContent = '';
      this.copyNote.appendChild(el('div', 'copied', 'COPIED'));
      this.copiedLeftS = COPIED_SHOW_S;
    };
    const fallback = (): void => {
      this.copiedLeftS = 0;
      this.copyNote.textContent = '';
      const line = el('div', 'share-text', text);
      this.copyNote.append(el('div', 'share-hint', 'COPY THIS LINE:'), line);
      const range = document.createRange();
      range.selectNodeContents(line);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    };
    try {
      if (!navigator.clipboard) fallback();
      else navigator.clipboard.writeText(text).then(done, fallback);
    } catch {
      fallback();
    }
  }
}
