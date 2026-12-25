/**
 * Lo que dice la gente (texto con modismos cambas). Editá libremente: cada lista es un conjunto de frases al azar.
 * Si cambiás una frase, que siga siendo corta (cabe en un globo de 2–3 renglones).
 */
export const DIALOGOS = {
  /** Cuánto dura el globo (s), a qué distancia (m) se puede hablar y espera mínima entre frases (s). */
  duracion: 4.5,
  alcance: 2.2,
  /** Alcance cuando hay un banco libre a mano (así E sigue sentando salvo que la persona esté pegada). */
  alcanceCerca: 1.2,
  espera: 0.7,
  /** Con menos energía que esto, la gente comenta que estás cansado. */
  energiaBaja: 25,
  /** Saludos según la hora: mañana 5–12, tarde 12–19, noche el resto. */
  saludo: {
    mañana: ['¡Buen día, pues!', '¡Qué hacés, hermano! Temprano andás.', 'Buenos días, mi vida.', 'Ya está calentando el sol, ¿no?'],
    tarde: ['Buenas tardes, pues.', '¡Qué calor, hermano! Está que raja el sol.', '¿Qué hacés, chango? ¿Todo bien?', 'Con este solazo, ni ganas dan.'],
    noche: ['Buenas noches, pues.', 'Ya está fresquito, ¿no? Ahora sí se anda bien.', '¿Qué hacés a esta hora, hermano?', 'Linda la plaza de noche, ¿no?'],
  },
  /** Cuando andás con poca energía. */
  cansado: ['Estás pálido, hermano. Comé algo, pues.', 'Parecés recién levantado. Tomate un jugo, nomás.', 'No corrás tanto, pues. Despacito se llega.', 'Una salteñita te hace falta, chango.'],
  /** Por tipo de persona. */
  paseante: [
    'Aquí se está bien tranquilo, pues.',
    'Esta plaza es la más linda de todas, ¿no ve?',
    'Siempre vengo a dar mi vueltita.',
    'La Catedral ya la vi mil veces y nunca me canso.',
    'Ya pues, a disfrutar el día nomás.',
    'Mi mamá siempre dice: la plaza es de todos.',
    'Aguántate un ratito y escuchá las campanas.',
    '¡Ya está pues! Vamos viendo.',
    'Esta ciudad es otra cosa, hermano.',
    'Dicen que el surazo viene fuerte esta semana.',
  ],
  vendedor: [
    '¡Cafecito calentito! Bs 2 nomás, pues.',
    'Llevá, llevá, que está recién hecho.',
    'Un cafecito te despierta, hermano.',
    'Para el frío, para el calor… ¡para todo!',
    'Aquí te atiendo rapidito, mi vida.',
  ],
  vendedorSomo: [
    '¡Somó fresquito, mi vida! Bs 3 nomás.',
    'Llevá tu somó bien heladito, pues.',
    'Con este calor, un somó es la gloria, hermano.',
    '¡Somó, somó! Dulce y refrescante.',
  ],
  vendedorRaspadillo: [
    '¡Raspadillo, raspadillo! De frutilla, limón y tamarindo.',
    'Un raspadillo para el calor, ¿qué dice?',
    'Con jarabe de colores, bien helado, Bs 3 nomás.',
    'Hielo recién raspado, mi vida.',
  ],
  /** Lo que dice el vendedor cuando le comprás. */
  venta: ['¡Ya mismito te sirvo!', 'Aquí tenés, pues. Con cuidado, que quema.', '¡Gracias, mi vida! Volvé cuando quieras.', 'Para vos, calentito, nomás.'],
  /** El conductor al que le piden el vehículo: primero se sorprende y luego lo deja ir de buena manera. */
  conductorSorpresa: ['¡Epa, epa! ¿Qué pasa?', '¡Ey! ¿Qué hacés, pues?', '¡Hermano, un momento!'],
  conductorSeVa: ['Bueno, bueno… llevátelo nomás.', 'Ya pues, ahí está. Con cuidado.', 'Qué cosas, pues… ya me bajo.'],
  /** Venta de somó o raspadillo (bebida fría). */
  ventaFria: ['¡Ya mismito te sirvo!', 'Aquí tenés, pues. Bien heladito.', '¡Gracias, mi vida! Volvé cuando quieras.', 'Para vos, fresquito, nomás.'],
  lustrabotas: [
    'Un brillito a esos zapatos, ¿qué dice?',
    'Con esta lustrada vas a salir de gala, hermano.',
    'Aquí se lustra rápido y bien, pues.',
    'La plaza se ve distinta con los zapatos limpios.',
  ],
  gendarme: [
    'Circulando, pues. Todo tranquilo por acá.',
    'Cualquier cosa, me avisás, hermano.',
    'Cuidado al cruzar, que los autos no perdonan.',
    'Ordenadito nomás, y no hay problema.',
  ],
} as const;
