export type Cor = readonly [number, number, number]
/** Cor chapada ou degradê (cores igualmente espaçadas) ao longo da largura ou da altura da forma. */
export type Tinta = Cor | { eixo: 'x' | 'y'; cores: Cor[] }
type Ponto = readonly [number, number]

export const hex = (h: string): Cor => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as unknown as Cor
export const mistura = (a: Cor, b: Cor, f: number): Cor => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * f) as unknown as Cor
const PRETO: Cor = [0, 0, 0]
const BRANCO: Cor = [255, 255, 255]
export const escuro = (c: Cor, f = 0.25) => mistura(c, PRETO, f)
export const claro = (c: Cor, f = 0.25) => mistura(c, BRANCO, f)
/** Volume de objeto cilíndrico, com a luz vindo da esquerda. */
export const rolico = (c: Cor): Tinta => ({ eixo: 'x', cores: [escuro(c, 0.08), claro(c, 0.24), c, escuro(c, 0.16), escuro(c, 0.34)] })

const SUB = 4

export class Tela {
  largura: number
  altura: number
  px: Uint8ClampedArray
  constructor(largura: number, altura: number) {
    this.largura = largura
    this.altura = altura
    this.px = new Uint8ClampedArray(largura * altura * 3).fill(255)
  }
  /** Preenche o polígono com borda suave: cobertura exata na horizontal e 4 amostras na vertical. */
  poligono(pts: Ponto[], tinta: Tinta, alfa = 1) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    const cobre = new Float32Array(this.largura + 1)
    const xi = Math.max(0, Math.floor(x0)), xf = Math.min(this.largura - 1, Math.ceil(x1))
    const yi = Math.max(0, Math.floor(y0)), yf = Math.min(this.altura - 1, Math.ceil(y1))
    // A cor de cada coluna (ou linha) sai pronta: calcular por pixel dominava o tempo da semente.
    const rampa = !('eixo' in tinta) ? null
      : tinta.eixo === 'x' ? Array.from({ length: Math.max(0, xf - xi + 1) }, (_, i) => naRampa(tinta.cores, (xi + i - x0) / (x1 - x0)))
      : Array.from({ length: Math.max(0, yf - yi + 1) }, (_, i) => naRampa(tinta.cores, (yi + i - y0) / (y1 - y0)))
    const porColuna = 'eixo' in tinta && tinta.eixo === 'x'
    for (let y = yi; y <= yf; y++) {
      cobre.fill(0, xi, xf + 1)
      for (let s = 0; s < SUB; s++) {
        const yy = y + (s + 0.5) / SUB
        const cruza: [number, number][] = []
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i]!, q = pts[i + 1 === pts.length ? 0 : i + 1]!
          const ax = p[0], ay = p[1], bx = q[0], by = q[1]
          if (ay <= yy !== by <= yy) cruza.push([ax + ((yy - ay) / (by - ay)) * (bx - ax), ay < by ? 1 : -1])
        }
        cruza.sort((a, b) => a[0] - b[0])
        let volta = 0
        for (let i = 0; i + 1 < cruza.length; i++) {
          volta += cruza[i]![1]
          if (volta) this.trecho(cobre, cruza[i]![0], cruza[i + 1]![0])
        }
      }
      const daLinha = porColuna ? null : rampa ? rampa[y - yi]! : (tinta as Cor)
      for (let x = xi; x <= xf; x++) {
        const a = Math.min(1, cobre[x]!) * alfa
        if (a > 0) this.pinta(x, y, daLinha ?? rampa![x - xi]!, a)
      }
    }
  }
  private trecho(cobre: Float32Array, a: number, b: number) {
    a = Math.max(0, a)
    b = Math.min(this.largura, b)
    if (b <= a) return
    const i = Math.floor(a), j = Math.floor(b)
    if (i === j) { cobre[i]! += (b - a) / SUB; return }
    cobre[i]! += (i + 1 - a) / SUB
    for (let x = i + 1; x < j; x++) cobre[x]! += 1 / SUB
    cobre[j]! += (b - j) / SUB
  }
  /** Mancha elíptica que some para a borda: sombra e desfoque. */
  mancha(cx: number, cy: number, rx: number, ry: number, cor: Cor, alfa: number) {
    for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(this.altura, cy + ry); y++) {
      for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(this.largura, cx + rx); x++) {
        const d = 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2
        if (d > 0) this.pinta(x, y, cor, alfa * d * d)
      }
    }
  }
  private pinta(x: number, y: number, c: Cor, a: number) {
    const i = (y * this.largura + x) * 3
    const px = this.px, b = 1 - a
    px[i] = px[i]! * b + c[0] * a
    px[i + 1] = px[i + 1]! * b + c[1] * a
    px[i + 2] = px[i + 2]! * b + c[2] * a
  }
}

function naRampa(cores: Cor[], f: number): Cor {
  const p = Math.max(0, Math.min(1, f)) * (cores.length - 1)
  const i = Math.min(cores.length - 2, Math.floor(p))
  return mistura(cores[i]!, cores[i + 1]!, p - i)
}

/** Desenha em unidades próprias: o objeto cabe em -1..1 e quem chama escolhe centro, escala e espelho. */
export class Lapis {
  tela: Tela
  cx: number
  cy: number
  s: number
  vira: number
  constructor(tela: Tela, cx: number, cy: number, s: number, vira = 1) {
    this.tela = tela
    this.cx = cx
    this.cy = cy
    this.s = s
    this.vira = vira
  }
  em(x: number, y: number, s: number, vira = 1) {
    return new Lapis(this.tela, this.cx + x * this.s * this.vira, this.cy + y * this.s, this.s * s, this.vira * vira)
  }
  poli(pts: Ponto[], tinta: Tinta, alfa = 1) {
    this.tela.poligono(pts.map(([x, y]) => [this.cx + x * this.s * this.vira, this.cy + y * this.s]), tinta, alfa)
  }
  elipse(x: number, y: number, rx: number, ry: number, tinta: Tinta, alfa = 1) {
    this.poli(arco(x, y, rx, ry, 0, Math.PI * 2, 40), tinta, alfa)
  }
  ret(x: number, y: number, w: number, h: number, r: number, tinta: Tinta, alfa = 1) {
    const q = Math.PI / 2
    this.poli([
      ...arco(x + r, y + r, r, r, 2 * q, 3 * q, 6), ...arco(x + w - r, y + r, r, r, 3 * q, 4 * q, 6),
      ...arco(x + w - r, y + h - r, r, r, 0, q, 6), ...arco(x + r, y + h - r, r, r, q, 2 * q, 6),
    ], tinta, alfa)
  }
  /** Linha grossa de pontas redondas. */
  traco(pts: Ponto[], largura: number, tinta: Tinta, alfa = 1) {
    const r = largura / 2
    const ida: Ponto[] = [], volta: Ponto[] = []
    pts.forEach(([x, y], i) => {
      const [ax, ay] = pts[Math.max(0, i - 1)]!, [bx, by] = pts[Math.min(pts.length - 1, i + 1)]!
      const n = Math.hypot(bx - ax, by - ay) || 1
      const nx = (-(by - ay) / n) * r, ny = ((bx - ax) / n) * r
      ida.push([x + nx, y + ny])
      volta.unshift([x - nx, y - ny])
    })
    const ponta = ([x, y]: Ponto, [dx, dy]: Ponto): Ponto[] => { const a = Math.atan2(dy, dx); return arco(x, y, r, r, a, a - Math.PI, 8) }
    const a = pts[0]!, z = pts.at(-1)!
    this.poli([...ida, ...ponta(z, [ida.at(-1)![0] - z[0], ida.at(-1)![1] - z[1]]), ...volta, ...ponta(a, [volta.at(-1)![0] - a[0], volta.at(-1)![1] - a[1]])], tinta, alfa)
  }
  /** Folha da base (x, y) na direção do ângulo (0 é para cima, em radianos). */
  folha(x: number, y: number, ang: number, comp: number, larg: number, cor: Cor, nervura = true) {
    const gira = (u: number, v: number): Ponto => [x + u * Math.cos(ang) + v * Math.sin(ang), y + u * Math.sin(ang) - v * Math.cos(ang)]
    const lado = (sinal: number, passos: number[]) => passos.map((t) => gira(sinal * larg * 0.5 * Math.sin(Math.PI * t ** 0.8), t * comp))
    const t = Array.from({ length: 13 }, (_, i) => i / 12)
    this.poli([...lado(-1, t), ...lado(1, t.toReversed())], cor)
    this.poli([...lado(1, t), gira(0, comp), gira(0, 0)], escuro(cor, 0.14))
    if (nervura) this.traco([gira(0, 0), gira(0, comp * 0.86)], larg * 0.045, claro(cor, 0.35), 0.8)
  }
  sombra(x: number, y: number, rx: number, ry: number, alfa = 0.35) {
    this.tela.mancha(this.cx + x * this.s * this.vira, this.cy + y * this.s, rx * this.s, ry * this.s, [30, 26, 22], alfa)
  }
}

export function arco(cx: number, cy: number, rx: number, ry: number, de: number, ate: number, n: number): Ponto[] {
  return Array.from({ length: n + 1 }, (_, i) => { const a = de + ((ate - de) * i) / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] })
}
