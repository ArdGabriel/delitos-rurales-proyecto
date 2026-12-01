import L from 'leaflet';

export interface HeatPoint {
  lat: number;
  lng: number;
  weight?: number;
}

function createGradientPalette(): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.15, '#2563eb'); // Azul
  grad.addColorStop(0.35, '#06b6d4'); // Cian
  grad.addColorStop(0.55, '#22c55e'); // Verde
  grad.addColorStop(0.75, '#facc15'); // Amarillo
  grad.addColorStop(0.9, '#f97316');  // Naranja
  grad.addColorStop(1.0, '#dc2626');  // Rojo crítico
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1, 256);
  return ctx.getImageData(0, 0, 1, 256).data;
}

export class LeafletCanvasHeatmap extends L.Layer {
  private canvas: HTMLCanvasElement | null = null;
  private points: HeatPoint[] = [];
  private palette: Uint8ClampedArray | null = null;
  private radius = 34;

  constructor(points: HeatPoint[] = [], radius = 34) {
    super();
    this.points = points;
    this.radius = radius;
  }

  onAdd(map: L.Map): this {
    this.palette = createGradientPalette();
    const canvas = L.DomUtil.create('canvas', 'leaflet-heatmap-layer') as HTMLCanvasElement;
    canvas.style.position = 'absolute';
    canvas.style.top = '0';
    canvas.style.left = '0';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '350';

    const size = map.getSize();
    canvas.width = size.x;
    canvas.height = size.y;

    this.canvas = canvas;
    map.getPanes().overlayPane.appendChild(canvas);

    map.on('moveend zoomend resize', this.redraw, this);
    this.redraw();
    return this;
  }

  onRemove(map: L.Map): this {
    map.off('moveend zoomend resize', this.redraw, this);
    if (this.canvas && this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
    this.canvas = null;
    return this;
  }

  setPoints(points: HeatPoint[]): void {
    this.points = points;
    this.redraw();
  }

  redraw = (): void => {
    const map = this._map;
    const canvas = this.canvas;
    if (!map || !canvas || !this.palette) return;

    const size = map.getSize();
    if (canvas.width !== size.x || canvas.height !== size.y) {
      canvas.width = size.x;
      canvas.height = size.y;
    }

    const topLeft = map.containerPointToLayerPoint([0, 0]);
    L.DomUtil.setPosition(canvas, topLeft);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (this.points.length === 0) return;

    const zoom = map.getZoom();
    const dynamicRadius = Math.max(22, Math.min(58, this.radius + (zoom - 8) * 5));

    // Dibujar círculos de intensidad en escala de grises/alpha
    for (const pt of this.points) {
      const p = map.latLngToContainerPoint([pt.lat, pt.lng]);
      if (
        p.x < -dynamicRadius ||
        p.y < -dynamicRadius ||
        p.x > canvas.width + dynamicRadius ||
        p.y > canvas.height + dynamicRadius
      ) {
        continue;
      }

      const weight = Math.max(0.35, Math.min(1, pt.weight ?? 0.75));
      const radGrad = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, dynamicRadius);
      radGrad.addColorStop(0, `rgba(0, 0, 0, ${weight})`);
      radGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

      ctx.fillStyle = radGrad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, dynamicRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Colorear según canal alpha
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = img.data;
    const pal = this.palette;

    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3];
      if (alpha > 0) {
        const offset = alpha * 4;
        data[i] = pal[offset];
        data[i + 1] = pal[offset + 1];
        data[i + 2] = pal[offset + 2];
        data[i + 3] = Math.min(205, Math.round(alpha * 0.88));
      }
    }

    ctx.putImageData(img, 0, 0);
  };
}
