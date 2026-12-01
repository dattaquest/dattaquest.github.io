'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {parse}=require('../otros-servicios/informacion-patentes/js/importar.js');
const fixtures=[
  [
    "Detalles del Vehículo\nMarca\tRENAULT\nModelo\tMEGANE 1.6\nAño\t2020\nRegistro\tREGISTRO EJEMPLO",
    "AB 123 CD",
    [
      "RENAULT",
      "MEGANE 1.6",
      "No informado",
      "2020"
    ]
  ],
  [
    "Patente: ABC123\nMarca: RENAULT\nModelo: MEGANE\nVersión: 1.6 BASE\nAño modelo: 1999",
    "abc123",
    [
      "RENAULT",
      "MEGANE",
      "1.6 BASE",
      "1999"
    ]
  ],
  [
    "Marca\nRENAULT\nModelo\nMEGANE",
    "A123BCD",
    [
      "RENAULT",
      "MEGANE",
      "No informado",
      "No informado"
    ]
  ],
  [
    "Marca\tMARCA EJEMPLO\nModelo\tMODELO 1.6\nAño\t2020",
    "ABC123",
    [
      "MARCA EJEMPLO",
      "MODELO 1.6",
      "No informado",
      "2020"
    ]
  ]
];
const errors=[
  [
    "Marca X\nModelo Y\nCUIL: 12345678",
    "ABC123",
    "datos_personales"
  ],
  [
    "Dominio: ZZ999ZZ\nMarca X\nModelo Y",
    "ABC123",
    "patente_distinta"
  ],
  [
    "Marca X\nMarca Z\nModelo Y",
    "ABC123",
    "datos_ambiguos"
  ],
  [
    "Marca X\nModelo Y\nAño 1234",
    "ABC123",
    "anio_invalido"
  ],
  [
    "Marca X",
    "ABC123",
    "datos_incompletos"
  ],
  [
    "Marca X\nModelo <script>alert(1)</script>",
    "ABC123",
    "datos_incompletos"
  ],
  [
    "Marca X\nModelo Y",
    "123",
    "patente_invalida"
  ]
];
for(const [i,[text,p,expected]] of fixtures.entries())test('Importación local de vehículo '+(i+1),()=>{const r=parse(text,p);assert.deepEqual([r.marca,r.modelo,r.version,r.anio],expected)});
for(const [text,p,code] of errors)test('Rechaza '+code,()=>assert.throws(()=>parse(text,p),{code}));
