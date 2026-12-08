// The map screen (section 4.2): the map, the crosshair, the sun line, the position dot, the floating
// elements and their layout (UI-10 to UI-25, UI-50), and the wiring of the calculations (SUN-10,
// ELEV-7, HOR-10, PSUN-9, TIME-14 to TIME-17).

import type { Map as MapLibreMap } from 'maplibre-gl';
import { coordinateText } from '../core/coords';
import { azimuthText, elevationText, eventTime, fixed, hhmm, hoursMinutes, roundHalfAway } from '../core/format';
import { OVERLAY_NIGHT_THRESHOLD } from '../core/sun';
import { dayContaining, offsetChangesOn, offsetMinutes, offsetText, wallOf } from '../core/time';
import type { App } from '../app/app';
import { LocationController } from '../app/location';
import { PointModel } from '../app/point';
import { elevationReadLog } from '../app/debug';
import { resolutionOf } from '../app/settings';
import type { Elevation } from '../engine/elevation';
import { ElevationAdapter } from '../app/elevation-adapter';
import { HorizonService } from '../engine/horizon-service';
import { chooseLayout, stack, sunLineLength, type Insets, type Rect, type StackItem } from './geometry';
import { icon, setIcon } from './icons';
import { InfoPanel, touchExtension, type BadgeState, type PanelModel } from './panel';
import { MapView, mapTileLimiter, onMapSlowedChange } from './map-view';
import { StubOverlay, type OverlayController, type OverlayFactory, type OverlayHost, type StepState } from './overlay-contract';
import { TimeTape } from './tape';
import { fontOf, measure } from './text';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const OFFLINE_TEXT = 'You are offline. Map tiles may be missing.';
export const SLOWED_TEXT = 'Loading slowed to spare the free map servers.';
const HINT_TEXT = 'Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.';
/** Alps overview (DOM-4). */
export const ALPS = { lat: 46.8182, lon: 8.2275, zoom: 10 };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', testid = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (testid) e.dataset.testid = testid;
  return e;
}

function link(text: string, href: string): HTMLAnchorElement {
  const a = el('a');
  a.textContent = text;
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
}

/** The two attribution lines of ABOUT-1, as parts of DOM nodes. */
function attributionParts(): { map1: Node[]; map2: Node[]; elev: Node[] } {
  return {
    map1: [
      document.createTextNode('Map data: © '),
      link('OpenStreetMap', 'https://www.openstreetmap.org/copyright'),
      document.createTextNode(' contributors, SRTM |'),
    ],
    map2: [
      document.createTextNode('Map style: © '),
      link('OpenTopoMap', 'https://opentopomap.org'),
      document.createTextNode(' ('),
      link('CC-BY-SA', 'https://creativecommons.org/licenses/by-sa/3.0/'),
      document.createTextNode(')'),
    ],
    elev: [document.createTextNode('Elevation: © '), link('Mapterhorn', 'https://mapterhorn.com/attribution/'), document.createTextNode(' and its sources')],
  };
}

const MAP_LINE = 'Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)';

/** Fills a container with the attribution lines broken as UI-50 says for a width. */
function fillAttribution(box: HTMLElement, width: number): void {
  // The measured width is part of the key: the lines are chosen again once the fonts have loaded.
  const lineW = measure(MAP_LINE, 'small');
  const key = `${Math.round(width * 10)}|${Math.round(lineW * 10)}`;
  if (box.dataset.width === key) return;
  box.dataset.width = key;
  const p = attributionParts();
  const whole = lineW <= width + 0.01;
  const lines: Node[][] = whole ? [[...p.map1, document.createTextNode(' '), ...p.map2]] : [p.map1, p.map2];
  lines.push(p.elev);
  box.replaceChildren(
    ...lines.map((nodes, i) => {
      const s = el('span', 'line');
      s.append(...nodes);
      // A line that fits by measure stays whole (the links' boundaries may add a fraction of a pt).
      if (i === 0 && whole) s.style.whiteSpace = 'nowrap';
      return s;
    }),
  );
}

export interface ScreenActions {
  openSettings(): void;
  openSearch(): void;
  openDateDialog(): void;
  openClockDialog(): void;
}

export class MapScreen {
  readonly el = el('div', 'map-screen', 'map-screen');
  private readonly mapEl = el('div', 'map', 'map');
  readonly view: MapView;
  readonly map: MapLibreMap;
  readonly point: PointModel;
  readonly location: LocationController;
  readonly elevation: Elevation | null;
  /** The elevation tile service's requests in progress (the tests' activity, SEAMS.md). */
  elevationAdapter: ElevationAdapter | null = null;
  readonly horizons: HorizonService | null;
  overlay: OverlayController;
  // graphics
  private readonly accuracy = el('div', 'position-accuracy', 'position-accuracy');
  private readonly dot = el('div', 'position-dot', 'position-dot');
  private readonly svg: SVGSVGElement;
  private readonly sunLine: SVGGElement;
  private readonly sunInk: SVGLineElement;
  private readonly sunFill: SVGLineElement;
  private readonly crosshair = el('div', 'crosshair', 'crosshair');
  // floating
  private readonly layer = el('div', 'layer');
  private readonly pill = el('button', 'floating pill pressable', 'coordinates-label');
  private readonly searchIcon = el('span', '', 'coordinates-search-icon');
  private readonly coords = el('span', 'coords t-label');
  private readonly settingsButton = el('button', 'floating square-button pressable', 'settings-button');
  private readonly toggle = el('div', 'floating toggle', 'overlay-toggle');
  private readonly segOff = el('button', 'segment t-label', 'overlay-option-off');
  private readonly segSun = el('button', 'segment t-label', 'overlay-option-sun-shade');
  private readonly statusCard = el('div', 'floating card status-card', 'overlay-status-card');
  private readonly statusScroll = el('div', 'card-scroll');
  private readonly overlayNotice = el('div', 'notice t-value', 'overlay-notice');
  private readonly legend = el('div', 'legend', 'overlay-legend');
  private readonly offlineNotice = el('div', 'notice-dark t-value', 'offline-notice');
  private readonly slowedNotice = el('div', 'notice-dark t-value', 'slowed-notice');
  private readonly attribution = el('div', 'floating card attribution-card', 'attribution');
  private readonly attributionScroll = el('div', 'card-scroll attribution-lines t-small');
  private readonly hint = el('div', 'floating card hint-card', 'first-run-hint');
  private readonly hintScroll = el('div', 'card-scroll');
  private readonly hintText = el('div', 't-secondary');
  private readonly hintLines = el('div', 'attribution-lines t-small');
  private readonly gotIt = el('button', 'primary-small pressable touch48 t-label', 'first-run-hint-got-it');
  private readonly debugBox = el('div', 'floating debug-box t-mono', 'debug-box');
  private readonly locationButton = el('button', 'floating square-button location-button pressable', 'location-button');
  private readonly locationIcon = icon('location_searching');
  private readonly attributionButton = el('button', 'attribution-button', 'attribution-button');
  private readonly notice = el('div', 'transient-notice', 'location-notice');
  private readonly noticeText = el('div', 'text t-secondary');
  private readonly live = el('div', 'sr-only');
  readonly tape: TimeTape;
  readonly panel: InfoPanel;
  // state
  private moving = false;
  private restTimer: ReturnType<typeof setTimeout> | null = null;
  private userMoved = false;
  private startMoveDone = false;
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;
  private visible = true;
  private panelTop = 0;
  private layoutMode: 'compact' | 'wide' = 'compact';
  private floatRects: Rect[] = [];
  private overlayActive = false;
  private overlayTime = 0;

  constructor(
    private readonly app: App,
    private readonly actions: ScreenActions,
    overlayFactory: OverlayFactory | null = null,
  ) {
    const s = app.s;
    // Start view (MAP-5).
    const start = s.startAt === 'Alps overview' || !s.lastView ? ALPS : s.lastView;
    // MAP-5's move to the first position follows `Start at` as it was at launch.
    const startAtLaunch = s.startAt;
    this.el.append(this.mapEl);
    this.mapEl.tabIndex = 0;
    this.mapEl.setAttribute('role', 'application');
    this.mapEl.setAttribute('aria-label', 'Map');
    this.view = new MapView({
      container: this.mapEl,
      center: [start.lon, start.lat],
      zoom: start.zoom,
      reducedMotion: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
      onTap: (x, y) => this.view.centreOnPoint(x, y),
      onUserGesture: () => this.userGesture(),
    });
    this.map = this.view.map;
    this.addZoomActions();

    let elevation: Elevation | null = null;
    let horizons: HorizonService | null = null;
    try {
      const adapter = new ElevationAdapter();
      adapter.onSlowedChange = (slowed) => this.setSlowed('elevation', slowed);
      this.elevationAdapter = adapter;
      elevation = adapter as unknown as Elevation;
      horizons = new HorizonService(elevation);
    } catch {
      elevation = null;
    }
    this.elevation = elevation;
    this.horizons = horizons;
    this.point = new PointModel({ changed: () => app.changed(), online: () => app.online }, elevation, horizons, app.debug);
    this.location = new LocationController({
      centreOn: (lat, lon) => this.view.jumpTo(lat, lon),
      notice: (t) => this.showNotice(t),
      changed: () => app.changed(),
      firstFresh: (p) => {
        if (startAtLaunch === 'My location' && !this.userMoved && !this.startMoveDone) {
          this.startMoveDone = true;
          this.view.jumpTo(p.lat, p.lon);
        }
        this.startMoveDone = true;
      },
    });
    this.tape = new TimeTape({
      onSelect: (t) => this.app.setSelectedTime(t, false),
    });
    this.panel = new InfoPanel(this.tape, {
      date: () => actions.openDateDialog(),
      time: () => actions.openClockDialog(),
      now: () => this.app.setSelectedTime(Math.floor(Date.now() / 60_000) * 60_000),
      toggleDetails: () => this.app.settings.update({ detailsExpanded: !this.app.s.detailsExpanded }),
    });

    const host: OverlayHost = {
      map: this.map,
      zone: app.zone,
      elevation: elevation as Elevation,
      debug: app.debug,
      selectedTime: () => app.selectedTime,
      resolution: () => resolutionOf(app.s),
      opacity: () => app.s.overlayOpacity,
      online: () => app.online,
      mapSize: () => ({ width: this.mapEl.clientWidth, height: this.mapEl.clientHeight }),
      cores: () => navigator.hardwareConcurrency || 1,
      changed: () => app.changed(),
      recordReads: (reads) => elevationReadLog.push(...reads),
      agreementCheckOn: () => app.s.debugAgreement,
      elevationRequests: () => this.elevationAdapter?.inFlight ?? 0,
    };
    this.overlay = (overlayFactory ?? ((h) => new StubOverlay(h)))(host);

    this.buildGraphics();
    this.svg = this.el.querySelector('svg.graphics') as SVGSVGElement;
    this.sunLine = this.svg.querySelector('[data-testid="sun-line"]') as SVGGElement;
    this.sunInk = this.sunLine.children[0] as SVGLineElement;
    this.sunFill = this.sunLine.children[1] as SVGLineElement;
    this.buildFloating();

    this.map.on('move', () => this.cameraMoved());
    this.point.setLocation(this.map.getCenter().lat, this.map.getCenter().lng);
    this.scheduleRest();
    onMapSlowedChange((s2) => this.setSlowed('map', s2));
    window.addEventListener('resize', () => {
      this.map.resize();
      this.relayout();
    });
    app.onChange(() => this.render());
    app.settings.onChange((s2, old) => {
      if (s2.shadeResolution !== old.shadeResolution || s2.customCell !== old.customCell || s2.customStep !== old.customStep) {
        if (app.overlay === 'sun-shade') app.setSelectedTime(app.selectedTime, true);
        this.overlay.resolutionChanged();
      }
      if (s2.overlayOpacity !== old.overlayOpacity) this.overlay.opacityChanged();
      if (s2.debugAgreement !== old.debugAgreement) this.overlay.agreementSwitched?.(s2.debugAgreement);
    });
    this.render();
  }

  // ------------------------------------------------------------------ building

  private buildGraphics(): void {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.classList.add('graphics');
    svg.setAttribute('aria-hidden', 'true');
    const g = document.createElementNS(NS, 'g');
    g.dataset.testid = 'sun-line';
    const ink = document.createElementNS(NS, 'line');
    ink.setAttribute('stroke', '#14202B');
    ink.setAttribute('stroke-width', '6');
    ink.setAttribute('stroke-linecap', 'butt');
    const fill = document.createElementNS(NS, 'line');
    fill.setAttribute('stroke', '#FFC400');
    fill.setAttribute('stroke-width', '3');
    fill.setAttribute('stroke-linecap', 'butt');
    g.append(ink, fill);
    svg.append(g);
    this.crosshair.innerHTML =
      '<svg width="32" height="32" viewBox="-16 -16 32 32" aria-hidden="true">' +
      '<g stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"><line x1="-13.5" y1="0" x2="13.5" y2="0"/><line x1="0" y1="-13.5" x2="0" y2="13.5"/></g>' +
      '<g stroke="#14202B" stroke-width="2" stroke-linecap="round"><line x1="-15" y1="0" x2="15" y2="0"/><line x1="0" y1="-15" x2="0" y2="15"/></g></svg>';
    this.crosshair.setAttribute('aria-hidden', 'true');
    this.accuracy.setAttribute('aria-hidden', 'true');
    this.dot.setAttribute('aria-hidden', 'true');
    this.accuracy.style.display = 'none';
    this.dot.style.display = 'none';
    // Stacking (UI-11): tiles, overlay (in the map), position dot, sun line, crosshair, floating elements.
    const dots = el('div', 'layer');
    dots.style.pointerEvents = 'none';
    dots.append(this.accuracy, this.dot);
    this.el.append(dots, svg, this.crosshair);
  }

  private buildFloating(): void {
    const L = this.layer;
    // Row 1: the search pill and the Settings button.
    const si = icon('search', 20);
    this.searchIcon.append(si);
    this.searchIcon.setAttribute('role', 'img');
    this.searchIcon.setAttribute('aria-label', 'Search places');
    this.searchIcon.style.display = 'flex';
    this.pill.append(this.searchIcon, this.coords);
    this.pill.addEventListener('click', () => this.actions.openSearch());
    this.settingsButton.append(icon('settings'));
    this.settingsButton.setAttribute('aria-label', 'Settings');
    this.settingsButton.addEventListener('click', () => this.actions.openSettings());
    // Row 2: the overlay toggle (UI-38, UI-46).
    this.toggle.setAttribute('role', 'radiogroup');
    this.toggle.setAttribute('aria-label', 'Overlay');
    this.segOff.textContent = 'Off';
    this.segSun.textContent = 'Sun & shade';
    for (const [seg, mode] of [
      [this.segOff, 'off'],
      [this.segSun, 'sun-shade'],
    ] as const) {
      seg.setAttribute('role', 'radio');
      seg.addEventListener('click', () => this.app.setOverlay(mode));
      seg.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          const next = this.app.overlay === 'off' ? 'sun-shade' : 'off';
          this.app.setOverlay(next);
          (next === 'off' ? this.segOff : this.segSun).focus();
          e.preventDefault();
        }
      });
    }
    const sep = el('div', 'separator');
    this.toggle.append(this.segOff, sep, this.segSun);
    // Status card (SHADE-10).
    const shade = el('div', 'legend-row t-value', 'legend-shade');
    const sw1 = el('span', 'swatch shade');
    shade.append(sw1, document.createTextNode('Shade'));
    const unk = el('div', 'legend-row t-value', 'legend-unknown');
    const sw2 = el('span', 'swatch unknown');
    sw2.style.backgroundImage = hatchImage();
    unk.append(sw2, document.createTextNode('Unknown'));
    this.legend.append(shade, unk);
    this.overlayNotice.setAttribute('role', 'status');
    this.overlayNotice.setAttribute('aria-live', 'polite');
    this.statusScroll.append(this.overlayNotice, this.legend);
    this.statusCard.append(this.statusScroll);
    // Notices of MAP-12 (UI-44).
    this.offlineNotice.textContent = OFFLINE_TEXT;
    this.slowedNotice.textContent = SLOWED_TEXT;
    for (const n of [this.offlineNotice, this.slowedNotice]) {
      n.setAttribute('role', 'status');
      n.setAttribute('aria-live', 'polite');
      n.style.position = 'absolute';
    }
    // Attribution card (UI-50) and first-run hint (UI-20).
    this.attribution.append(this.attributionScroll);
    this.hintText.textContent = HINT_TEXT;
    this.gotIt.textContent = 'Got it';
    this.gotIt.append(touchExtension());
    this.gotIt.addEventListener('click', () => this.app.dismissHint());
    const hintRow = el('div', 'hint-row');
    hintRow.append(this.gotIt);
    this.hintScroll.append(this.hintText, this.hintLines, hintRow);
    this.hint.append(this.hintScroll);
    // Location and attribution buttons.
    this.locationButton.append(this.locationIcon);
    this.locationButton.setAttribute('aria-label', 'My location');
    this.locationButton.addEventListener('click', () => void this.location.tap());
    this.attributionButton.append(icon('info', 20), touchExtension());
    this.attributionButton.setAttribute('aria-label', 'Map attribution');
    this.attributionButton.addEventListener('click', () => this.app.expandAttribution());
    // Transient notice (UI-22).
    this.notice.append(this.noticeText);
    this.notice.setAttribute('role', 'status');
    this.notice.setAttribute('aria-live', 'polite');
    this.notice.style.display = 'none';
    this.listenNoticeSwipe();
    this.live.setAttribute('aria-live', 'polite');

    L.append(
      this.pill,
      this.settingsButton,
      this.toggle,
      this.statusCard,
      this.offlineNotice,
      this.slowedNotice,
      this.attribution,
      this.hint,
      this.debugBox,
      this.panel.el,
      this.locationButton,
      this.attributionButton,
      this.notice,
      this.live,
    );
    for (const e of [this.pill, this.settingsButton, this.toggle, this.statusCard, this.attribution, this.hint, this.debugBox, this.panel.el, this.locationButton, this.attributionButton]) {
      e.style.position = 'absolute';
    }
    this.el.append(L);
  }

  private addZoomActions(): void {
    // Screen-reader actions of the map (UI-46): zoom in and out by one level about the centre.
    const zin = el('button', 'sr-only', 'map-zoom-in');
    zin.textContent = 'Zoom in';
    const zout = el('button', 'sr-only', 'map-zoom-out');
    zout.textContent = 'Zoom out';
    zin.addEventListener('click', () => this.view.zoomCentre(1));
    zout.addEventListener('click', () => this.view.zoomCentre(-1));
    this.mapEl.append(zin, zout);
    this.mapEl.setAttribute('aria-keyshortcuts', '+ - = ArrowLeft ArrowRight ArrowUp ArrowDown');
    this.mapEl.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLButtonElement) return;
      let handled = true;
      switch (e.key) {
        case 'ArrowLeft':
          this.view.panBy(-0.25, 0);
          break;
        case 'ArrowRight':
          this.view.panBy(0.25, 0);
          break;
        case 'ArrowUp':
          this.view.panBy(0, -0.25);
          break;
        case 'ArrowDown':
          this.view.panBy(0, 0.25);
          break;
        case '+':
        case '=':
          this.view.zoomCentre(1);
          break;
        case '-':
          this.view.zoomCentre(-1);
          break;
        default:
          handled = false;
      }
      if (handled) {
        this.userGesture();
        e.preventDefault();
      }
    });
  }

  // ------------------------------------------------------------------ camera

  private userGesture(): void {
    this.userMoved = true;
    this.app.collapseAttribution();
  }

  private cameraMoved(): void {
    const c = this.map.getCenter();
    if (!this.moving) {
      this.moving = true;
      this.elevationAdapter?.moveStarted();
      this.overlay.cameraMoving();
    }
    this.point.setLocation(c.lat, wrapLon(c.lng));
    this.scheduleRest();
    this.render();
  }

  private scheduleRest(): void {
    if (this.restTimer) clearTimeout(this.restTimer);
    this.restTimer = setTimeout(() => this.rested(), 300);
  }

  private rested(): void {
    this.restTimer = null;
    this.moving = false;
    this.point.rested();
    this.overlay.cameraRested();
    this.render();
  }

  /** The map centre and zoom (DOM-11). */
  camera(): { lat: number; lon: number; zoom: number } {
    const c = this.map.getCenter();
    return { lat: c.lat, lon: wrapLon(c.lng), zoom: this.map.getZoom() };
  }

  /** Stores the last view (MAP-6). */
  storeLastView(): void {
    const c = this.camera();
    this.app.settings.update({ lastView: { lat: c.lat, lon: c.lon, zoom: c.zoom } });
  }

  /** A chosen search result or an arrangement: the map is shown there at once (SRCH-27). */
  jumpTo(lat: number, lon: number, zoom: number, byUser: boolean): void {
    if (byUser) this.userMoved = true;
    this.view.jumpTo(lat, lon, zoom);
  }

  // ------------------------------------------------------------------ network and visibility

  setOnline(online: boolean): void {
    if (online === this.app.online) return;
    this.app.online = online;
    if (online) {
      this.elevationAdapter?.networkReturned();
      this.point.networkReturned();
      this.overlay.networkReturned();
      this.view.reloadFailedTiles();
    }
    this.app.changed();
  }

  private slowSources = new Set<string>();
  private slowTimer: ReturnType<typeof setTimeout> | null = null;
  private setSlowed(source: string, slowed: boolean): void {
    if (slowed) this.slowSources.add(source);
    else this.slowSources.delete(source);
    const any = this.slowSources.size > 0 || mapTileLimiter.slowed;
    if (any !== this.app.slowed) {
      this.app.slowed = any;
      this.app.changed();
    }
    void this.slowTimer;
  }

  /** The map screen is shown (true) or replaced by a page or hidden (false). */
  setVisible(visible: boolean): void {
    if (visible === this.visible) return;
    this.visible = visible;
    this.el.style.visibility = visible ? '' : 'hidden';
    void this.location.setVisible(visible && document.visibilityState === 'visible');
    this.overlay.visibilityChanged(visible);
    if (visible) {
      this.map.resize();
      this.render();
    }
  }

  get isVisible(): boolean {
    return this.visible;
  }

  // ------------------------------------------------------------------ notices

  showNotice(text: string): void {
    this.noticeText.textContent = text;
    this.notice.style.display = '';
    this.notice.dataset.shownAt = String(Date.now());
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    // With a screen reader on, the notice stays until it is dismissed or replaced (LOC-8).
    if (!this.app.screenReader) this.noticeTimer = setTimeout(() => this.hideNotice(), 10_000);
    this.layout();
  }

  hideNotice(): void {
    this.notice.style.display = 'none';
    if (this.noticeTimer) clearTimeout(this.noticeTimer);
    this.noticeTimer = null;
  }

  private listenNoticeSwipe(): void {
    let x0: number | null = null;
    this.notice.addEventListener('pointerdown', (e) => {
      x0 = e.clientX;
      this.notice.setPointerCapture?.(e.pointerId);
    });
    this.notice.addEventListener('pointerup', (e) => {
      if (x0 !== null && Math.abs(e.clientX - x0) > 40) this.hideNotice();
      x0 = null;
    });
  }

  // ------------------------------------------------------------------ rendering

  /** Updates every value from the app state, then the layout. */
  render(): void {
    const app = this.app;
    const s = app.s;
    const zone = app.zone;
    const t = app.selectedTime;
    const day = dayContaining(t, zone);
    const cam = this.camera();
    this.point.setLocation(cam.lat, cam.lon);
    // The overlay follows the toggle and the selected time (SHADE-9, SHADE-11).
    const active = app.overlay === 'sun-shade';
    if (active !== this.overlayActive) {
      this.overlayActive = active;
      this.overlay.setActive(active);
    }
    if (t !== this.overlayTime) {
      this.overlayTime = t;
      if (active) this.overlay.timeChanged();
    }

    // Coordinates (MAP-9, MAP-10): wraps after the comma.
    const text = coordinateText(cam.lat, cam.lon, s.coordinates);
    const comma = text.indexOf(', ');
    if (this.coords.dataset.text !== text) {
      this.coords.dataset.text = text;
      const a = el('span');
      a.textContent = text.slice(0, comma + 1);
      const b = el('span');
      b.textContent = text.slice(comma + 2);
      this.coords.replaceChildren(a, document.createTextNode(' '), b);
    }

    // Toggle.
    this.segOff.setAttribute('aria-checked', String(app.overlay === 'off'));
    this.segSun.setAttribute('aria-checked', String(app.overlay === 'sun-shade'));
    this.segOff.tabIndex = app.overlay === 'off' ? 0 : -1;
    this.segSun.tabIndex = app.overlay === 'sun-shade' ? 0 : -1;

    // Sun values (SUN-1 to SUN-10).
    const sun = this.point.sun(t);
    const state = this.point.state(t);
    let badge: BadgeState;
    if (state === 'sun') badge = 'sun';
    else if (state === 'shade') badge = sun.edge <= 0 ? 'night' : 'shade';
    else if (sun.edge < OVERLAY_NIGHT_THRESHOLD) badge = 'night';
    else badge = state === 'unknown' ? 'unknown' : 'not computed';
    const lineStyle: 'solid' | 'dashed' | 'dotted' =
      state === 'sun' ? 'solid' : state === 'shade' || sun.edge < OVERLAY_NIGHT_THRESHOLD ? 'dashed' : 'dotted';

    // Tape and strip (TIME-8 to TIME-17).
    const step = app.tapeStep;
    this.tape.setDay(day, step, zone);
    this.tape.setSelected(t);
    const steps = this.tape.steps;
    const overlayStates = this.overlay.stripStates(steps);
    let strip: StepState[];
    let progress: number;
    if (overlayStates) {
      strip = this.moving ? this.point.strip(steps, true) : overlayStates.map((st, i) => (this.nightAt(steps[i]) ? 'night' : st));
      if (!this.moving) this.point.keepStrip(strip);
      progress = this.overlay.progress() ?? 0;
    } else {
      strip = this.point.strip(steps, this.moving);
      progress = this.point.horizonStatus === 'done' ? 100 : 0;
    }
    this.tape.setStates(strip);

    // Headline (PSUN-9).
    const offset = offsetMinutes(t, zone);
    const periods = this.point.periods(day);
    let headline: string[];
    let isPeriods = false;
    if (!periods) headline = ['…'];
    else if (!periods.known) headline = ['unknown'];
    else if (periods.periods.length === 0) headline = ['none this day'];
    else if (periods.periods.length === 1 && periods.periods[0][0] <= day.start && periods.periods[0][1] >= day.end) headline = ['all day'];
    else {
      isPeriods = true;
      headline = periods.periods.map(([a, b]) => `${eventTime(a, zone, offset)}–${b >= day.end ? endOfDay(b, zone, offset) : eventTime(b, zone, offset)}`);
    }

    // Details (SUN-8, ELEV-7).
    const ev = this.point.events(day);
    const alt = this.point.altitude;
    const altitude =
      alt.kind === 'known' ? `${fixed(roundHalfAway(alt.m), 0)} m` : alt.kind === 'loading' ? '…' : 'unknown';
    const evText = (x: number | null) => (x === null ? 'none this day' : eventTime(x, zone, offset));
    const model: PanelModel = {
      date: dateChipText(t, zone),
      time: timeChipText(t, zone),
      badge,
      headline,
      headlineIsPeriods: isPeriods,
      progress: `${progress} %`,
      expanded: s.detailsExpanded,
      details: {
        altitude,
        dayLength: hoursMinutes(ev.dayLengthMs),
        azimuth: azimuthText(sun.azimuth),
        elevation: elevationText(sun.apparent),
        sunrise: evText(ev.sunrise),
        sunset: evText(ev.sunset),
        civilDawn: evText(ev.civilDawn),
        civilDusk: evText(ev.civilDusk),
        wholeDay: ev.wholeDay === 'above' ? 'Sun above the horizon all day' : ev.wholeDay === 'below' ? 'Sun below the horizon all day' : null,
        zone,
      },
    };
    this.panel.update(model);

    // Sun line state (UI-54).
    const g = this.sunLine;
    g.dataset.style = lineStyle;
    g.dataset.azimuth = String(sun.azimuth);
    const dash = lineStyle === 'dashed' ? '8 6' : lineStyle === 'dotted' ? '2 6' : 'none';
    this.sunInk.setAttribute('stroke-dasharray', dash);
    this.sunFill.setAttribute('stroke-dasharray', dash);

    // Location button (LOC-2, UI-37).
    const ls = this.location.state;
    setIcon(this.locationIcon, ls === 'ready' ? 'my_location' : 'location_searching');
    this.locationIcon.classList.toggle('waiting', ls === 'waiting');
    this.locationButton.dataset.state = ls;
    this.renderDot();

    // Status card and notices.
    const notice = this.overlay.notice();
    this.overlayNotice.textContent = notice ?? '';
    this.overlayNotice.style.display = notice ? '' : 'none';

    // Debug box (DEBUG-2).
    const lines: string[] = [];
    if (s.debugTimings) lines.push(...app.debug.timingsLines());
    if (s.debugTiles) lines.push(...app.debug.tilesLines());
    if (s.debugDayState) lines.push(...app.debug.dayStateLines());
    if (s.debugAgreement) lines.push(...app.debug.agreementLines());
    const dkey = lines.join('\n');
    if (this.debugBox.dataset.lines !== dkey) {
      this.debugBox.dataset.lines = dkey;
      this.debugBox.replaceChildren(
        ...lines.map((l) => {
          const d = el('span', 'line');
          d.dataset.debugLine = '';
          d.textContent = l;
          return d;
        }),
      );
    }
    this.layout();
    this.drawSunLine(sun.azimuth);
  }

  private nightAt(t: number): boolean {
    return this.point.sun(t).edge <= 0;
  }

  private renderDot(): void {
    const p = this.location.position;
    if (!p) {
      this.dot.style.display = 'none';
      this.accuracy.style.display = 'none';
      return;
    }
    const pt = this.map.project([p.lon, p.lat]);
    this.dot.style.display = '';
    this.dot.style.left = `${pt.x}px`;
    this.dot.style.top = `${pt.y}px`;
    this.dot.classList.toggle('old', !p.fresh);
    this.dot.dataset.state = p.fresh ? 'fresh' : 'old';
    this.dot.dataset.lat = String(p.lat);
    this.dot.dataset.lon = String(p.lon);
    if (p.accuracy === null) {
      this.accuracy.style.display = 'none';
    } else {
      // Radius in pt: metres / (metres per pt at the latitude and zoom, DOM-5).
      const mpp = (2 * Math.PI * 6371000 * Math.cos((p.lat * Math.PI) / 180)) / (512 * 2 ** this.map.getZoom());
      const r = p.accuracy / mpp;
      this.accuracy.style.display = '';
      this.accuracy.style.left = `${pt.x - r}px`;
      this.accuracy.style.top = `${pt.y - r}px`;
      this.accuracy.style.width = `${2 * r}px`;
      this.accuracy.style.height = `${2 * r}px`;
      this.accuracy.classList.toggle('old', !p.fresh);
      this.accuracy.dataset.radiusM = String(p.accuracy);
    }
  }

  private drawSunLine(azimuth: number): void {
    const w = this.mapEl.clientWidth || window.innerWidth;
    const h = this.mapEl.clientHeight || window.innerHeight;
    const cx = w / 2;
    const cy = h / 2;
    const len = sunLineLength(cx, cy, azimuth, w, h, this.floatRects);
    const a = (azimuth * Math.PI) / 180;
    const x2 = cx + len * Math.sin(a);
    const y2 = cy - len * Math.cos(a);
    for (const l of [this.sunInk, this.sunFill]) {
      l.setAttribute('x1', String(cx));
      l.setAttribute('y1', String(cy));
      l.setAttribute('x2', String(x2));
      l.setAttribute('y2', String(y2));
    }
    this.sunLine.dataset.length = String(len);
  }

  // ------------------------------------------------------------------ layout

  /** Reads the safe-area insets (UI-10, WEB-19). */
  private readInsets(): Insets {
    const probe = document.getElementById('safe-area-probe') ?? createProbe();
    const cs = getComputedStyle(probe);
    return {
      T: parseFloat(cs.paddingTop) || 0,
      B: parseFloat(cs.paddingBottom) || 0,
      L: parseFloat(cs.paddingLeft) || 0,
      R: parseFloat(cs.paddingRight) || 0,
    };
  }

  relayout(): void {
    this.render();
  }

  private layout(): void {
    if (!this.visible) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const ins = this.readInsets();
    const app = this.app;
    const choice = chooseLayout(w, h, ins);
    this.layoutMode = choice.mode;
    const rects: Rect[] = [];
    const place = (e: HTMLElement, x: number, y: number, ww: number, hh: number | null, shown = true) => {
      e.style.display = shown ? '' : 'none';
      if (!shown) return;
      e.style.left = `${x}px`;
      e.style.top = `${y}px`;
      e.style.width = `${ww}px`;
      if (hh !== null) e.style.height = `${hh}px`;
    };
    const visibleRect = (x: number, y: number, ww: number, hh: number) => rects.push({ x, y, w: ww, h: hh });

    const compact = choice.mode === 'compact';
    const colX = ins.L + 8;
    const colW = choice.W;
    const top0 = ins.T + 8;
    const sunShade = app.overlay === 'sun-shade';

    // Row 1.
    const pillW = colW - 56;
    this.pill.style.width = `${pillW}px`;
    this.pill.style.height = 'auto';
    this.pill.style.left = `${colX}px`;
    this.pill.style.top = `${top0}px`;
    const pillH = Math.max(48, this.pill.offsetHeight);
    this.pill.style.height = `${pillH}px`;
    visibleRect(colX, top0, pillW, pillH);
    place(this.settingsButton, colX + colW - 48, top0, 48, 48);
    visibleRect(colX + colW - 48, top0, 48, 48);
    const row1End = top0 + pillH;

    // The toggle: compact row 2 of the column; wide: the right column's top.
    const tglX = compact ? colX : w - ins.R - 8 - choice.Wr;
    const tglW = compact ? colW : choice.Wr;
    const tglY = compact ? row1End + 8 : top0;
    this.toggle.style.width = `${tglW}px`;
    this.toggle.style.height = 'auto';
    this.toggle.style.left = `${tglX}px`;
    this.toggle.style.top = `${tglY}px`;
    const tglH = Math.max(48, this.toggle.offsetHeight);
    this.toggle.style.height = `${tglH}px`;
    visibleRect(tglX, tglY, tglW, tglH);

    // Natural sizes of the stack items.
    const statusW = Math.min(compact ? colW : choice.Wr, this.statusNaturalWidth());
    this.statusCard.style.width = `${statusW}px`;
    this.statusCard.style.height = 'auto';
    this.statusScroll.style.height = 'auto';
    this.statusCard.style.display = sunShade ? '' : 'none';
    const statusH = sunShade ? this.statusCard.offsetHeight : 0;

    const offline = !app.online;
    const slowed = !offline && app.slowed;
    const noticeEl = offline ? this.offlineNotice : slowed ? this.slowedNotice : null;
    this.offlineNotice.style.display = offline ? '' : 'none';
    this.slowedNotice.style.display = slowed ? '' : 'none';
    let noticeW = 0;
    let noticeH = 0;
    if (noticeEl) {
      const nw = Math.min(colW, measure(noticeEl.textContent ?? '', 'value') + 24 + 0.5);
      noticeEl.style.width = `${nw}px`;
      noticeEl.style.height = 'auto';
      noticeW = nw;
      noticeH = noticeEl.offsetHeight;
    }

    const hintShown = app.hintShown;
    const cardShown = !hintShown && app.attributionExpanded;
    const topCard = hintShown ? this.hint : cardShown ? this.attribution : null;
    this.hint.style.display = hintShown ? '' : 'none';
    this.attribution.style.display = cardShown ? '' : 'none';
    let topH = 0;
    let topMin = 0;
    if (topCard) {
      topCard.style.width = `${colW}px`;
      topCard.style.height = 'auto';
      const scroll = topCard === this.hint ? this.hintScroll : this.attributionScroll;
      scroll.style.height = 'auto';
      if (topCard === this.hint) fillAttribution(this.hintLines, colW - 24);
      else fillAttribution(this.attributionScroll, colW - 24);
      topH = topCard.offsetHeight;
      topMin = topCard === this.hint ? 24 + fontOf('secondary').lineHeight : 16 + fontOf('small').lineHeight;
    }

    const debugOn = !!this.debugBox.dataset.lines;
    this.debugBox.style.display = debugOn ? '' : 'none';
    let debugLines: number[] = [];
    if (debugOn) {
      for (const c of Array.from(this.debugBox.children)) (c as HTMLElement).style.display = '';
      this.debugBox.style.maxWidth = `${colW}px`;
      this.debugBox.style.width = 'auto';
      this.debugBox.style.height = 'auto';
      this.debugBox.style.left = `${colX}px`;
      debugLines = Array.from(this.debugBox.children).map((c) => (c as HTMLElement).offsetHeight || fontOf('mono').lineHeight);
    }

    // Panel natural height.
    const panelInner = compact ? w - ins.L - ins.R - 32 : colW - 32;
    const panelContent = this.panel.layout(panelInner);
    const padBottom = compact ? 8 + ins.B : 8;
    const panelNatural = 12 + panelContent + padBottom;

    const placeItems = (placed: { id: string; y: number; h: number; lines?: number }[], x: number) => {
      const shown = new Set(placed.map((p) => p.id));
      for (const p of placed) {
        if (p.id === 'status') {
          place(this.statusCard, x, p.y, statusW, p.h);
          // The card keeps its padding of 8 pt above and below; its content scrolls within (UI-12).
          this.statusScroll.style.height = `${p.h - 16}px`;
          this.statusScroll.style.overflowY = p.h < statusH - 0.5 ? 'auto' : 'hidden';
          visibleRect(x, p.y, statusW, p.h);
        } else if (p.id === 'notice' && noticeEl) {
          place(noticeEl, colX, p.y, noticeW, p.h);
          visibleRect(colX, p.y, noticeW, p.h);
        } else if (p.id === 'top' && topCard) {
          place(topCard, colX, p.y, colW, p.h);
          const scroll = topCard === this.hint ? this.hintScroll : this.attributionScroll;
          const pad = topCard === this.hint ? 24 : 16;
          scroll.style.height = `${p.h - pad}px`;
          scroll.style.overflowY = p.h < topH - 0.5 ? 'auto' : 'hidden';
          visibleRect(colX, p.y, colW, p.h);
        } else if (p.id === 'debug') {
          Array.from(this.debugBox.children).forEach((c, i) => ((c as HTMLElement).style.display = i < (p.lines ?? 0) ? '' : 'none'));
          this.debugBox.style.top = `${p.y}px`;
          this.debugBox.style.height = `${p.h}px`;
          this.debugBox.style.left = `${colX}px`;
          this.debugBox.style.display = '';
          visibleRect(colX, p.y, this.debugBox.offsetWidth, p.h);
        }
      }
      if (!shown.has('status')) this.statusCard.style.display = 'none';
      if (noticeEl && !shown.has('notice')) noticeEl.style.display = 'none';
      if (topCard && !shown.has('top')) topCard.style.display = 'none';
      if (!shown.has('debug')) this.debugBox.style.display = 'none';
    };

    let panelTop: number;
    let panelH: number;
    const B = ins.B;
    if (compact) {
      const items: StackItem[] = [];
      if (sunShade) items.push({ id: 'status', natural: statusH, min: Math.min(statusH, 34) });
      if (noticeEl) items.push({ id: 'notice', natural: noticeH, min: noticeH });
      if (topCard) items.push({ id: 'top', natural: topH, min: Math.min(topH, topMin) });
      if (debugOn) items.push({ id: 'debug', natural: 12 + debugLines.reduce((a, b) => a + b, 0), min: 0, lines: debugLines });
      // Row 2 and the notice keep their size; the rest gives way above the crosshair (UI-14).
      const limit = h / 2 - 24;
      const placed = stack(tglY + tglH + 8, items, limit);
      // The notice keeps its size and place even where it does not fit (UI-23).
      if (noticeEl && !placed.some((p) => p.id === 'notice')) {
        const statusP = placed.find((p) => p.id === 'status');
        placed.push({ id: 'notice', y: statusP ? statusP.y + statusP.h + 8 : tglY + tglH + 8, h: noticeH });
      }
      placeItems(placed, colX);
      let colEnd = tglY + tglH;
      for (const p of placed) colEnd = Math.max(colEnd, p.y + p.h);
      panelTop = Math.max(h - panelNatural, h / 2 + 24, colEnd + 64);
      panelH = h - panelTop;
      place(this.panel.el, 0, panelTop, w, panelH);
      this.panel.el.className = 'floating panel docked';
      this.panel.place(12, padBottom, 16 + ins.L, 16 + ins.R, panelH - 12 - padBottom, panelContent);
      rects.push({ x: 0, y: panelTop, w, h: panelH });
      // Buttons above the panel.
      place(this.locationButton, w - ins.R - 8 - 48, panelTop - 8 - 48, 48, 48);
      visibleRect(w - ins.R - 56, panelTop - 56, 48, 48);
      const attrShown = !hintShown && !app.attributionExpanded;
      place(this.attributionButton, ins.L + 16, panelTop - 48, 32, 32, attrShown);
      if (attrShown) visibleRect(ins.L + 16, panelTop - 48, 32, 32);
    } else {
      // Wide: left column top group and the panel at the bottom (UI-17).
      const bottomY = h - B - 8;
      let pTop = bottomY - panelNatural;
      const items: StackItem[] = [];
      if (noticeEl) items.push({ id: 'notice', natural: noticeH, min: noticeH });
      if (topCard) items.push({ id: 'top', natural: topH, min: Math.min(topH, topMin) });
      if (debugOn) items.push({ id: 'debug', natural: 12 + debugLines.reduce((a, b) => a + b, 0), min: 0, lines: debugLines });
      const start = row1End + 8;
      let placed = stack(start, items, pTop - 8, ['top']);
      const end = (ps: typeof placed) => ps.reduce((m, p) => Math.max(m, p.y + p.h), row1End);
      const wantTop = items.some((i) => i.id === 'top');
      const hasTop = placed.some((p) => p.id === 'top');
      if (wantTop && !hasTop) {
        // The panel takes only the room left before the top card goes (UI-17).
        const panelMin = 12 + this.panel.pinnedHeight + Math.min(48, panelContent - this.panel.pinnedHeight) + padBottom;
        // The top card at its minimum; the panel gives up the rest (UI-17).
        const minimal = items.filter((i) => i.id !== 'debug').map((i) => (i.id === 'top' ? { ...i, natural: i.min } : i));
        const withTop = stack(start, minimal, bottomY - panelMin - 8, ['top']);
        if (withTop.some((p) => p.id === 'top')) {
          placed = withTop;
          pTop = end(placed) + 8;
        }
      }
      pTop = Math.max(pTop, end(placed) + 8);
      placeItems(placed, colX);
      panelTop = pTop;
      panelH = bottomY - pTop;
      place(this.panel.el, colX, panelTop, colW, panelH);
      this.panel.el.className = 'floating panel wide';
      this.panel.place(12, padBottom, 16, 16, panelH - 12 - padBottom, panelContent);
      rects.push({ x: colX, y: panelTop, w: colW, h: panelH });
      // Right column: the status card below the toggle; the buttons at the bottom right.
      const lbY = h - B - 8 - 48;
      place(this.locationButton, w - ins.R - 8 - 48, lbY, 48, 48);
      visibleRect(w - ins.R - 56, lbY, 48, 48);
      const attrShown = !hintShown && !app.attributionExpanded;
      place(this.attributionButton, w - ins.R - 8 - 48 - 8 - 48 + 8, lbY + 8, 32, 32, attrShown);
      if (attrShown) visibleRect(w - ins.R - 112 + 8, lbY + 8, 32, 32);
      if (sunShade) {
        const rPlaced = stack(tglY + tglH + 8, [{ id: 'status', natural: statusH, min: Math.min(34, statusH) }], lbY - 8);
        placeItems(rPlaced, tglX);
        // placeItems hides items it did not place; restore the left column's own.
        for (const p of placed) {
          if (p.id === 'notice' && noticeEl) noticeEl.style.display = '';
          if (p.id === 'top' && topCard) topCard.style.display = '';
          if (p.id === 'debug') this.debugBox.style.display = '';
        }
      }
    }
    this.panelTop = panelTop;

    // Crosshair (UI-15) and the transient notice (UI-22).
    this.crosshair.style.left = `${w / 2 - 16}px`;
    this.crosshair.style.top = `${h / 2 - 16}px`;
    if (this.notice.style.display !== 'none') {
      const safeW = w - ins.L - ins.R;
      const maxW = Math.min(safeW - 16, 600);
      this.notice.style.maxWidth = `${maxW}px`;
      this.notice.style.width = 'auto';
      const nw = Math.min(maxW, this.notice.offsetWidth);
      const bottom = compact ? panelTop - 8 : h - ins.B - 8;
      const nh = this.notice.offsetHeight;
      this.notice.style.left = `${ins.L + (safeW - nw) / 2}px`;
      this.notice.style.top = `${bottom - nh}px`;
    }
    this.floatRects = rects;
    this.el.dataset.layout = choice.mode;
  }

  private statusNaturalWidth(): number {
    const legend = 16 + 6 + measure('Shade', 'value') + 16 + 16 + 6 + measure('Unknown', 'value');
    const notice = this.overlayNotice.textContent ? measure(this.overlayNotice.textContent, 'value') : 0;
    return Math.ceil(Math.max(legend, notice) + 24 + 0.5);
  }

  get mode(): 'compact' | 'wide' {
    return this.layoutMode;
  }

  get currentPanelTop(): number {
    return this.panelTop;
  }
}

function createProbe(): HTMLElement {
  const p = document.createElement('div');
  p.id = 'safe-area-probe';
  p.style.cssText =
    'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
    'padding:var(--safe-top, env(safe-area-inset-top, 0px)) var(--safe-right, env(safe-area-inset-right, 0px)) ' +
    'var(--safe-bottom, env(safe-area-inset-bottom, 0px)) var(--safe-left, env(safe-area-inset-left, 0px));';
  document.body.appendChild(p);
  return p;
}

export function wrapLon(lon: number): number {
  let l = ((((lon + 180) % 360) + 360) % 360) - 180;
  if (l === -180 && lon > 0) l = 180;
  return l;
}

/** The date chip (TIME-2): `<weekday> <day> <month>[ <year>]`. */
export function dateChipText(t: number, zone: string): string {
  const w = wallOf(t, zone);
  const nowYear = wallOf(Date.now(), zone).year;
  return `${WEEKDAYS[w.weekday]} ${w.day} ${MONTHS[w.month - 1]}${w.year !== nowYear ? ` ${w.year}` : ''}`;
}

/** The time chip (TIME-2): `HH:mm`, with the offset on a day whose offset changes. */
export function timeChipText(t: number, zone: string): string {
  const day = dayContaining(t, zone);
  const base = hhmm(t, zone);
  return offsetChangesOn(day, zone) ? `${base} ${offsetText(offsetMinutes(t, zone))}` : base;
}

/** A period ending at the end of the day ends at `00:00` (PSUN-9). */
function endOfDay(end: number, zone: string, ref: number): string {
  const off = offsetMinutes(end, zone);
  return off === ref ? '00:00' : `00:00 ${offsetText(off)}`;
}

/** The unknown hatching of UI-35 as a CSS image for a swatch (measured from its top-left corner). */
function hatchImage(): string {
  // Pixels with (x + y) mod 8 < 2 in Hatch, on Fog.
  let rects = '';
  for (let y = 0; y < 16; y++) {
    const first = (8 - (y % 8)) % 8;
    for (let x = first - 8; x < 16; x += 8) rects += `<rect x="${x}" y="${y}" width="2" height="1"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#E1E6EB"/><g fill="#66717D">${rects}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}


