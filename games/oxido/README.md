# Óxido

Juego móvil 2.5D: compra una cochera cerrada, restaura el auto que aparezca y manéjalo.
Es independiente de la app: abre `index.html` desde cualquier servidor estático, por ejemplo
`npx serve games/oxido`.

- `gl.js`: render, postproceso, reflejo del piso, partículas, cielo y texturas procedurales.
- `car.js`: autos, llantas y motores procedurales; shader de carrocería (óxido, espuma, pintura).
- `scenes.js`: taller, subasta y las tres rutas.
- `game.js`: reglas, interfaz, entrada táctil, sonido, física y calidad adaptable.
- `three.min.js`: Three.js r160 (licencia MIT).

El avance se guarda en `localStorage` con la clave `oxido-v1`.
