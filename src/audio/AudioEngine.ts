import { AUDIO as A } from '../config/audio';
import { campanadas, repartirVoces, unoPorGrupo } from './logica';
import * as S from './sintesis';

/** Lo que el motor necesita saber de los vehículos y NPCs (sin depender de sus clases). */
export interface FuentesAudio {
  vehiculos: readonly { id: number; tipo: 'auto' | 'moto'; x: number; z: number; v: number }[];
  npcs: readonly { id: number; activo: boolean; estado: string; socio: unknown; x: number; z: number }[];
  esCalle(x: number, z: number): boolean;
}

export interface EstadoOyente {
  x: number; z: number; adelanteX: number; adelanteZ: number;
  /** A pie (suenan pasos) o montado en la patineta (suenan las ruedas). */
  enPie: boolean; enPatineta: boolean; velocidad: number;
}

/** Niveles 0..1 de los sonidos que dependen de la hora (la fase de día/noche los mueve). */
export interface NivelesAmbiente { gente: number; pajaros: number; grillos: number }

const archivos = import.meta.glob('/sounds/*.{ogg,mp3,wav}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

interface VozMotor { g: GainNode; p: PannerNode; a: OscillatorNode; b: OscillatorNode; filtro: BiquadFilterNode; id: number | null }
interface VozConv { g: GainNode; p: PannerNode; src: AudioBufferSourceNode; id: number | null }

const aleatorio = (r: [number, number]) => r[0] + Math.random() * (r[1] - r[0]);

/**
 * Audio del juego con Web Audio: sonidos propios de `sounds/` (murmullo, pajaros, conversacion, campana, paso_baldosa,
 * paso_calle, patineta, grillos; .ogg/.mp3/.wav) y, si falta alguno, versión procedural. Posicional con PannerNode
 * (equalpower, barato). El navegador bloquea el audio hasta un gesto: `iniciar()` se llama desde un clic.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private listo = false;
  private hayMurmullo = false;
  private hayRueda = false;
  private hayConversacion = false;
  private pidioIniciar = false;
  silenciado = false;
  niveles: NivelesAmbiente = { gente: 1, pajaros: 1, grillos: 0 };
  fuentes: FuentesAudio | null = null;

  private readonly buf = new Map<string, AudioBuffer>();
  private readonly propios = new Set<string>();
  private motores: VozMotor[] = [];
  private asigMotor = new Map<number, number>();
  private conv: VozConv[] = [];
  private asigConv = new Map<number, number>();
  private gGente!: GainNode;
  private gRueda!: GainNode;
  private fRueda!: BiquadFilterNode;
  private srcRueda!: AudioBufferSourceNode;
  private bus!: { pasos: GainNode; pajaros: GainNode; grillos: GainNode; campanas: GainNode };
  private tVoces = 0;
  private tPajaro = 2;
  private tGrillo = 3;
  private zancada = 0;
  private transitorias = 0;
  private torres: { x: number; z: number; reloj: boolean }[] = [];
  private pasoN = 0;
  private aviso: HTMLElement | null = null;
  private avisoT = 0;

  constructor() {
    window.addEventListener('keydown', (e) => { if (e.code === 'KeyM' && !e.repeat) this.alternarSilencio(); });
  }

  setTorres(t: { x: number; z: number; reloj: boolean }[]): void { this.torres = t; }

  /** ¿Hay que reproducir este sonido? Con archivo propio sí; el sintético solo si `AUDIO.procedural`. */
  private hay(nombre: string): boolean { return A.procedural || this.propios.has(nombre); }

  get disponible(): boolean { return this.listo; }

  /** Llamar desde un gesto del usuario (clic): crea el contexto, lo reanuda y arranca los loops. */
  iniciar(): void {
    if (this.pidioIniciar) { void this.ctx?.resume(); return; }
    this.pidioIniciar = true;
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    void this.ctx.resume();
    void this.cargarArchivos().then(() => this.construir());
  }

  private async cargarArchivos(): Promise<void> {
    const ctx = this.ctx!;
    await Promise.all(Object.entries(archivos).map(async ([ruta, url]) => {
      const nombre = ruta.split('/').pop()!.replace(/\.[^.]+$/, '');
      try {
        const b = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
        this.buf.set(nombre, b); this.propios.add(nombre);
      } catch { console.warn(`sounds/${nombre}: no se pudo decodificar; se usa el sonido procedural`); }
    }));
  }

  private buffer(nombre: string, gen: () => Float32Array): AudioBuffer {
    const hit = this.buf.get(nombre);
    if (hit) return hit;
    const d = gen(), b = this.ctx!.createBuffer(1, d.length, A.muestreo);
    b.copyToChannel(d as Float32Array<ArrayBuffer>, 0);
    this.buf.set(nombre, b);
    return b;
  }

  private nodoGanancia(v: number, destino: AudioNode): GainNode { const g = this.ctx!.createGain(); g.gain.value = v; g.connect(destino); return g; }

  private panner(refDistancia: number, rolloff: number, destino: AudioNode): PannerNode {
    const p = this.ctx!.createPanner();
    p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = refDistancia; p.rolloffFactor = rolloff;
    p.connect(destino);
    return p;
  }

  private construir(): void {
    const ctx = this.ctx!, V = A.volumen;
    this.master = this.nodoGanancia(this.silenciado ? 0 : A.maestro, ctx.destination);
    this.bus = {
      pasos: this.nodoGanancia(V.pasos, this.master), pajaros: this.nodoGanancia(V.pajaros, this.master),
      grillos: this.nodoGanancia(V.grillos, this.master), campanas: this.nodoGanancia(V.campanas, this.master),
    };
    // base: murmullo en loop
    this.gGente = this.nodoGanancia(0, this.master);
    this.hayMurmullo = this.hay('murmullo');
    if (this.hayMurmullo) {
      const murmullo = ctx.createBufferSource();
      murmullo.buffer = this.buffer('murmullo', () => S.murmullo(A.muestreo)); murmullo.loop = true;
      murmullo.connect(this.gGente); murmullo.start(0, Math.random() * 3);
    }
    // si hay un loop propio de pájaros o grillos, suena continuo en lugar de las frases procedurales
    for (const [nombre, bus] of [['pajaros', this.bus.pajaros], ['grillos', this.bus.grillos]] as const) {
      const b = this.buf.get(nombre);
      if (!b) continue;
      const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(bus); s.start(0, Math.random() * b.duration);
    }
    // ruedas de la patineta
    this.hayRueda = this.hay('patineta');
    this.gRueda = this.nodoGanancia(0, this.master);
    this.fRueda = ctx.createBiquadFilter(); this.fRueda.type = 'bandpass'; this.fRueda.Q.value = 0.8; this.fRueda.frequency.value = 600;
    this.srcRueda = ctx.createBufferSource();
    this.srcRueda.buffer = this.buffer('patineta', () => S.rodadura(A.muestreo)); this.srcRueda.loop = true;
    this.srcRueda.connect(this.fRueda); this.fRueda.connect(this.gRueda); if (this.hayRueda) this.srcRueda.start(0);
    // motores: pocas voces fijas que se reasignan a los vehículos más cercanos
    for (let i = 0; A.procedural && i < A.motor.voces; i++) {
      const p = this.panner(A.motor.refDistancia, A.motor.rolloff, this.master), g = this.nodoGanancia(0, p);
      const filtro = ctx.createBiquadFilter(); filtro.type = 'lowpass'; filtro.Q.value = 1.2; filtro.connect(g);
      const a = ctx.createOscillator(), b = ctx.createOscillator();
      a.type = 'triangle'; b.type = 'triangle'; b.detune.value = 14 + i * 3;
      a.connect(filtro); b.connect(filtro);
      const lfo = ctx.createOscillator(), prof = ctx.createGain(); // temblor del motor
      lfo.frequency.value = 7 + i * 1.3; prof.gain.value = 2.5; lfo.connect(prof); prof.connect(a.frequency); prof.connect(b.frequency);
      a.start(); b.start(); lfo.start();
      this.motores.push({ g, p, a, b, filtro, id: null });
    }
    // grupos conversando
    this.hayConversacion = this.hay('conversacion');
    const conv = this.hayConversacion ? this.buffer('conversacion', () => S.conversacion(A.muestreo)) : null;
    for (let i = 0; conv && i < A.conversacion.voces; i++) {
      const p = this.panner(A.conversacion.refDistancia, A.conversacion.rolloff, this.master), g = this.nodoGanancia(0, p);
      const src = ctx.createBufferSource(); src.buffer = conv; src.loop = true; src.playbackRate.value = 0.9 + i * 0.07;
      src.connect(g); src.start(0, Math.random() * conv.duration);
      this.conv.push({ g, p, src, id: null });
    }
    this.aviso = document.createElement('div');
    this.aviso.style.cssText = 'position:fixed;left:50%;top:14%;transform:translateX(-50%);font:bold 18px system-ui,sans-serif;color:#fff;background:#000a;padding:6px 14px;border-radius:6px;pointer-events:none;opacity:0;transition:opacity .3s';
    document.body.appendChild(this.aviso);
    this.listo = true;
  }

  alternarSilencio(): void {
    this.silenciado = !this.silenciado;
    if (this.listo) this.master.gain.setTargetAtTime(this.silenciado ? 0 : A.maestro, this.ctx!.currentTime, 0.05);
    if (this.aviso) { this.aviso.textContent = this.silenciado ? 'Sonido silenciado (M)' : 'Sonido activado (M)'; this.aviso.style.opacity = '1'; this.avisoT = 1.6; }
  }

  // ── sonidos puntuales ──

  private uno(b: AudioBuffer, destino: AudioNode, rate = 1, retardo = 0): AudioBufferSourceNode {
    const s = this.ctx!.createBufferSource();
    s.buffer = b; s.playbackRate.value = rate; s.connect(destino);
    this.transitorias++;
    s.onended = () => { this.transitorias--; s.disconnect(); };
    s.start(this.ctx!.currentTime + retardo);
    return s;
  }

  /** Campanadas desde las torres de la Catedral: una por cada hora de 12 h, alternando torres. */
  campanadasDeLaHora(hora: number): void {
    if (!this.listo || !this.torres.length || !this.hay('campana')) return;
    const n = campanadas(hora), C = A.campanas;
    const graves = [this.buffer('campana', () => S.campana(A.muestreo, 196)), this.buffer('campana_aguda', () => S.campana(A.muestreo, 262))];
    for (let i = 0; i < n; i++) {
      const t = this.torres[i % this.torres.length];
      const p = this.panner(C.refDistancia, C.rolloff, this.bus.campanas);
      p.positionX.value = t.x; p.positionY.value = C.altura; p.positionZ.value = t.z;
      const b = this.propios.has('campana') ? graves[0] : graves[t.reloj ? 0 : 1];
      this.uno(b, p, 1, 0.1 + i * C.intervalo).addEventListener('ended', () => p.disconnect());
    }
  }

  private paso(esCalle: boolean, correr: boolean): void {
    const tipo = esCalle ? 'calle' : 'baldosa', v = this.pasoN++ % 3;
    if (!this.hay(`paso_${tipo}`)) return;
    const b = this.propios.has(`paso_${tipo}`) ? this.buf.get(`paso_${tipo}`)! : this.buffer(`paso_${tipo}_${v}`, () => S.paso(A.muestreo, tipo, v));
    this.uno(b, this.bus.pasos, (correr ? 1.12 : 1) * (0.94 + Math.random() * 0.12));
  }

  private frase(nombre: 'pajaro' | 'grillo', bus: GainNode): void {
    const v = Math.floor(Math.random() * 4);
    const b = this.buffer(`${nombre}_${v}`, () => (nombre === 'pajaro' ? S.pajaro(A.muestreo, v) : S.grillo(A.muestreo, v)));
    const pan = this.ctx!.createStereoPanner(); pan.pan.value = Math.random() * 1.6 - 0.8; pan.connect(bus);
    const g = this.nodoGanancia(0.2 + Math.random() * 0.5, pan); // lejos o cerca
    this.uno(b, g, 0.85 + Math.random() * 0.4).addEventListener('ended', () => { g.disconnect(); pan.disconnect(); });
  }

  // ── por frame ──

  update(dt: number, o: EstadoOyente): void {
    if (this.avisoT > 0) { this.avisoT -= dt; if (this.avisoT <= 0 && this.aviso) this.aviso.style.opacity = '0'; }
    if (!this.listo || !this.fuentes) return;
    const ctx = this.ctx!, t = ctx.currentTime, L = ctx.listener;
    L.positionX.value = o.x; L.positionY.value = 1.6; L.positionZ.value = o.z;
    L.forwardX.value = o.adelanteX; L.forwardY.value = 0; L.forwardZ.value = o.adelanteZ;
    L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;

    // base: murmullo
    this.gGente.gain.setTargetAtTime(A.volumen.gente * this.niveles.gente, t, 0.5);
    // pájaros y grillos: frases al azar (salvo que haya un loop propio)
    if (A.procedural && !this.propios.has('pajaros') && this.niveles.pajaros > 0.03) {
      this.tPajaro -= dt;
      if (this.tPajaro <= 0) { this.frase('pajaro', this.bus.pajaros); this.tPajaro = aleatorio(A.pajaros.cada) / this.niveles.pajaros; }
    }
    this.bus.pajaros.gain.setTargetAtTime(A.volumen.pajaros * Math.min(1, this.niveles.pajaros * 1.5), t, 0.5);
    if (A.procedural && !this.propios.has('grillos') && this.niveles.grillos > 0.03) {
      this.tGrillo -= dt;
      if (this.tGrillo <= 0) { this.frase('grillo', this.bus.grillos); this.tGrillo = aleatorio(A.grillos.cada) / this.niveles.grillos; }
    }
    this.bus.grillos.gain.setTargetAtTime(A.volumen.grillos * Math.min(1, this.niveles.grillos * 1.5), t, 0.5);

    // pasos
    if (o.enPie && o.velocidad > 0.3) {
      const correr = o.velocidad > A.pasos.velocidadCorrer;
      this.zancada += o.velocidad * dt;
      if (this.zancada >= (correr ? A.pasos.zancadaCorrer : A.pasos.zancadaCaminar)) { this.zancada = 0; this.paso(this.fuentes.esCalle(o.x, o.z), correr); }
    } else if (!o.enPie) this.zancada = 0;
    // ruedas de la patineta: el tono sube con la velocidad
    const v = o.enPatineta ? Math.abs(o.velocidad) : 0;
    this.gRueda.gain.setTargetAtTime(o.enPatineta ? A.volumen.patineta * Math.min(1, v / 8) : 0, t, 0.08);
    this.fRueda.frequency.setTargetAtTime(350 + v * 110, t, 0.08);
    this.srcRueda.playbackRate.setTargetAtTime(0.7 + v * 0.05, t, 0.1);

    // motores y conversaciones: se reasignan unas 8 veces por segundo
    this.tVoces -= dt;
    if (this.tVoces <= 0) { this.tVoces = 0.12; this.actualizarMotores(o, t); this.actualizarConversaciones(o, t); }
  }

  private actualizarMotores(o: EstadoOyente, t: number): void {
    if (!this.motores.length) return;
    const M = A.motor, vs = this.fuentes!.vehiculos;
    const cand = vs.map((v) => ({ id: v.id, d: Math.hypot(v.x - o.x, v.z - o.z) }));
    this.asigMotor = repartirVoces(cand, this.asigMotor, M.voces, M.alcance);
    const usadas = new Set<number>();
    for (const veh of vs) {
      const idx = this.asigMotor.get(veh.id);
      if (idx === undefined) continue;
      usadas.add(idx);
      const vz = this.motores[idx], c = veh.tipo === 'moto' ? M.moto : M.auto;
      const nueva = vz.id !== veh.id;
      vz.id = veh.id;
      vz.p.positionX.value = veh.x; vz.p.positionY.value = 0.6; vz.p.positionZ.value = veh.z;
      const f = c.base + c.porVelocidad * veh.v, tc = nueva ? 0.01 : 0.12;
      vz.a.frequency.setTargetAtTime(f, t, tc); vz.b.frequency.setTargetAtTime(f * 1.005, t, tc);
      vz.filtro.frequency.setTargetAtTime(c.filtro + c.filtroVel * veh.v, t, 0.12);
      vz.g.gain.setTargetAtTime(A.volumen.motor * c.nivel * (0.4 + 0.6 * Math.min(1, veh.v / 6)), t, nueva ? 0.25 : 0.1);
    }
    this.motores.forEach((vz, i) => { if (!usadas.has(i)) { vz.id = null; vz.g.gain.setTargetAtTime(0, t, 0.15); } });
  }

  private actualizarConversaciones(o: EstadoOyente, t: number): void {
    if (!this.hayConversacion) return;
    const C = A.conversacion, ps: { id: number; x: number; z: number; d: number }[] = [];
    for (const n of this.fuentes!.npcs) {
      if (!n.activo || !(n.estado === 'conversar' || (n.estado === 'sentado' && n.socio))) continue;
      const d = Math.hypot(n.x - o.x, n.z - o.z);
      if (d < C.alcance) ps.push({ id: n.id, x: n.x, z: n.z, d });
    }
    const grupos = unoPorGrupo(ps, 4);
    this.asigConv = repartirVoces(grupos.map((g) => ({ id: g.id, d: g.d })), this.asigConv, C.voces, C.alcance);
    const usadas = new Set<number>();
    for (const g of grupos) {
      const idx = this.asigConv.get(g.id);
      if (idx === undefined) continue;
      usadas.add(idx);
      const vz = this.conv[idx];
      vz.id = g.id;
      vz.p.positionX.value = g.x; vz.p.positionY.value = 1.3; vz.p.positionZ.value = g.z;
      vz.g.gain.setTargetAtTime(A.volumen.conversacion, t, 0.3);
    }
    this.conv.forEach((vz, i) => { if (!usadas.has(i)) { vz.id = null; vz.g.gain.setTargetAtTime(0, t, 0.3); } });
  }

  /** Fuentes sonando ahora: loops base, motores y conversaciones asignados y sonidos puntuales vivos. */
  get fuentesActivas(): number {
    if (!this.listo) return 0;
    return (this.hayMurmullo ? 1 : 0) + (this.gRueda.gain.value > 0.01 ? 1 : 0) + this.motores.filter((m) => m.id !== null).length + this.conv.filter((c) => c.id !== null).length + this.transitorias;
  }

  debugText(): string {
    if (!this.pidioIniciar) return 'audio: sin iniciar (haz clic)';
    const propios = this.propios.size ? ` · archivos propios: ${[...this.propios].join(', ')}` : ' · sin archivos en sounds/ (silencio)';
    return `audio: ${this.ctx!.state}${this.silenciado ? ' · SILENCIADO' : ''} · fuentes activas ${this.fuentesActivas} (motores ${this.motores.filter((m) => m.id !== null).length}/${A.motor.voces}, conversaciones ${this.conv.filter((c) => c.id !== null).length}/${A.conversacion.voces})${propios}`;
  }
}
