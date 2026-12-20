// Genera los íconos PNG de la app (tinta verde con el dial de latón de una caja fuerte)
// sin programas externos. Se corre con: npm run iconos

import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const carpeta = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
mkdirSync(carpeta, { recursive: true });

const arriba = [36, 64, 46]; // #24402e
const abajo = [21, 41, 29]; // #15291d
const laton = [214, 176, 92];

// Qué tan "latón" es el punto (0 a 1): anillo, perilla y la marquita de arriba.
function cobertura(px, py, lado) {
  const dx = px - 0.5;
  const dy = py - 0.5;
  const r = Math.hypot(dx, dy);
  const suave = (d) => Math.max(0, Math.min(1, d * lado + 0.5));
  const anillo = suave(0.035 - Math.abs(r - 0.29));
  const perilla = suave(0.12 - r) * (r < 0.085 ? 0.55 : 1);
  const marca = Math.abs(dx) < 0.018 && dy < -0.12 && dy > -0.2 ? 1 : 0;
  return Math.max(anillo, perilla, marca);
}

function crearPng(lado) {
  const filas = Buffer.alloc((lado * 4 + 1) * lado);
  for (let y = 0; y < lado; y++) {
    const inicio = y * (lado * 4 + 1);
    filas[inicio] = 0;
    const v = y / (lado - 1);
    for (let x = 0; x < lado; x++) {
      const a = cobertura((x + 0.5) / lado, (y + 0.5) / lado, lado);
      const i = inicio + 1 + x * 4;
      for (let c = 0; c < 3; c++) {
        const fondo = arriba[c] + (abajo[c] - arriba[c]) * v;
        filas[i + c] = Math.round(fondo + (laton[c] - fondo) * a);
      }
      filas[i + 3] = 255;
    }
  }

  const bloque = (tipo, datos) => {
    const largo = Buffer.alloc(4);
    largo.writeUInt32BE(datos.length);
    const tipoYDatos = Buffer.concat([Buffer.from(tipo, 'ascii'), datos]);
    const control = Buffer.alloc(4);
    control.writeUInt32BE(crc32(tipoYDatos));
    return Buffer.concat([largo, tipoYDatos, control]);
  };

  const cabecera = Buffer.alloc(13);
  cabecera.writeUInt32BE(lado, 0);
  cabecera.writeUInt32BE(lado, 4);
  cabecera.set([8, 6, 0, 0, 0], 8);

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloque('IHDR', cabecera),
    bloque('IDAT', deflateSync(filas)),
    bloque('IEND', Buffer.alloc(0)),
  ]);
}

for (const [nombre, lado] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
  writeFileSync(path.join(carpeta, nombre), crearPng(lado));
  console.log(`  Creado public/icons/${nombre} (${lado}×${lado})`);
}
