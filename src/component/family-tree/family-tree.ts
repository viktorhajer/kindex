import { Component, ElementRef, HostListener, afterNextRender, computed, effect, inject, output, signal, viewChild } from '@angular/core';
import { Avatar } from '../avatar/avatar';
import { HierarchyPointNode, hierarchy, tree } from 'd3-hierarchy';
import { select } from 'd3-selection';
import 'd3-transition';
import { ZoomBehavior, ZoomTransform, zoom, zoomIdentity } from 'd3-zoom';
import { Gender, Person, TreeNode, fullName, lifeSpanWithDeceased } from '../../models/person';
import { formatNoteDate, newestNoteFirst } from '../../models/person-note';
import { ImageService } from '../../services/image.service';
import { PersonService } from '../../services/person.service';
import { FanSegment, buildFanLayout, fanTextWidth } from './fan-layout';

export const CARD_WIDTH = 220;
export const CARD_HEIGHT = 64;
const ROW_SPACING = 84;
const COLUMN_SPACING = 290;
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2;
const FIT_MARGIN = 32;
const FOCUS_ZOOM = 1.3;

interface Link {
  key: string;
  path: string;
  sourceCount: number;
  midpointX: number;
  midpointY: number;
  countRadius: number;
  persons: [Person, Person] | null;
}

@Component({
  selector: 'app-family-tree',
  imports: [Avatar],
  templateUrl: './family-tree.html',
  styleUrl: './family-tree.scss',
})
export class FamilyTree {
  protected readonly service = inject(PersonService);
  protected readonly imageService = inject(ImageService);
  readonly addParent = output<{ childId: string; gender: Gender }>();
  readonly sourcesOpened = output<[Person, Person]>();

  readonly branchCreate = output<string>();
  readonly branchList = output<void>();
  readonly noteCreate = output<string>();

  protected readonly Infinity = Infinity;
  protected readonly cardWidth = CARD_WIDTH;
  protected readonly cardHeight = CARD_HEIGHT;
  protected readonly minZoom = signal(MIN_ZOOM);
  protected readonly maxZoom = MAX_ZOOM;
  protected readonly fullName = fullName;
  protected readonly lifeSpanWithDeceased = lifeSpanWithDeceased;
  protected readonly fanView = signal(false);
  protected readonly fanLayout = computed(() =>
    buildFanLayout(this.service.persons(), this.service.rootId(), this.service.branch()),
  );

  private readonly measureCtx = document.createElement('canvas').getContext('2d');

  protected shortName(person: Person): string {
    const name = fullName(person);
    const ctx = this.measureCtx;
    if (!ctx) return name;
    const maxWidth = CARD_WIDTH - 50 - 34;
    ctx.font = '600 14px system-ui, sans-serif';
    if (ctx.measureText(name).width <= maxWidth) return name;
    let text = name;
    while (text.length > 1 && ctx.measureText(text + '…').width > maxWidth) {
      text = text.slice(0, -1);
    }
    return text.trimEnd() + '…';
  }

  protected readonly transform = signal<ZoomTransform>(zoomIdentity);
  protected readonly svgRef = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  private readonly zoomControls = viewChild.required<ElementRef<HTMLElement>>('zoomControls');
  private zoomBehavior?: ZoomBehavior<SVGSVGElement, unknown>;
  private normalTransform: ZoomTransform | null = null;

  protected fanLabelWidth(person: Person, years: boolean, fontSize: number, maxWidth: number): number {
    return Math.max(1, Math.min(maxWidth, fanTextWidth(person, years, fontSize, this.measureCtx)));
  }

  protected shortFanName(person: Person, fontSize: number, maxWidth: number): string {
    const name = fullName(person);
    const ctx = this.measureCtx;
    if (ctx) ctx.font = `600 ${fontSize}px system-ui, sans-serif`;
    const width = (text: string) => ctx ? ctx.measureText(text).width : Array.from(text).length * fontSize * 0.6;
    if (width(name) <= maxWidth) return name;

    const characters = Array.from(name);
    let low = 0;
    let high = characters.length;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (width(characters.slice(0, middle).join('').trimEnd() + '…') <= maxWidth) low = middle;
      else high = middle - 1;
    }
    return characters.slice(0, low).join('').trimEnd() + '…';
  }

  protected readonly layout = computed(() => {
    const data = this.service.treeData();
    if (!data) return { nodes: [] as HierarchyPointNode<TreeNode>[], links: [] as Link[] };

    const root = tree<TreeNode>().nodeSize([ROW_SPACING, COLUMN_SPACING])(hierarchy(data, (d) => d.children));
    const sourcesByPerson = new Map<string, Set<string>[]>();
    for (const image of this.imageService.images()) {
      const personIds = new Set(image.personIds);
      for (const id of personIds) {
        const sources = sourcesByPerson.get(id) ?? [];
        sources.push(personIds);
        sourcesByPerson.set(id, sources);
      }
    }
    const links = root.links().map<Link>((l, i) => {
      const x0 = l.source.y;
      const x1 = l.target.y + CARD_WIDTH;
      const mid = (x0 + x1) / 2;
      const sourcePerson = l.source.data.person;
      const targetPerson = l.target.data.person;
      const sourceId = sourcePerson?.id;
      const targetId = targetPerson?.id;
      const sourceCount = sourceId && targetId
        ? (sourcesByPerson.get(sourceId) ?? []).filter((personIds) => personIds.has(targetId)).length
        : 0;
      return {
        key: `${i}-${targetId ?? 'p'}`,
        path: `M${x0},${l.source.x}H${mid}V${l.target.x}H${x1}`,
        sourceCount,
        midpointX: mid,
        midpointY: (l.source.x + l.target.x) / 2,
        countRadius: Math.max(10, 5 + String(sourceCount).length * 3),
        persons: sourcePerson && targetPerson ? [sourcePerson, targetPerson] : null,
      };
    });
    return { nodes: root.descendants(), links };
  });

  protected readonly notesPersonId = signal<string | null>(null);
  protected readonly notesPopover = computed(() => {
    const id = this.notesPersonId();
    const node = id ? this.layout().nodes.find((n) => n.data.person?.id === id) : undefined;
    const person = node?.data.person;
    if (!node || !person?.notes?.length) return null;
    const t = this.transform();
    const badgeWidth = this.noteBadgeWidth(person.notes.length);
    const x = t.x + (node.y + CARD_WIDTH - 10 - badgeWidth / 2) * t.k;
    const top = t.y + (node.x - CARD_HEIGHT / 2 - 11) * t.k;
    // Ha a buborék felett nincs elég hely, a doboz alá kerül
    const below = top < 240;
    return {
      person,
      notes: [...person.notes].sort(newestNoteFirst),
      x,
      y: below ? top + 24 * t.k : top,
      below,
    };
  });
  protected readonly formatNoteDate = formatNoteDate;

  protected noteBadgeWidth(count: number): number {
    return 28 + String(count).length * 7;
  }

  protected openNotes(event: Event, id: string): void {
    event.stopPropagation();
    this.notesPersonId.set(this.notesPersonId() === id ? null : id);
  }

  protected addNote(): void {
    const id = this.notesPersonId();
    this.notesPersonId.set(null);
    if (id) this.noteCreate.emit(id);
  }

  @HostListener('document:click')
  protected closeNotesOnClick(): void {
    this.notesPersonId.set(null);
  }

  @HostListener('document:keydown.escape')
  protected closeNotes(): void {
    this.notesPersonId.set(null);
  }

  protected readonly transformAttr = computed(() => {
    const t = this.transform();
    return `translate(${t.x},${t.y}) scale(${t.k})`;
  });

  constructor() {
    afterNextRender(() => {
      const svg = this.svgRef().nativeElement;
      this.zoomBehavior = zoom<SVGSVGElement, unknown>()
        .scaleExtent([MIN_ZOOM, MAX_ZOOM])
        .on('zoom', (e) => this.transform.set(e.transform));
      const selection = select(svg).call(this.zoomBehavior).on('dblclick.zoom', null);
      selection.call(
        this.zoomBehavior.transform,
        zoomIdentity.translate(svg.clientWidth / 2 - CARD_WIDTH / 2, svg.clientHeight / 2),
      );
    });

    effect(() => {
      const request = this.service.focusRequest();
      if (!request) return;
      setTimeout(() => this.centerOn(request.id), request.delay);
    });

    let previousBranch = this.service.branch();
    effect(() => {
      const branch = this.service.branch();
      if (branch === previousBranch) return;
      previousBranch = branch;
      if (this.fanView()) this.normalTransform = null;
      // Megvárjuk, hogy az esetleg bezáródó oldalsáv után a végleges méretre igazítsunk
      setTimeout(() => this.fitDiagram(), 320);
    });
  }

  private centerOn(id: string, scale = this.transform().k): void {
    const svg = this.svgRef().nativeElement;
    if (!this.zoomBehavior) return;
    let x: number;
    let y: number;
    if (this.fanView()) {
      const fan = this.fanLayout();
      const segment = fan.segments.find((item) => item.person?.id === id);
      if (!segment && fan.root?.id !== id) return;
      x = segment?.x ?? 0;
      y = segment?.y ?? 0;
    } else {
      const node = this.layout().nodes.find((item) => item.data.person?.id === id);
      if (!node) return;
      x = node.y + CARD_WIDTH / 2;
      y = node.x;
    }
    const target = zoomIdentity
      .translate(svg.clientWidth / 2 - x * scale, svg.clientHeight / 2 - y * scale)
      .scale(scale);
    select(svg).transition().duration(500).call(this.zoomBehavior.transform, target);
  }

  protected toggleFan(): void {
    const svg = this.svgRef().nativeElement;
    if (!this.zoomBehavior) return;
    this.notesPersonId.set(null);
    if (!this.fanView()) {
      this.normalTransform = this.transform();
      this.fanView.set(true);
      this.fitDiagram();
    } else {
      this.fanView.set(false);
      if (this.normalTransform) {
        select(svg).transition().duration(500).call(this.zoomBehavior.transform, this.normalTransform);
      } else {
        this.fitDiagram();
      }
      this.normalTransform = null;
    }
  }

  protected focusSelected(): void {
    const id = this.service.selectedId();
    if (!id) return;
    const svg = this.svgRef().nativeElement;
    const scale = Math.max(this.minZoom(), Math.min(FOCUS_ZOOM, svg.clientWidth / (2.6 * COLUMN_SPACING), svg.clientHeight / (4.4 * ROW_SPACING)));
    this.centerOn(id, scale);
  }

  protected setZoom(value: string): void {
    const svg = this.svgRef().nativeElement;
    if (this.zoomBehavior) select(svg).call(this.zoomBehavior.scaleTo, +value);
  }

  protected fitDiagram(): void {
    const svg = this.svgRef().nativeElement;
    if (!this.zoomBehavior || !svg.clientWidth || !svg.clientHeight) return;

    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    if (this.fanView()) {
      const fan = this.fanLayout();
      if (!fan.root) return;
      left = -fan.radius;
      right = fan.radius;
      top = -fan.radius;
      bottom = Math.max(115, fan.radius * 0.5);
    } else {
      const { nodes, links } = this.layout();
      if (!nodes.length) return;
      for (const node of nodes) {
        left = Math.min(left, node.y);
        right = Math.max(right, node.y + CARD_WIDTH);
        top = Math.min(top, node.x - CARD_HEIGHT / 2 - (node.data.person?.notes?.length ? 11 : 0));
        const extraHeight = node.data.person && this.imageService.countsByPerson().has(node.data.person.id) ? 8 : 0;
        bottom = Math.max(bottom, node.x + CARD_HEIGHT / 2 + extraHeight);
      }
      for (const link of links) {
        if (!link.persons) continue;
        left = Math.min(left, link.midpointX - link.countRadius);
        right = Math.max(right, link.midpointX + link.countRadius);
        top = Math.min(top, link.midpointY - link.countRadius);
        bottom = Math.max(bottom, link.midpointY + link.countRadius);
      }
    }

    const svgRect = svg.getBoundingClientRect();
    const controlsRect = this.zoomControls().nativeElement.getBoundingClientRect();
    const bottomInset = Math.max(FIT_MARGIN, svgRect.bottom - controlsRect.top + FIT_MARGIN);
    const availableWidth = Math.max(1, svg.clientWidth - 2 * FIT_MARGIN);
    const availableHeight = Math.max(1, svg.clientHeight - FIT_MARGIN - bottomInset);
    const k = Math.min(MAX_ZOOM, availableWidth / (right - left), availableHeight / (bottom - top));
    const minZoom = Math.min(this.minZoom(), k);
    this.minZoom.set(minZoom);
    this.zoomBehavior.scaleExtent([minZoom, MAX_ZOOM]);
    const target = zoomIdentity
      .translate(svg.clientWidth / 2 - ((left + right) / 2) * k,
        FIT_MARGIN + availableHeight / 2 - ((top + bottom) / 2) * k)
      .scale(k);
    select(svg).transition().duration(500).call(this.zoomBehavior.transform, target);
  }

  protected toggle(event: Event, id: string): void {
    event.stopPropagation();
    this.service.toggle(id);
  }

  protected activateFanSegment(event: Event, segment: FanSegment): void {
    if (segment.person) {
      this.service.select(this.service.selectedId() === segment.person.id ? null : segment.person.id);
    } else if (segment.placeholder) {
      this.add(event, segment.placeholder.childId, segment.placeholder.gender);
    }
  }

  protected add(event: Event, childId: string, gender: Gender): void {
    event.stopPropagation();
    this.addParent.emit({ childId, gender });
  }
}
