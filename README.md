# Revisión multipedido — demo de la HH

Demo web de la HandHeld para la ronda multipedido V2, **de la finalización del surtido al cierre de la tarea 35**:

1. **Finalizar el surtido** de la ronda G-500, con sus tres pedidos ya surtidos.
2. **Revisión** (tarea 34): cada pedido de la ronda se revisa uno tras otro, en el orden del surtido (A, B, C), con las
   reglas de hoy. En el detalle de un producto, "Cancelar revisión" pasa a "Corregir", con confirmación.
3. **Facturación y embarque** (tarea 35): cada pedido de cliente se factura y se embarca por separado; la petición de
   traspaso genera su traspaso, sin factura.
4. **Pedido dividido**: los pedidos de una división de factura se revisan juntos y se facturan y embarcan en un solo
   paso.
5. **Paquetería del embarque**: el embarque nuevo ofrece Uber, BlueGo y Paqueterías, según lo que opere la sucursal.
   Como embarque existente solo se ofrecen los de transporte interno (Uber y BlueGo cuentan como transporte interno),
   el de la misma ronda y el de transporte interno al que se le cambió la paquetería en la HH.

El surtido (toma de tarea, escaneo, negar, corregir, imagen y familia) y el simulador del armado de la ronda están en la
[demo de surtido multipedido](https://github.com/isaairojas/HH-Surtido-Multiorden).

> La demo sigue las specs de los cambios de revisión de la ronda, empaque de la ronda, pedido dividido, ajustes de
> impresión y embarque, y paquetería con tres opciones, revisadas y aprobadas por Producto. Los textos que la spec no
> fija son provisionales y se marcan así en el panel de escenarios. Si la demo y la spec no coinciden, manda la spec.

## Abrir la demo

- GitHub Pages: https://isaairojas.github.io/Revisi-n-multipedido/
- En datos móviles: https://raw.githack.com/isaairojas/Revisi-n-multipedido/demo/index.html

Sin escenario en la liga, la demo arranca en el último producto del surtido de la ronda G-500 y sigue sin cortes con la
revisión, la facturación y el embarque. El panel de la derecha tiene todos los escenarios, con sus pasos y el resultado
esperado; el de la izquierda, las lecturas para pegar en el lector.

## Desarrollo

```bash
npm ci
npm run dev          # http://localhost:5182
npm run test:domain  # reglas del dominio, semillas y alineación con las specs
npm run build
```

Cada push a `main` publica la demo en GitHub Pages y en la rama `demo` (para githack).
