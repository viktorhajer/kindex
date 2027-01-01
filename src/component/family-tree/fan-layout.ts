import { FamilyBranch } from '../../models/family-branch';
import { Person, Gender, fullName, lifeSpanWithDeceased } from '../../models/person';

const START = -2 * Math.PI / 3;
const END = 2 * Math.PI / 3;
const CENTER_RADIUS = 115;
const RING_WIDTH = 140;
const INNER_RING_WIDTH = 115;
const INNER_RING_COUNT = 3;

interface FanSlot {
  key: string;
  person?: Person;
  placeholder?: { childId: string; gender: Gender };
  start: number;
  end: number;
  ancestors: ReadonlySet<string>;
}

export interface FanSegment {
  key: string;
  person?: Person;
  placeholder?: { childId: string; gender: Gender };
  depth: number;
  path: string;
  namePath: string;
  yearsPath: string;
  labelTransform: string;
  labelWidth: number;
  fontSize: number;
  x: number;
  y: number;
}

export interface FanLayout {
  root?: Person;
  segments: FanSegment[];
  radius: number;
}

function point(radius: number, angle: number): [number, number] {
  return [radius * Math.sin(angle), -radius * Math.cos(angle)];
}

function arc(radius: number, start: number, end: number, reverse = false): string {
  const [x1, y1] = point(radius, reverse ? end : start);
  const [x2, y2] = point(radius, reverse ? start : end);
  return `M${x1},${y1} A${radius},${radius} 0 ${end - start > Math.PI ? 1 : 0} ${reverse ? 0 : 1} ${x2},${y2}`;
}

function horizontalLine(x: number, y: number, width: number): string {
  return `M${x - width / 2},${y} H${x + width / 2}`;
}

function radiusAtDepth(depth: number): number {
  return CENTER_RADIUS + Math.min(depth, INNER_RING_COUNT) * INNER_RING_WIDTH
    + Math.max(0, depth - INNER_RING_COUNT) * RING_WIDTH;
}

function sector(inner: number, outer: number, start: number, end: number): string {
  const [x, y] = point(inner, end);
  return `${arc(outer, start, end)} L${x},${y} ${arc(inner, start, end, true).replace(/^M/, 'L')} Z`;
}

export function buildFanLayout(persons: Person[], rootId: string | null, branch: FamilyBranch | null): FanLayout {
  const byId = new Map(persons.map((person) => [person.id, person]));
  const root = byId.get(branch?.personId ?? rootId ?? '');
  if (!root) return { segments: [], radius: CENTER_RADIUS };

  const limit = branch?.generations ?? Infinity;
  const levels: FanSlot[][] = [[{
    key: 'root', person: root, start: START, end: END, ancestors: new Set([root.id]),
  }]];
  while (levels.length - 1 < limit) {
    const previous = levels[levels.length - 1];
    if (!previous.some((slot) => slot.person)) break;
    const next: FanSlot[] = [];
    for (const slot of previous) {
      if (!slot.person) {
        next.push({ ...slot, placeholder: undefined });
        continue;
      }
      const midpoint = (slot.start + slot.end) / 2;
      for (const [gender, id, start, end] of [
        ['male', slot.person.fatherId, slot.start, midpoint],
        ['female', slot.person.motherId, midpoint, slot.end],
      ] as const) {
        const parent = id && !slot.ancestors.has(id) ? byId.get(id) : undefined;
        const ancestors = new Set(slot.ancestors);
        if (parent) ancestors.add(parent.id);
        next.push({
          key: `${slot.key}-${gender}`, person: parent,
          placeholder: !id ? { childId: slot.person.id, gender } : undefined,
          start, end, ancestors,
        });
      }
    }
    levels.push(next);
  }
  // Ne keletkezzen külön, teljesen üres külső generáció, kivéve a szülői helyeket.
  if (levels.length > 2 && !levels[levels.length - 1].some((slot) => slot.person)) levels.pop();

  const segments: FanSegment[] = [];
  for (let depth = 1; depth < levels.length; depth++) {
    const inner = radiusAtDepth(depth - 1);
    const outer = radiusAtDepth(depth);
    const ringWidth = outer - inner;
    const radius = (inner + outer) / 2;
    for (const slot of levels[depth]) {
      const angle = (slot.start + slot.end) / 2;
      const horizontalLabel = Math.abs(angle) >= Math.PI / 2 - 1e-8;
      const [x, y] = point(radius, angle);
      const angleDegrees = angle * 180 / Math.PI;
      const rotation = angleDegrees - 90 + (angleDegrees < 0 ? 180 : 0);
      const arcWidth = radius * (slot.end - slot.start);
      const uprightStart = Math.max(slot.start, -Math.PI / 2);
      const uprightEnd = Math.min(slot.end, Math.PI / 2);
      const labelHalfAngle = Math.min(angle - uprightStart, uprightEnd - angle);
      const labelStart = angle - labelHalfAngle;
      const labelEnd = angle + labelHalfAngle;
      const labelWidth = Math.max(1, depth <= 3
        ? horizontalLabel ? ringWidth - 24 : (radius - 12) * (labelEnd - labelStart) - 16
        : ringWidth - 18);
      segments.push({
        ...slot, depth, x, y,
        path: sector(inner, outer, slot.start, slot.end),
        namePath: horizontalLabel
          ? horizontalLine(x, y - 3, labelWidth + 16)
          : arc(radius + 7, labelStart, labelEnd),
        yearsPath: horizontalLabel
          ? horizontalLine(x, y + 15, labelWidth + 16)
          : arc(radius - 12, labelStart, labelEnd),
        labelTransform: `translate(${x},${y}) rotate(${rotation})`,
        labelWidth,
        fontSize: Math.min(15, Math.max(4, arcWidth / 2.5)),
      });
    }
  }
  return { root, segments, radius: radiusAtDepth(levels.length - 1) };
}

export function fanTextWidth(person: Person, years: boolean, size: number, context: CanvasRenderingContext2D | null): number {
  const text = years ? lifeSpanWithDeceased(person) : fullName(person);
  if (!context) return text.length * size * 0.6;
  context.font = `${years ? '400' : '600'} ${size}px system-ui, sans-serif`;
  return context.measureText(text).width;
}
