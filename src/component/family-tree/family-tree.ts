import { Component, ElementRef, afterNextRender, computed, effect, inject, output, signal, viewChild } from '@angular/core';
import { Avatar } from '../avatar/avatar';
import { HierarchyPointNode, hierarchy, tree } from 'd3-hierarchy';
import { select } from 'd3-selection';
import 'd3-transition';
import { ZoomBehavior, ZoomTransform, zoom, zoomIdentity } from 'd3-zoom';
import { Gender, Person, TreeNode, fullName, lifeSpan } from '../../models/person';
import { ImageService } from '../../services/image.service';
import { PersonService } from '../../services/person.service';

export const CARD_WIDTH = 220;
export const CARD_HEIGHT = 64;
const ROW_SPACING = 84;
const COLUMN_SPACING = 290;
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 2;

interface Link {
  key: string;
  path: string;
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

  protected readonly cardWidth = CARD_WIDTH;
  protected readonly cardHeight = CARD_HEIGHT;
  protected readonly minZoom = MIN_ZOOM;
  protected readonly maxZoom = MAX_ZOOM;
  protected readonly fullName = fullName;
  protected readonly lifeSpan = lifeSpan;

  private readonly measureCtx = document.createElement('canvas').getContext('2d');

  protected shortName(person: Person): string {
    const name = fullName(person);
    const ctx = this.measureCtx;
    if (!ctx) return name;
    const maxWidth = CARD_WIDTH - 48 - 34;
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
  private zoomBehavior?: ZoomBehavior<SVGSVGElement, unknown>;

  protected readonly layout = computed(() => {
    const data = this.service.treeData();
    if (!data) return { nodes: [] as HierarchyPointNode<TreeNode>[], links: [] as Link[] };

    const root = tree<TreeNode>().nodeSize([ROW_SPACING, COLUMN_SPACING])(hierarchy(data, (d) => d.children));
    const links = root.links().map((l, i) => {
      const x0 = l.source.y;
      const x1 = l.target.y + CARD_WIDTH;
      const mid = (x0 + x1) / 2;
      return { key: `${i}-${l.target.data.person?.id ?? 'p'}`, path: `M${x0},${l.source.x}H${mid}V${l.target.x}H${x1}` };
    });
    return { nodes: root.descendants(), links };
  });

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
  }

  private centerOn(id: string): void {
    const node = this.layout().nodes.find((n) => n.data.person?.id === id);
    const svg = this.svgRef().nativeElement;
    if (!node || !this.zoomBehavior) return;
    const k = this.transform().k;
    const target = zoomIdentity
      .translate(svg.clientWidth / 2 - (node.y + CARD_WIDTH / 2) * k, svg.clientHeight / 2 - node.x * k)
      .scale(k);
    select(svg).transition().duration(500).call(this.zoomBehavior.transform, target);
  }

  protected setZoom(value: string): void {
    const svg = this.svgRef().nativeElement;
    if (this.zoomBehavior) select(svg).call(this.zoomBehavior.scaleTo, +value);
  }

  protected toggle(event: Event, id: string): void {
    event.stopPropagation();
    this.service.toggle(id);
  }

  protected add(event: Event, childId: string, gender: Gender): void {
    event.stopPropagation();
    this.addParent.emit({ childId, gender });
  }
}
