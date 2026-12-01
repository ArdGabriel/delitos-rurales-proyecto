import { DatabaseSync } from 'node:sqlite';

export function seedDemoDataIfEmpty(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) AS total FROM procedimientos').get() as { total: number };
  if (row && Number(row.total) > 0) {
    return;
  }

  const getDepId = (likeName: string): number => {
    const dep = db.prepare('SELECT id FROM cat_dependencias WHERE nombre LIKE ? LIMIT 1').get(`%${likeName}%`) as { id: number } | undefined;
    return dep ? Number(dep.id) : 1;
  };

  const getTipId = (likeName: string): number => {
    const tip = db.prepare('SELECT id FROM cat_tipificaciones_mapa WHERE nombre LIKE ? LIMIT 1').get(`%${likeName}%`) as { id: number } | undefined;
    return tip ? Number(tip.id) : 1;
  };

  const getCatId = (rubro: string, subcatLike: string): number => {
    const cat = db
      .prepare('SELECT id FROM cat_categorias_secuestro WHERE rubro = ? AND subcategoria LIKE ? LIMIT 1')
      .get(rubro, `%${subcatLike}%`) as { id: number } | undefined;
    return cat ? Number(cat.id) : 1;
  };

  const insertProc = db.prepare(`
    INSERT INTO procedimientos (
      clase_registro, fecha_hora, nro_expediente_acta, dependencia_id,
      tipo_procedimiento, tipificacion_id, ley_aplicada, es_evasion_tributaria,
      localidad_paraje, latitud, longitud, estado_hecho, observaciones, usuario_carga
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAllanamiento = db.prepare(`
    INSERT INTO allanamientos (procedimiento_id, resultado, domicilio_zona, latitud, longitud, juzgado_interviniente, observaciones)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertPersona = db.prepare(`
    INSERT INTO personas_involucradas (procedimiento_id, situacion, cantidad, apellido_nombre, dni, edad, observaciones)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertVehiculo = db.prepare(`
    INSERT INTO vehiculos_secuestrados (procedimiento_id, tipo_vehiculo, motivo, cantidad, marca_modelo, dominio_patente, observaciones)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAnimal = db.prepare(`
    INSERT INTO animales_involucrados (procedimiento_id, accion, origen, especie, cantidad, detalle_especie)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertSecuestro = db.prepare(`
    INSERT INTO secuestros_elementos (procedimiento_id, categoria_id, origen, cantidad, unidad_codigo, valor_estimado_ars, descripcion_detalle)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN IMMEDIATE;');
  try {
    // 1. Procedimiento Faena Clandestina - Simoca (Nov 2025)
    const p1 = Number(
      insertProc.run(
        'PROCEDIMIENTO',
        '2025-11-18 06:30:00',
        'ACTA-412/25-SIM',
        getDepId('Simoca'),
        'CAUSA',
        getTipId('Faena Clandestina'),
        'Art. 206 C.P. - Policía Sanitaria Animal',
        0,
        'Monteagudo - Camino Vecinal Km 4, Simoca',
        -27.2654,
        -65.3512,
        'ESCLARECIDO',
        'Operativo conjunto con Bromatología Provincial. Se constató faena sin cadena de frío ni sellos sanitarios.',
        'Of. Ppal. Morales R.'
      ).lastInsertRowid
    );
    insertAllanamiento.run(p1, 'POSITIVO', 'Finca El Ceibal S/N - Monteagudo', -27.2661, -65.352, 'Juzgado de Instrucción C.J. Concepción', 'Secuestro de gancheras, balanza y cámara frigorífica clandestina');
    insertPersona.run(p1, 'PROCESAL', 2, 'Gómez Rubén Darío y otro', '28451902', 44, 'A disposición de UFI Delitos Complejos');
    insertVehiculo.run(p1, 'CAMIONETA', 'PROCESAL', 1, 'Ford F-100 Blanca', 'DOM-482', 'Caja térmica sin habilitación SENASA');
    insertSecuestro.run(p1, getCatId('CARNE SECUESTRADA', 'VACUNA'), 'PROCESAL_CAUSA', 485.5, 'KG', 2900000, 'Cortes vacunos varios sin sello sanitario');
    insertSecuestro.run(p1, getCatId('CARNE SECUESTRADA', 'VACUNA'), 'PROCESAL_CAUSA', 4, 'MEDIA_RES', 2400000, 'Medias reses colgadas en galpón');
    insertSecuestro.run(p1, getCatId('ARMAS Y MUNICIONES', 'ARMA BLANCA'), 'PROCESAL_CAUSA', 6, 'UNID', null, 'Cuchillos carniceros y chairas');

    // 2. Procedimiento Abigeato - Burruyacú (Dic 2025)
    const p2 = Number(
      insertProc.run(
        'PROCEDIMIENTO',
        '2025-12-09 22:15:00',
        'SUM-889/25-BUR',
        getDepId('Burruyacú'),
        'CAUSA',
        getTipId('Abigeato'),
        'Art. 167 ter Código Penal (Abigeato agravado)',
        0,
        'Ruta Prov. 304 Km 52 - El Chañar, Burruyacú',
        -26.5128,
        -64.9184,
        'ESCLARECIDO',
        'Intercepción nocturna de arreo y transporte irregular sin guía de tránsito ni marca coincidente.',
        'Subcrio. Herrera L.'
      ).lastInsertRowid
    );
    insertPersona.run(p2, 'PROCESAL', 3, 'Villalba J.C. / Sosa M. / Paz D.', '33910442', 36, 'Aprehendidos en flagrancia');
    insertVehiculo.run(p2, 'CAMION', 'PROCESAL', 1, 'Mercedes-Benz 1114 Jaula', 'RQP-911', 'Jaula ganadera sin precinto');
    insertAnimal.run(p2, 'SECUESTRADO', 'PROCESAL', 'VACUNO', 14, 'Novillos cruza Braford con marca adulterada');
    insertAnimal.run(p2, 'SECUESTRADO', 'PROCESAL', 'EQUINO', 2, 'Caballos zainos utilizados para arreo');
    insertSecuestro.run(p2, getCatId('ARMAS Y MUNICIONES', 'ARMA DE FUEGO'), 'PROCESAL_CAUSA', 1, 'UNID', null, 'Escopeta cal. 16 sin documentación');
    insertSecuestro.run(p2, getCatId('ARMAS Y MUNICIONES', 'CARTUCHOS'), 'PROCESAL_CAUSA', 18, 'UNID', null, 'Cartuchos cal. 16 intactos');
    insertSecuestro.run(p2, getCatId('BIENES Y ELEMENTOS', 'LAZO DE CUERO'), 'NO_APLICA', 4, 'UNID', null, 'Lazos trenzados y monturas');

    // 3. Procedimiento Evasión Tributaria Ley 26735 - Trancas (Ene 2026)
    const p3 = Number(
      insertProc.run(
        'PROCEDIMIENTO',
        '2026-01-21 04:40:00',
        'ACTA-034/26-TRA',
        getDepId('Trancas'),
        'INFRACCION',
        getTipId('Ley 26735'),
        'Ley 26.735 - Régimen Penal Tributario / DGR Tucumán',
        1,
        'RN N° 9 Km 1358 - Puesto Fronterizo Cabo Vallejo, Trancas',
        -26.2195,
        -65.2811,
        'ACTIVO',
        'Control rutero sobre transporte de granos sin Carta de Porte Electrónica activa.',
        'Of. Aux. Décima C.'
      ).lastInsertRowid
    );
    insertVehiculo.run(p3, 'CAMION', 'DEPOSITO', 1, 'Scania R440 con acoplado tolva', 'AF-402-KL', 'Retenido hasta regularización fiscal DGR');
    insertVehiculo.run(p3, 'ACOPLADO', 'DEPOSITO', 1, 'Acoplado Hermann 3 ejes', 'AE-119-ZZ', 'Carga precintada');
    insertSecuestro.run(p3, getCatId('EVASION TRIBUTARIA (LEY 26735)', 'CARGA TRANSPORTADA'), 'NO_APLICA', 32500, 'KG', 11500000, 'Maíz a granel sin carta de porte válida');

    // 4. Procedimiento Pesca Ilegal - El Cadillal (Feb 2026)
    const p4 = Number(
      insertProc.run(
        'PROCEDIMIENTO',
        '2026-02-14 05:20:00',
        'INF-112/26-LAC',
        getDepId('Lacustre'),
        'INFRACCION',
        getTipId('Pesca Ilegal'),
        'Ley Provincial N° 6.292 - Flora, Fauna Silvestre y Pesca',
        0,
        'Dique Celestino Gelsi (El Cadillal) - Sector Río Loro',
        -26.6182,
        -65.1956,
        'ESCLARECIDO',
        'Patrullaje lacustre preventivo en época de veda parcial.',
        'Sarg. 1° Nieva M.'
      ).lastInsertRowid
    );
    insertPersona.run(p4, 'CONTRAVENCIONAL', 2, null, null, null, 'Notificados por infracción Ley 6.292');
    insertSecuestro.run(p4, getCatId('FAUNA Y PESCA', 'PECES'), 'NO_APLICA', 64, 'UNID', null, 'Pejerreyes y sábalos extraídos con red prohibida');
    insertSecuestro.run(p4, getCatId('FAUNA Y PESCA', 'REDES Y TRASMALLOS'), 'NO_APLICA', 5, 'UNID', null, 'Redes tipo trasmallo de 50 metros cada una');

    // 5. Procedimiento Desmonte / Transporte Forestal Ilegal - Graneros (Abr 2026)
    const p5 = Number(
      insertProc.run(
        'PROCEDIMIENTO',
        '2026-04-11 16:10:00',
        'INF-219/26-GRA',
        getDepId('Simoca / Graneros'),
        'INFRACCION',
        getTipId('Forestal'),
        'Ley Provincial N° 8.304 de Ordenamiento Territorial de Bosques Nativos',
        0,
        'RP N° 308 - Paraje Los Sauces, Graneros',
        -27.6488,
        -65.4391,
        'ACTIVO',
        'Transporte de leña de algarrobo y quebracho sin guía forestal de la Dirección de Flora y Fauna.',
        'Of. Subinsp. Juárez V.'
      ).lastInsertRowid
    );
    insertVehiculo.run(p5, 'CAMION', 'INFRACCION', 1, 'Dodge DP-800 Chasis Largo', 'VBN-773', 'Intervención Dirección de Bosques');
    insertSecuestro.run(p5, getCatId('FORESTAL', 'LEÑA MIXTA'), 'NO_APLICA', 18.5, 'M3', 1480000, 'Leña campana de algarrobo y mistol');
    insertSecuestro.run(p5, getCatId('FORESTAL', 'CARBON'), 'NO_APLICA', 1200, 'KG', 720000, 'Carbón vegetal fraccionado');
    insertSecuestro.run(p5, getCatId('BIENES Y ELEMENTOS', 'HERRAMIENTAS'), 'NO_APLICA', 2, 'UNID', 950000, 'Motosierras Stihl MS-382');

    // 6. Procedimiento Caza Furtiva / Rescate de Aves - Leales (Jun 2026)
    const p6 = Number(
      insertProc.run(
        'PROCEDIMIENTO',
        '2026-06-07 09:45:00',
        'INF-305/26-LEA',
        getDepId('Leales'),
        'INFRACCION',
        getTipId('Caza Furtiva'),
        'Ley Nacional 22.421 y Ley Prov. 6.292 (Fauna Silvestre)',
        0,
        'Santa Rosa de Leales - Camino a Los Gómez',
        -27.1476,
        -65.2435,
        'ESCLARECIDO',
        'Control vehicular rural; rescate de aves canoras autóctonas en cautiverio.',
        'Crio. Rodríguez A.'
      ).lastInsertRowid
    );
    insertPersona.run(p6, 'DEMORADO', 2, 'Luna Roberto / Díaz Walter', '35120987', 31, 'Verificación de antecedentes');
    insertVehiculo.run(p6, 'MOTO', 'INFRACCION', 1, 'Honda XR 150cc', 'A104KLP', 'Retención preventiva');
    insertAnimal.run(p6, 'RESCATADO', 'INFRACCION', 'AVE', 19, 'Reinas moras, jilgueros dorados y cardenales copete rojo');
    insertSecuestro.run(p6, getCatId('FAUNA Y PESCA', 'AVES'), 'INFRACCION', 19, 'UNID', null, 'Aves entregadas a Reserva Experimental Horco Molle');
    insertSecuestro.run(p6, getCatId('FAUNA Y PESCA', 'JAULAS Y TRAMPERAS'), 'INFRACCION', 14, 'UNID', null, 'Jaulas tramperas de alambre y madera');
    insertSecuestro.run(p6, getCatId('ARMAS Y MUNICIONES', 'RIFLE AIRE COMPRIMIDO'), 'INFRACCION', 1, 'UNID', null, 'Rifle aire comprimido modificado a cal. 22');

    // 7. Procedimiento Extracción Ilegal de Áridos - Lules / Río Lules (Ago 2026)
    const p7 = Number(
      insertProc.run(
        'PROCEDIMIENTO',
        '2026-08-19 11:00:00',
        'ACTA-418/26-LUL',
        getDepId('Lules'),
        'INFRACCION',
        getTipId('Áridos'),
        'Código de Minería / Dirección Provincial de Agua y Minería',
        0,
        'Ribera Río Lules - Sector puente RP 301, San Isidro de Lules',
        -26.9267,
        -65.3342,
        'ACTIVO',
        'Extracción mecanizada en cauce sin permiso vigente de Minería.',
        'Of. Ppal. Carrizo P.'
      ).lastInsertRowid
    );
    insertVehiculo.run(p7, 'CAMION', 'INFRACCION', 2, 'Camiones volcadores Ford Cargo 1722', 'KLM-210', 'Secuestrados en cantera clandestina');
    insertSecuestro.run(p7, getCatId('MINERIA', 'ARIDOS'), 'NO_APLICA', 28, 'M3', null, 'Ripio y arena gruesa lavada');
    insertSecuestro.run(p7, getCatId('BIENES Y ELEMENTOS', 'MAQUINARIAS'), 'NO_APLICA', 1, 'UNID', 45000000, 'Pala cargadora frontal Michigan');

    // 8. Procedimiento Robo de Cítricos y Vehículo Art. 289 - Famaillá / Monteros (Sep 2026)
    const p8 = Number(
      insertProc.run(
        'PROCEDIMIENTO',
        '2026-09-25 19:30:00',
        'SUM-512/26-MON',
        getDepId('Lules / Monteros'),
        'CAUSA',
        getTipId('Art. 289'),
        'Art. 167 C.P. (Hurto campestre) y Art. 289 inc. 3 C.P.',
        0,
        'Finca Citromax - Camino a Padilla, Famaillá',
        -27.0581,
        -65.4088,
        'ESCLARECIDO',
        'Sustracción de fruta cítrica en bolsones y detección de numeración de motor suprimida.',
        'Subcrio. Medina F.'
      ).lastInsertRowid
    );
    insertPersona.run(p8, 'PROCESAL', 2, 'Acosta M. / Pereyra E.', '39881220', 27, 'Aprehendidos');
    insertPersona.run(p8, 'CAPTURA', 1, 'Pereyra Emanuel', '37001928', 29, 'Registraba pedido de captura vigente');
    insertVehiculo.run(p8, 'CAMIONETA', 'PEDIDO_SECUESTRO_ART_289', 1, 'Chevrolet S10 Gris', 'JHT-551', 'Motor rebajado - Pericia revenido químico');
    insertSecuestro.run(p8, getCatId('CITRICOS / FRUTAS / VERDURAS', 'CITRICOS'), 'PROCESAL_CAUSA', 1450, 'KG', 580000, 'Limón de exportación a granel');
    insertSecuestro.run(p8, getCatId('CITRICOS / FRUTAS / VERDURAS', 'CITRICOS'), 'PROCESAL_CAUSA', 22, 'BOLSA', 310000, 'Bolsas arpilleras cargadas con limones');
    insertSecuestro.run(p8, getCatId('BIENES Y ELEMENTOS', 'CELULARES'), 'NO_APLICA', 2, 'UNID', null, 'Teléfonos secuestrados para pericia UFI');

    // 9. Procedimiento Hoja de Coca / Estupefacientes - Tapia / Ruta 9 (Oct 2026)
    const p9 = Number(
      insertProc.run(
        'PROCEDIMIENTO',
        '2026-10-14 03:15:00',
        'ACTA-609/26-TAP',
        getDepId('Tapia'),
        'CAUSA',
        getTipId('Estupefacientes'),
        'Ley 23.737 y Ley 22.415 Código Aduanero',
        0,
        'RN N° 9 Km 1322 - Cruce Tapia, Trancas',
        -26.5912,
        -65.2839,
        'ESCLARECIDO',
        'Control conjunto con Justicia Federal; doble fondo en utilitario.',
        'Crio. Insp. Albornoz G.'
      ).lastInsertRowid
    );
    insertPersona.run(p9, 'PROCESAL', 1, 'Mamani Carlos A.', '31445009', 41, 'Incomunicado Juzgado Federal N° 1 Tucumán');
    insertVehiculo.run(p9, 'AUTO', 'PROCESAL', 1, 'Renault Kangoo Furgón', 'AD-899-OP', 'Secuestrado a disposición Juzgado Federal');
    insertSecuestro.run(p9, getCatId('HOJA DE COCA', 'HOJA DE COCA'), 'NO_APLICA', 85.5, 'KG', 5100000, 'Paquetes prensados de hoja de coca en estado natural');
    insertSecuestro.run(p9, getCatId('ESTUPEFACIENTES', 'SUSTANCIA NARCOTICO'), 'NO_APLICA', 12, 'PAQUETE', null, 'Envoltorios compactos sometidos a prueba de campo');

    // 10. Procedimiento reciente Ciclo actual (Nov 2026): Robo Agroquímicos + Carne - Burruyacú
    const p10 = Number(
      insertProc.run(
        'PROCEDIMIENTO',
        '2026-11-19 07:50:00',
        'SUM-714/26-BUR',
        getDepId('Burruyacú'),
        'CAUSA',
        getTipId('Agroquímicos'),
        'Art. 164 C.P. - Robo en despoblado y en banda',
        0,
        'Paraje Siete de Abril - Ruta Prov. 34, Burruyacú',
        -26.2889,
        -64.4981,
        'ESCLARECIDO',
        'Allanamiento positivo tras denuncia de productor sojero; recupero de bidones de fitosanitarios y carne de faena.',
        'Subcrio. Herrera L.'
      ).lastInsertRowid
    );
    insertAllanamiento.run(p10, 'POSITIVO', 'Galpón Rural Km 14 - Siete de Abril', -26.2905, -64.5012, 'Colegio de Jueces Centro Judicial Capital', 'Recupero de agroquímicos loteados');
    insertAllanamiento.run(p10, 'NEGATIVO', 'Domicilio alternativo B° Estación', -26.285, -64.494, 'Colegio de Jueces Centro Judicial Capital', 'Sin novedades de interés');
    insertPersona.run(p10, 'PROCESAL', 2, 'Coronel H. / Mansilla R.', '34778123', 35, 'Detenidos preventivamente');
    insertVehiculo.run(p10, 'CAMIONETA', 'PROCESAL', 1, 'Toyota Hilux SRV Blanca', 'AE-774-MN', 'Utilizada para traslado de bidones');
    insertVehiculo.run(p10, 'TRAILER', 'PROCESAL', 1, 'Tráiler doble eje artesanal', 'S/D', 'Sin luces ni chapa');
    insertSecuestro.run(p10, getCatId('AGROQUIMICOS', 'LIQUIDO'), 'NO_APLICA', 420, 'LT', 6800000, '21 bidones de 20L de herbicida selectivo');
    insertSecuestro.run(p10, getCatId('AGROQUIMICOS', 'GRANO / SOLIDO'), 'NO_APLICA', 150, 'KG', 2100000, 'Bolsas de inoculante y fertilizante granulado');
    insertSecuestro.run(p10, getCatId('CARNE SECUESTRADA', 'PORCINA'), 'PROCESAL_CAUSA', 95, 'KG', 570000, 'Carne porcina faenada sin control');

    // 11. Procedimiento reciente Dic 2026 (Hoy): Control Ley 26735 + Carne Pollo - Leales
    const p11 = Number(
      insertProc.run(
        'PROCEDIMIENTO',
        '2026-12-01 06:15:00',
        'ACTA-780/26-LEA',
        getDepId('Leales'),
        'INFRACCION',
        getTipId('Faena Clandestina'),
        'Ley 26.735 y Código Alimentario Argentino',
        1,
        'RN N° 157 Km 1198 - Río Colorado, Leales',
        -27.1492,
        -65.3498,
        'ACTIVO',
        'Control operativo matutino sobre camión térmico con mercadería sin cadena de frío ni remito fiscal.',
        'Crio. Rodríguez A.'
      ).lastInsertRowid
    );
    insertVehiculo.run(p11, 'CAMION', 'DEPOSITO', 1, 'Iveco Daily Térmico', 'AB-552-TR', 'Intervención Bromatología y DGR');
    insertSecuestro.run(p11, getCatId('CARNE SECUESTRADA', 'POLLO / OTRAS'), 'INFRACCION', 38, 'CAJA', 1900000, 'Cajones de pollo eviscerado con pérdida de frío');
    insertSecuestro.run(p11, getCatId('CARNE SECUESTRADA', 'ACHURAS'), 'INFRACCION', 110, 'KG', 440000, 'Menudencias y achuras vacunas');
    insertSecuestro.run(p11, getCatId('EVASION TRIBUTARIA (LEY 26735)', 'CARGA TRANSPORTADA'), 'NO_APLICA', 950, 'KG', 2340000, 'Mercadería cárnica sin respaldo documental');

    // --- HECHOS DENUNCIADOS EN MAPA (No suman en la matriz estadística de PROCEDIMIENTOS) ---
    insertProc.run(
      'HECHO_DENUNCIADO',
      '2026-11-24 08:20:00',
      'DEN-1902/26-BUR',
      getDepId('Burruyacú'),
      'CAUSA',
      getTipId('Abigeato'),
      'Art. 167 ter C.P.',
      0,
      'Estancia Las Lajitas - Villa Benjamín Aráoz, Burruyacú',
      -26.5641,
      -64.7915,
      'EN_INVESTIGACION',
      'Productor denuncia corte de alambrado perimetral y faltante de 6 vaquillonas Aberdeen Angus.',
      'Of. Guardia Díaz'
    );

    insertProc.run(
      'HECHO_DENUNCIADO',
      '2026-11-27 18:40:00',
      'DEN-1945/26-TRA',
      getDepId('Trancas'),
      'CAUSA',
      getTipId('Agroquímicos'),
      'Art. 167 C.P. - Robo rural',
      0,
      'Finca El Tala - Choromoro, Trancas',
      -26.4018,
      -65.3194,
      'ACTIVO',
      'Denuncia sustracción de grupo electrógeno, monturas y herramientas de galpón rural.',
      'Sgto. Ayte. Rojas'
    );

    insertProc.run(
      'HECHO_DENUNCIADO',
      '2026-11-29 15:10:00',
      'DEN-1988/26-SIM',
      getDepId('Simoca / Graneros'),
      'INFRACCION',
      getTipId('Forestal'),
      'Ley 8.304 Bosques Nativos',
      0,
      'Zona Monte Redondo - Atahona, Simoca',
      -27.4115,
      -65.2912,
      'ACTIVO',
      'Alerta vecinal por ingreso nocturno de camiones leñeros y tala selectiva de quebracho blanco.',
      'Cabo 1° Paz'
    );

    insertProc.run(
      'HECHO_DENUNCIADO',
      '2026-11-30 21:05:00',
      'DEN-2004/26-LEA',
      getDepId('Leales'),
      'CAUSA',
      getTipId('Abigeato'),
      'Art. 167 ter C.P.',
      0,
      'Paraje Los Puestos - Ruta Nac. 9 Km 1248, Leales',
      -27.2584,
      -64.9912,
      'EN_INVESTIGACION',
      'Hallazgo de restos de cuero y vísceras de 2 animales vacunos a la vera de camino rural.',
      'Of. Aux. Silva'
    );

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
