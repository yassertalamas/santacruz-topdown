import * as THREE from 'three';
import { MapData } from '../map/MapData';
import { StreetFinder } from '../map/StreetFinder';
import { Seat } from '../plaza/layout';
import { NpcManager } from '../npc/NpcManager';
import { crearRed } from '../traffic/Carril';
import { crearPeatonales } from '../traffic/calles';
import { registrarPeatonales } from '../plaza/layout';
import { TrafficManager } from '../traffic/TrafficManager';
import { PLAZA } from '../config/plaza';
import { CollisionWorld, solidsFromBuildings } from '../physics/CollisionWorld';
import { PlayerController } from '../player/PlayerController';
import { createBuildings, buildingHeight } from '../world/BuildingsMesh';
import { PALETTE } from '../world/colors';
import { createGround, createPlazaLabel } from '../world/Ground';
import { crearAceras } from '../traffic/aceras';
import { createRoads } from '../world/RoadsMesh';
import { createLandmarks } from '../landmarks';
import { PLAYER_RADIUS } from '../player/PlayerController';
import { DebugOverlay } from './DebugOverlay';
import { Credits } from './Credits';
import { installDevShot } from './devShot';
import { Minimap } from './Minimap';
import { MenuInicio } from './MenuInicio';
import { esTactil, TouchControls } from './TouchControls';
import { Auto, circulosAuto, enPeatonal, RADIO_AUTO } from '../vehicles/Auto';
import { TomaVehiculo } from '../vehicles/TomaVehiculo';
import { Feria } from '../ambiente/Feria';
import { Escombros } from '../ambiente/Escombros';
import { Impactos } from '../vehicles/Impactos';
import { getPeatonales } from '../plaza/layout';
import { Skateboard } from '../vehicles/Skateboard';
import { Ciclo } from '../ambiente/Ciclo';
import { Farolas, puntosFarolas } from '../ambiente/Farolas';
import { LucesReales } from '../ambiente/Nocturnas';
import { Ventanas } from '../ambiente/Ventanas';
import { AMBIENTE } from '../config/ambiente';
import { FAROLAS_PLAZA } from '../landmarks/plaza';
import { AudioEngine } from '../audio/AudioEngine';
import { Reloj } from '../ambiente/Reloj';
import { torresCatedral } from '../landmarks/Catedral';
import { Surface } from '../vehicles/Surface';
import { VehicleManager } from '../vehicles/VehicleManager';
import { Interacciones } from '../interaccion/Interacciones';
import { cargar, guardar } from './guardado';
import { INTERACCION } from '../config/interaccion';
import { Energia } from './Energia';
import { Globos } from './Globos';
import { Palomas } from '../ambiente/Palomas';
import { PalomasRender } from '../ambiente/PalomasRender';
import { PALOMAS } from '../config/palomas';
import { crearRng } from '../npc/look';
import { elegirFrase } from '../interaccion/dialogo';

const SHADOWS = true;

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.3, 1200);
  map!: MapData;
  player!: PlayerController;
  world!: CollisionWorld;
  /** Puntos de asiento de la plaza (para los NPCs). */
  seats: Seat[] = [];
  auto!: Auto;
  /** El auto del jugador más los autos y motos que tomó del tráfico (los que dejó en la calle siguen siendo sólidos). */
  autos: Auto[] = [];
  toma!: TomaVehiculo;
  feria: Feria | null = null;
  escombros = new Escombros();
  impactos!: Impactos;
  private sun!: THREE.DirectionalLight;
  private debug!: DebugOverlay;
  private minimap!: Minimap;
  private tactil: TouchControls | null = null;
  menu!: MenuInicio;
  vehicles!: VehicleManager;
  interacciones!: Interacciones;
  private dineroEl = document.getElementById('dinero')!;
  private accionEl = document.getElementById('accion')!;
  surface!: Surface;
  npcs!: NpcManager;
  traffic!: TrafficManager;
  readonly reloj = new Reloj();
  readonly energia = new Energia();
  private readonly globos = new Globos();
  private ultimaFrase = '';
  private palomas!: Palomas;
  private palomasRender!: PalomasRender;
  private energiaEl = document.getElementById('energia')!;
  private horaInicial = this.reloj.hora;
  readonly audio = new AudioEngine();
  private ciclo!: Ciclo;
  private ambient!: THREE.AmbientLight;
  private farolas!: Farolas;
  private ventanas!: Ventanas;
  edificios!: ReturnType<typeof createBuildings>;
  private lucesReales!: LucesReales;
  private relojEl = document.getElementById('reloj')!;
  private relojT = 0;
  private street!: StreetFinder;
  private streetEl = document.getElementById('street')!;
  private streetT = 0;
  private readonly dir = new THREE.Vector3();
  private last = performance.now();

  constructor(private readonly host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = SHADOWS;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(PALETTE.sky);
    this.scene.fog = new THREE.Fog(PALETTE.sky, 220, 900);

    // Luz ambiente + sol direccional.
    this.ambient = new THREE.AmbientLight(0xffffff, 1.7);
    this.scene.add(this.ambient);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 1.9);
    this.sun.castShadow = SHADOWS;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -90; sc.right = 90; sc.top = 90; sc.bottom = -90; sc.near = 10; sc.far = 400;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.08;
    this.scene.add(this.sun, this.sun.target);

    this.ciclo = new Ciclo(this.sun, this.ambient, this.scene.background as THREE.Color, this.scene.fog as THREE.Fog);
    this.lucesReales = new LucesReales(this.scene);
    window.addEventListener('keydown', (e) => { if (e.code === 'KeyT' && !e.repeat) this.reloj.avanzar(1); }); // para probar el ciclo
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  async start(): Promise<void> {
    const geo = await (await fetch('data/centro.geojson')).json();
    this.map = new MapData(geo, 1); // 1 unidad = 1 metro
    const map = this.map;

    const lm = createLandmarks(map);
    this.edificios = createBuildings(map, lm.propios);
    this.scene.add(createGround(map), createRoads(map.roads), this.edificios.group, lm.group, createPlazaLabel(map));

    // calles con tráfico (carriles) y calles peatonales con sus cruces y bolardos
    const red = crearRed(map, PLAZA.monumento);
    const base = [...solidsFromBuildings(map.buildings, (b) => lm.heights.get(b.id) ?? buildingHeight(b)), ...lm.solids, ...this.edificios.solids];
    const previo = new CollisionWorld(base, map.width, map.height); // para elegir dónde caben los cruces (acera libre a ambos lados)
    const calles = crearPeatonales(map, red, (x, z, r) => !previo.collides(x, z, r));
    registrarPeatonales(calles.peatonales);
    this.scene.add(calles.group, crearAceras(map, red, calles));

    this.world = new CollisionWorld([...base, ...calles.solids], map.width, map.height);
    this.seats = lm.seats;
    this.street = new StreetFinder(map);

    const [sx, sz] = this.findFreeSpot(map.plazaCenter[0], map.plazaCenter[1]);
    this.player = new PlayerController(this.camera, this.renderer.domElement, this.world, sx, sz);
    this.scene.add(this.player.model.root);
    this.debug = new DebugOverlay(this.scene, this.world);

    // Patineta eléctrica aparcada en la calle junto a la plaza, orientada a lo largo de la calle.
    this.surface = new Surface(map);
    const spawn = this.findBoardSpawn(map);
    // antes que los vehículos: al bajar de uno, la misma pulsación de E no debe sentar al jugador
    this.interacciones = new Interacciones(this.player, () => this.vehicles, this.world, this.seats,
      () => (this.npcs.cerrado ? [] : this.npcs.npcs.filter((n) => n.tipo === 'vendedor')), lm.puestos, () => this.npcs.npcs);
    this.interacciones.alHablar = (n, tema) => {
      this.ultimaFrase = elegirFrase({ tipo: n.tipo, producto: n.producto, hora: this.reloj.hora, energia: this.energia.valor, tema }, Math.random, this.ultimaFrase);
      this.globos.mostrar(n, this.ultimaFrase);
    };
    window.addEventListener('keydown', (e) => { if (e.code === 'KeyE' && !e.repeat) this.interacciones.usar(); });
    this.vehicles = new VehicleManager(this.scene, this.player, this.world, [new Skateboard(this.world, this.surface, spawn.x, spawn.z, spawn.heading)]);
    this.debug.addExtra(() => this.vehicles.debugText());
    this.debug.addExtra(() => this.interacciones.debugText());
    this.interacciones.alSorbo = (c, n) => this.energia.comer(c, n);
    // sólo se guarda con la partida en marcha: en la pantalla de inicio todavía no se eligió entre Continuar e Iniciar
    const salvar = () => { if (!this.menu?.abierto || !this.menu.titulo) guardar({ dinero: this.interacciones.dinero, hora: this.reloj.hora, energia: this.energia.valor }); };
    setInterval(salvar, 5000);
    window.addEventListener('pagehide', salvar);
    document.addEventListener('visibilitychange', () => { if (document.hidden) salvar(); });
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyP' || e.repeat) return;
      if (this.menu.abierto) this.menu.reanudar();
      else { this.player.keys.clear(); document.exitPointerLock(); this.menu.pausar(); }
    });
    this.npcs = new NpcManager(map, this.world, this.surface, this.seats, this.scene);
    this.npcs.poblar();
    if (lm.feria) { this.feria = new Feria(this.npcs, lm.feria, crearRng(555)); this.debug.addExtra(() => `feria: ${this.feria!.total} personas`); }
    this.debug.addExtra(() => this.npcs.debugText(this.camera));
    for (const v of this.npcs.debug.objetos) { this.scene.add(v); this.debug.addVisual(v); }
    this.traffic = new TrafficManager(red, this.scene, calles.cruces, calles.peatonales);
    this.traffic.mundo = this.world;
    this.traffic.fuente = (out) => {
      let n = 0;
      for (const p of this.npcs.npcs) if (p.activo && n < out.length - 3) { const o = out[n++]; o.x = p.x; o.z = p.z; o.r = 0.35; o.vx = 0; o.vz = 0; o.margen = 0.7; }
      // jugador a pie o montado en la patineta (con hacia dónde va, para frenar antes si cruza), y patinetas aparcadas
      const j = out[n++], J = this.npcs.jugador;
      j.x = this.player.x; j.z = this.player.z; j.r = 0.45; j.vx = J.vx * 0.9; j.vz = J.vz * 0.9; j.margen = 0.7;
      for (const b of this.vehicles.vehicles) {
        const esAuto = b instanceof Auto;
        if (b === this.vehicles.active && !esAuto) continue;
        const puntos: [number, number][] = esAuto ? circulosAuto(b.x, b.z, b.heading, b.espec) : [[b.x, b.z]];
        for (const [x, z] of puntos) if (n < out.length) { const o = out[n++]; o.x = x; o.z = z; o.r = esAuto ? b.radio : 0.3; o.vx = 0; o.vz = 0; o.margen = 0.25; }
      }
      return n;
    };
    this.npcs.cruces = calles.cruces;
    this.npcs.trafico = this.traffic;
    this.traffic.poblar();
    // el auto del jugador: en una calle sin tráfico, junto al bordillo, lo más cerca posible de donde empieza
    const sitio = this.findCarSpawn(map);
    this.auto = new Auto(this.world, this.surface, getPeatonales(), sitio.x, sitio.z, sitio.heading);
    this.auto.gente = () => this.npcs.npcs.filter((p) => p.activo);
    this.vehicles.añadir(this.auto);
    this.auto.atropella = true;
    this.autos = [this.auto];
    this.scene.add(this.escombros.mesh);
    this.impactos = new Impactos(this.world, this.escombros, () => this.autos, () => this.npcs.npcs, () => lm.feria?.kioscos ?? [], this.npcs, (n, t) => this.globos.mostrar(n, t));
    this.world.setExtra(this.autos.map((a) => a.solido()));
    // autos y motos del tráfico: se pueden tomar (el conductor baja de buena manera) y quedan donde se dejan
    this.toma = new TomaVehiculo(this.player, this.vehicles, this.traffic, this.npcs, this.world, this.surface, getPeatonales(), () => this.npcs.npcs.filter((p) => p.activo));
    this.toma.alCrear = (a) => { a.atropella = true; this.autos.push(a); };
    this.toma.alQuitar = (a) => { this.autos = this.autos.filter((o) => o !== a); };
    this.toma.alHablar = (n, texto) => this.globos.mostrar(n, texto);
    this.vehicles.externo = (x, z) => this.toma.candidato(x, z);
    this.vehicles.alTomarExterno = () => { const c = this.toma.candidato(this.player.x, this.player.z); if (c) this.toma.iniciar(c.vehiculo); };
    this.debug.addExtra(() => this.traffic.debugText(this.camera));
    for (const v of this.traffic.debug.objetos) { this.scene.add(v); this.debug.addVisual(v); }
    // noche: farolas de las calles (+ halos en las de la plaza) y ventanas encendidas
    this.farolas = new Farolas(puntosFarolas(map, PLAZA.monumento, (x, z) => !this.world.collides(x, z, 0.4) && !this.surface.isRoad(x, z)), FAROLAS_PLAZA);
    this.ventanas = new Ventanas(this.edificios.ventanas, PLAZA.monumento, (x, z) => !this.world.collides(x, z, 0));
    this.scene.add(this.farolas.group, this.ventanas.mesh);
    // palomas: bandadas repartidas por la plaza (en suelo libre) y el atrio de la Catedral
    const libre = (x: number, z: number) => !this.world.collides(x, z, 0.3) && !this.surface.isRoad(x, z);
    const azar = crearRng(2024), centros: { x: number; z: number }[] = [];
    const [mx, mz] = PLAZA.monumento, [ax0, az0, ax1, az1] = PLAZA.vista.atrio;
    for (let i = 0; i < 400 && centros.length < PALOMAS.bandadas; i++) {
      const enAtrio = centros.length % 3 === 2;
      const a = azar() * Math.PI * 2, r = Math.sqrt(azar()) * PALOMAS.radioMonumento;
      const x = enAtrio ? ax0 + azar() * (ax1 - ax0) : mx + Math.cos(a) * r, z = enAtrio ? az0 + azar() * (az1 - az0) : mz + Math.sin(a) * r;
      if (libre(x, z) && libre(x + 1.5, z) && libre(x - 1.5, z) && libre(x, z + 1.5) && libre(x, z - 1.5)) centros.push({ x, z });
    }
    this.palomas = new Palomas(centros, libre, azar);
    this.palomasRender = new PalomasRender(this.palomas);
    this.scene.add(this.palomasRender.group);
    this.debug.addExtra(() => `palomas ${this.palomas.palomas.length} (${this.palomas.palomas.filter((p) => p.estado === 'vuela').length} volando)`);
    this.debug.addExtra(() => this.cicloText());
    this.audio.setTorres(torresCatedral());
    this.audio.fuentes = { vehiculos: this.traffic.vehiculos, npcs: this.npcs.npcs, esCalle: (x, z) => this.surface.isRoad(x, z) };
    this.reloj.alHoraEnPunto((h) => this.audio.campanadasDeLaHora(h));
    this.debug.addExtra(() => this.audio.debugText());
    this.minimap = new Minimap(map);
    new Credits();

    const prompt = document.getElementById('prompt')!;
    const canvas = this.renderer.domElement;
    // el navegador bloquea el audio hasta un gesto: el primer clic lo arranca
    prompt.addEventListener('click', () => { this.audio.iniciar(); if (!this.tactil) canvas.requestPointerLock(); });
    canvas.addEventListener('click', () => { this.audio.iniciar(); if (!this.tactil && document.pointerLockElement !== canvas) canvas.requestPointerLock(); });
    if (esTactil()) {
      // sin ratón que capturar: el primer toque cierra el cartel y arranca el audio
      this.tactil = new TouchControls(canvas, this.player);
      prompt.textContent = 'Tocá para seguir';
      prompt.addEventListener('click', () => prompt.classList.add('hidden'));
    }
    window.addEventListener('keydown', () => this.audio.iniciar());
    document.addEventListener('pointerlockchange', () => prompt.classList.toggle('hidden', document.pointerLockElement === canvas));

    if (import.meta.env.DEV) { (window as unknown as { __game: Game }).__game = this; installDevShot(this); }
    document.getElementById('loading')?.remove();
    prompt.classList.add('hidden'); // lo reemplaza el menú; vuelve si se libera el ratón con Esc
    this.player.model.root.visible = false;
    const empezar = () => {
      this.player.model.root.visible = true;
      this.camera.fov = 60; this.camera.updateProjectionMatrix();
      this.audio.iniciar();
      if (!this.tactil) canvas.requestPointerLock();
    };
    this.menu = new MenuInicio(!!this.tactil, () => cargar() !== null, {
      iniciar: () => {
        this.interacciones.dinero = INTERACCION.cafe.dineroInicial; this.reloj.hora = this.horaInicial; this.energia.reiniciar();
        guardar({ dinero: this.interacciones.dinero, hora: this.reloj.hora, energia: this.energia.valor });
        empezar();
      },
      continuar: () => {
        const p = cargar();
        if (p) { this.interacciones.dinero = p.dinero; this.reloj.hora = p.hora; this.energia.reiniciar(p.energia); }
        empezar();
      },
      reanudar: () => { this.audio.iniciar(); if (!this.tactil) canvas.requestPointerLock(); },
      guardarYSalir: () => { guardar({ dinero: this.interacciones.dinero, hora: this.reloj.hora, energia: this.energia.valor }); location.reload(); },
    });
    this.player.update(0); // posiciona la cámara antes del primer frame
    requestAnimationFrame(() => this.frame());
  }

  /** Espiral desde (x, z) hasta hallar un punto libre de edificios. */
  private findFreeSpot(x: number, z: number): [number, number] {
    for (let r = 0; r < 60; r += 1) {
      for (let a = 0; a < 12; a++) {
        const px = x + Math.cos((a / 12) * Math.PI * 2) * r, pz = z + Math.sin((a / 12) * Math.PI * 2) * r;
        if (!this.world.collides(px, pz, PLAYER_RADIUS + 0.2)) return [px, pz];
      }
    }
    return [x, z];
  }

  /** Punto de calzada libre lo más cerca posible del borde de la plaza (al lado del jugador). */
  private findBoardSpawn(map: MapData): { x: number; z: number; heading: number } {
    const [cx, cz] = map.plazaCenter;
    
    const free = (x: number, z: number) => !this.world.collides(x, z, 1.2) && this.surface.isRoad(x, z);
    const near = this.surface.nearestRoadPoint(this.player.x, this.player.z, 200, free)
      ?? this.surface.nearestRoadPoint(cx, cz, 400, free);
    if (!near) return { x: this.player.x + 3, z: this.player.z, heading: 0 };
    // se aparca junto al bordillo, en la acera del lado de la plaza, y no en mitad de la calzada (donde cortaría el tráfico)
    const dx = cx - near.x, dz = cz - near.z, l = Math.hypot(dx, dz) || 1;
    for (let d = 0.5; d < 12; d += 0.25) {
      const x = near.x + (dx / l) * d, z = near.z + (dz / l) * d;
      if (!this.surface.isRoad(x, z)) {
        const px = x + (dx / l) * 0.9, pz = z + (dz / l) * 0.9;
        return !this.world.collides(px, pz, 1.2) ? { x: px, z: pz, heading: near.heading } : near;
      }
    }
    return near;
  }

  /** Calzada sin tráfico ni peatonal donde cabe el auto, a ser posible arrimado al bordillo. */
  private findCarSpawn(map: MapData): { x: number; z: number; heading: number } {
    const peatonales = getPeatonales(), patineta = this.vehicles.vehicles[0];
    const libre = (x: number, z: number, heading: number) =>
      this.surface.isRoad(x, z) && !enPeatonal(peatonales, x, z, 3) && !this.traffic.calzada(x, z) &&
      Math.hypot(x - patineta.x, z - patineta.z) > 6 &&
      circulosAuto(x, z, heading).every(([cx, cz]) => !this.world.collides(cx, cz, RADIO_AUTO + 0.1));
    const [sx, sz] = [this.player.x, this.player.z];
    let elegido: { x: number; z: number; heading: number } | null = null;
    this.surface.nearestRoadPoint(sx, sz, 600, (x, z) => {
      const p = this.surface.nearestRoadPoint(x, z, 0.5);
      if (!p || !libre(x, z, p.heading)) return false;
      elegido = { x, z, heading: p.heading };
      return true;
    });
    if (!elegido) return { x: map.plazaCenter[0], z: map.plazaCenter[1], heading: 0 };
    const c: { x: number; z: number; heading: number } = elegido;
    const nx = Math.cos(c.heading), nz = -Math.sin(c.heading);
    for (let d = 3; d > 0; d -= 0.25) if (libre(c.x + nx * d, c.z + nz * d, c.heading) && this.surface.isRoad(c.x + nx * (d + 1), c.z + nz * (d + 1))) return { x: c.x + nx * d, z: c.z + nz * d, heading: c.heading };
    return c;
  }

  private cicloText(): string {
    const e = this.ciclo.estado;
    return `hora ${this.reloj.texto} · fase ${e.fase} · noche ${e.noche.toFixed(2)} · luces ${e.luces.toFixed(2)} · sol ${(e.elevacion * 57.3).toFixed(0)}°\n` +
      `luces reales activas ${this.lucesReales.activas} · farolas ${this.farolas.total} · ventanas encendidas ${this.ventanas.total} · puestos ${this.npcs.cerrado ? 'cerrados' : 'abiertos'}`;
  }

  private resize(): void {
    const w = this.host.clientWidth || window.innerWidth, h = this.host.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private energiaPct = -1;
  private mostrarEnergia(): void {
    const pct = Math.round(this.energia.valor);
    if (pct === this.energiaPct) return;
    this.energiaPct = pct;
    this.energiaEl.firstElementChild!.setAttribute('style', `transform:scaleX(${pct / 100})`);
    this.energiaEl.classList.toggle('baja', pct < 30 && !this.energia.cansado);
    this.energiaEl.classList.toggle('agotada', this.energia.cansado);
  }

  private frame(): void {
    const now = performance.now();
    const dt = (now - this.last) / 1000;
    this.last = now;

    const enMenu = this.menu.abierto; // con el menú abierto la ciudad vive, pero no corren el reloj ni el jugador
    const portada = enMenu && this.menu.titulo;
    if (!enMenu) this.vehicles.update(dt, this.debug.enabled);
    this.world.setExtra(this.autos.map((a) => a.solido()));
    if (!enMenu) { this.interacciones.update(Math.min(dt, 0.05)); }
    this.accionEl.classList.toggle('hidden', !this.interacciones.aviso);
    if (this.interacciones.aviso) this.accionEl.innerHTML = `<kbd>E</kbd> ${this.interacciones.aviso}`;
    if (this.tactil) {
      const v = this.vehicles;
      this.tactil.accion(v.state === 'riding' ? 'Bajar' : v.state === 'foot' && v.hayCerca ? (v.nearby?.prompts.mount ?? v.cercaExterno!.label) : this.interacciones.aviso);
    }
    const bs = `Bs ${this.interacciones.dinero}`;
    if (this.dineroEl.textContent !== bs) this.dineroEl.textContent = bs;
    if (!enMenu) {
      this.energia.update(dt, { corriendo: this.player.running && this.player.speed > 1, caminando: this.player.speed > 0.5, sentado: this.interacciones.estado === 'sentado' });
      this.player.puedeCorrer = this.energia.puedeCorrer;
      this.player.update(dt); this.reloj.update(dt);
    }
    this.mostrarEnergia();
    if (enMenu) this.globos.limpiar(); else this.globos.update(dt, this.camera);
    const est = this.ciclo.update(this.reloj.hora);
    const rapido = this.vehicles.state === 'riding' ? Math.abs(this.vehicles.active?.speed ?? 0) : this.player.speed;
    this.palomas.update(dt, { x: this.player.x, z: this.player.z, velocidad: rapido });
    this.palomasRender.update(est.noche < PALOMAS.duermen);
    this.farolas.update(est.luces); this.ventanas.update(est.luces);
    this.lucesReales.update(est.luces, this.player.x, this.player.z);
    this.traffic.noche = est.noche; this.traffic.render.luces = est.luces;
    this.npcs.nivelGente = 1 + (AMBIENTE.vida.gente.noche - 1) * est.noche;
    const P = AMBIENTE.vida.puestos, h = this.reloj.hora;
    this.npcs.cerrado = h >= P.cierran || h < P.abren;
    const A = AMBIENTE.vida.audio;
    this.audio.niveles.pajaros = 1 + (A.pajarosNoche - 1) * est.noche;
    this.audio.niveles.gente = 1 + (A.genteNoche - 1) * est.noche;
    this.audio.niveles.grillos = A.grillosNoche * est.noche;
    this.traffic.update(dt);
    this.npcs.update(dt, { x: this.player.x, z: this.player.z, montado: this.vehicles.active !== null });
    if (!enMenu) { this.toma.update(Math.min(dt, 0.05)); this.impactos.update(Math.min(dt, 0.05)); }
    this.escombros.update(Math.min(dt, 0.05));

    // El sol (y su frustum de sombras) sigue al jugador (o a lo que muestra el menú).
    const { x, z } = portada ? this.menu.encuadrar(dt, this.camera) : this.player;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x + this.ciclo.haciaLuz.x * 120, this.ciclo.haciaLuz.y * 120, z + this.ciclo.haciaLuz.z * 120);

    this.camera.getWorldDirection(this.dir);
    this.audio.update(dt, { x, z, adelanteX: this.dir.x, adelanteZ: this.dir.z, enPie: this.vehicles.state === 'foot' && this.interacciones.estado === 'libre', enPatineta: this.vehicles.state === 'riding' && this.vehicles.active?.id === 'patineta', velocidad: this.vehicles.state === 'riding' ? Math.abs(this.vehicles.active?.speed ?? 0) : this.player.speed });

    this.relojT += dt;
    if (this.relojT > 0.25) { this.relojT = 0; this.relojEl.textContent = `${this.reloj.texto} · ${est.fase}`; }
    this.streetT += dt;
    if (this.streetT > 0.25) {
      this.streetT = 0;
      this.streetEl.textContent = this.street.nearest(x, z, 40) ?? '—';
    }

    this.edificios.actualizar(x, z);
    this.minimap.update(x, z, this.player.viewYaw, this.vehicles.markers());
    this.debug.update(dt, x, z, this.player.speed, this.renderer);
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(() => this.frame());
  }
}
