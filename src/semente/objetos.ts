import { arco, claro, escuro, hex, mistura, rolico, type Cor, type Lapis } from './lapis.ts'

const TERRA = hex('4a3528')
const FOLHA = hex('3f8f5a')
const ACO = hex('aab3b8')
const MADEIRA = hex('b9824f')

function vaso(l: Lapis, cor: Cor, esmalte = false) {
  l.poli([[-0.62, -0.36], [0.62, -0.36], [0.46, 0.94], [0.4, 1], [-0.4, 1], [-0.46, 0.94]], rolico(cor))
  l.poli([[-0.62, -0.36], [0.62, -0.36], [0.606, -0.24], [-0.606, -0.24]], [0, 0, 0], 0.2)
  if (esmalte) {
    l.poli([[-0.565, 0.1], [0.565, 0.1], [0.535, 0.34], [-0.535, 0.34]], rolico(hex('f3efe4')))
    l.poli([[-0.525, 0.42], [0.525, 0.42], [0.515, 0.5], [-0.515, 0.5]], rolico(hex('f3efe4')))
  }
  l.ret(-0.74, -0.7, 1.48, 0.36, 0.05, rolico(cor))
  l.elipse(0, -0.68, 0.72, 0.11, escuro(cor, 0.12))
  l.elipse(0, -0.67, 0.64, 0.085, escuro(cor, 0.55))
  l.poli([[-0.42, -0.2], [-0.34, -0.2], [-0.3, 0.8], [-0.36, 0.8]], [255, 255, 255], esmalte ? 0.4 : 0.14)
}
const comTerra = (l: Lapis, cor: Cor) => { vaso(l, cor); l.elipse(0, -0.67, 0.62, 0.08, TERRA) }

function regador(l: Lapis, cor: Cor) {
  l.traco(arco(0.02, -0.12, 0.44, 0.62, Math.PI, Math.PI * 2, 24), 0.09, escuro(cor, 0.22))
  l.traco([[-0.46, 0.05], [-0.78, 0.02], [-0.95, 0.2], [-0.93, 0.5], [-0.76, 0.72], [-0.46, 0.78]], 0.1, escuro(cor, 0.15))
  l.poli([[0.4, 0.42], [0.92, -0.5], [1.02, -0.44], [0.62, 0.74], [0.4, 0.86]], { eixo: 'x', cores: [cor, claro(cor, 0.12), escuro(cor, 0.12)] })
  l.poli([[0.8, -0.56], [0.92, -0.72], [1.2, -0.46], [1.08, -0.34]], rolico(hex('d9b25c')))
  l.poli([[-0.5, -0.1], [0.5, -0.1], [0.56, 0.94], [0.5, 1], [-0.5, 1], [-0.56, 0.94]], rolico(cor))
  l.elipse(0, -0.1, 0.5, 0.09, escuro(cor, 0.45))
  l.poli([[0, -0.19], [0.5, -0.1], [0, -0.04]], claro(cor, 0.1), 0.5)
  for (const y of [0.12, 0.8]) l.ret(-0.545, y, 1.09, 0.05, 0.02, rolico(claro(cor, 0.2)))
}

function suculenta(l: Lapis, cor: Cor) {
  comTerra(l.em(0, 0.35, 0.65), hex('e7ded0'))
  const verde = hex('6fae94')
  for (const [n, comp, larg, f, desloca] of [[11, 0.72, 0.34, 0.24, 0], [9, 0.56, 0.32, 0.08, 0.3], [7, 0.38, 0.26, 0, 0.1], [5, 0.22, 0.18, 0, 0.5]] as const) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + desloca
      l.folha(0, -0.34, a, comp * (0.86 + 0.14 * Math.abs(Math.sin(a))), larg, mistura(escuro(verde, f), cor, 0.75 - comp * 0.85), false)
    }
  }
}

function cacto(l: Lapis, cor: Cor) {
  comTerra(l.em(0, 0.52, 0.48), hex('c96f4a'))
  const braco = (pts: [number, number][], w: number) => {
    l.traco(pts, w, rolico(cor))
    for (const d of [-0.25, 0.05, 0.3]) l.traco(pts.map(([x, y]) => [x + d * w, y] as const), 0.012, escuro(cor, 0.35), 0.55)
  }
  braco([[-0.14, 0.02], [-0.42, 0], [-0.5, -0.12], [-0.5, -0.36]], 0.2)
  braco([[0.14, -0.18], [0.4, -0.2], [0.48, -0.32], [0.48, -0.56]], 0.19)
  braco([[0, 0.24], [0, -0.66]], 0.44)
  for (let i = 0; i < 24; i++) {
    const x = [-0.15, 0.02, 0.17][i % 3]!, y = -0.62 + i * 0.034
    l.traco([[x - 0.022, y - 0.02], [x + 0.022, y + 0.02]], 0.01, hex('f5f0d8'))
    l.traco([[x + 0.022, y - 0.02], [x - 0.022, y + 0.02]], 0.01, hex('f5f0d8'))
  }
  for (const a of [-1.1, -0.55, 0, 0.55, 1.1]) l.folha(0, -0.84, a, 0.22, 0.14, hex('e8628a'), false)
  l.elipse(0, -0.86, 0.05, 0.04, hex('f6c64f'))
}

function pa(l: Lapis, cor: Cor) {
  l.traco([[0, -0.4], [0, 0.18]], 0.085, rolico(ACO))
  l.poli([[-0.3, 0.12], [-0.1, 0.06], [0.1, 0.06], [0.3, 0.12], [0.3, 0.55], [0.2, 0.82], [0, 1], [-0.2, 0.82], [-0.3, 0.55]], { eixo: 'x', cores: [escuro(ACO, 0.18), claro(ACO, 0.5), ACO, escuro(ACO, 0.3)] })
  l.poli([[-0.05, 0.14], [0.05, 0.14], [0.02, 0.86], [-0.02, 0.86]], escuro(ACO, 0.35), 0.5)
  l.ret(-0.13, -0.98, 0.26, 0.62, 0.11, rolico(cor))
  l.ret(-0.115, -0.46, 0.23, 0.12, 0.03, rolico(hex('d9b25c')))
  l.elipse(0, -0.87, 0.04, 0.04, escuro(cor, 0.6))
}

function borrifador(l: Lapis, cor: Cor) {
  l.poli([[-0.46, 0], [-0.42, -0.14], [-0.18, -0.3], [0.18, -0.3], [0.42, -0.14], [0.46, 0], [0.46, 0.92], [0.38, 1], [-0.38, 1], [-0.46, 0.92]], rolico(cor))
  l.poli([[-0.43, 0.28], [0.43, 0.28], [0.43, 0.9], [0.36, 0.97], [-0.36, 0.97], [-0.43, 0.9]], escuro(cor, 0.4), 0.3)
  l.ret(-0.3, 0.2, 0.6, 0.5, 0.03, hex('f6f1e6'))
  l.folha(0, 0.6, 0, 0.32, 0.2, FOLHA)
  l.ret(-0.2, -0.46, 0.4, 0.18, 0.03, rolico(hex('2d3133')))
  l.traco([[0.2, -0.56], [0.36, -0.5], [0.4, -0.3], [0.36, -0.16]], 0.07, hex('2d3133'))
  l.poli([[-0.5, -0.84], [0.22, -0.84], [0.34, -0.7], [0.3, -0.5], [-0.12, -0.46], [-0.2, -0.62], [-0.5, -0.66]], { eixo: 'y', cores: [hex('565c5f'), hex('2d3133')] })
  l.ret(-0.6, -0.82, 0.12, 0.14, 0.02, hex('d9b25c'))
}

function substrato(l: Lapis, cor: Cor) {
  l.poli([[-0.6, -0.92], [0.6, -0.92], [0.64, -0.6], [0.7, 0], [0.68, 0.7], [0.62, 1], [-0.62, 1], [-0.68, 0.7], [-0.7, 0], [-0.64, -0.6]], rolico(cor))
  l.ret(-0.61, -1, 1.22, 0.14, 0.02, rolico(escuro(cor, 0.25)))
  for (let x = -0.56; x < 0.58; x += 0.09) l.traco([[x, -0.93], [x + 0.045, -0.93]], 0.014, hex('f3e9d2'))
  l.ret(-0.44, -0.56, 0.88, 1.08, 0.05, hex('f5efdf'))
  l.elipse(0, -0.12, 0.32, 0.32, hex('dbe7cf'))
  l.traco([[0, 0.14], [0, -0.2]], 0.03, escuro(FOLHA, 0.2))
  l.folha(0, 0, -0.85, 0.3, 0.17, FOLHA)
  l.folha(0, -0.06, 0.85, 0.3, 0.17, claro(FOLHA, 0.12))
  l.folha(0, -0.16, 0, 0.24, 0.14, FOLHA)
  l.ret(-0.28, 0.28, 0.56, 0.06, 0.02, TERRA)
  l.ret(-0.18, 0.39, 0.36, 0.035, 0.015, TERRA, 0.5)
  for (const [x, y] of [[-0.45, 0.7], [-0.1, 0.78], [0.3, 0.68], [0.48, 0.84], [-0.3, 0.88]] as const) l.elipse(x, y, 0.05, 0.03, escuro(cor, 0.35))
}

function recortada(l: Lapis, x: number, y: number, ang: number, r: number, cor: Cor) {
  const pts: [number, number][] = []
  for (let i = 0; i <= 120; i++) {
    const t = (i / 120) * 2 - 1 // -1 e 1 na base, 0 na ponta
    const a = t * Math.PI
    const fenda = Math.abs(t) > 0.12 && Math.abs(t) < 0.8 && Math.abs(t * 7) % 1 < 0.3 ? 0.5 : 1
    const raio = r * (0.72 + 0.28 * Math.cos(a)) * (1 + 0.35 * Math.abs(Math.sin(a))) * fenda
    const u = Math.sin(a) * raio, v = Math.cos(a) * raio
    pts.push([x + u * Math.cos(ang) + v * Math.sin(ang), y + u * Math.sin(ang) - v * Math.cos(ang)])
  }
  l.poli(pts, { eixo: 'y', cores: [claro(cor, 0.16), escuro(cor, 0.16)] })
  const ponta = (f: number): [number, number] => [x + Math.sin(ang) * r * f, y - Math.cos(ang) * r * f]
  l.traco([ponta(-0.3), ponta(0.85)], 0.016, claro(cor, 0.45))
}
function costela(l: Lapis, cor: Cor) {
  const folhas: [number, number, number, number][] = [[-0.62, -0.1, -1, 0.34], [0.64, -0.16, 0.95, 0.36], [-0.36, -0.56, -0.45, 0.38], [0.4, -0.62, 0.4, 0.36], [0.02, -0.42, 0.05, 0.42]]
  for (const [x, y] of folhas) l.traco([[0, 0.4], [x * 0.45, y * 0.2 + 0.16], [x, y]], 0.032, escuro(cor, 0.2))
  folhas.forEach(([x, y, a, r], i) => recortada(l, x, y, a, r, i % 2 ? cor : escuro(cor, 0.14)))
  comTerra(l.em(0, 0.6, 0.4), hex('3d4448'))
}

function trio(l: Lapis, cor: Cor) {
  vaso(l.em(-0.42, 0.22, 0.78), cor)
  vaso(l.em(0.5, 0.42, 0.58), hex('d9a441'))
  vaso(l.em(0.1, 0.63, 0.37), hex('7f9c86'))
}

function sementes(l: Lapis, cor: Cor) {
  l.ret(-0.62, -0.96, 1.24, 1.96, 0.03, { eixo: 'x', cores: [claro(cor, 0.1), cor, escuro(cor, 0.1)] })
  l.poli([[-0.62, -0.94], [0.62, -0.94], [0.62, -0.72], [-0.62, -0.72]], escuro(cor, 0.2))
  l.traco([[-0.58, -0.7], [0.58, -0.7]], 0.01, claro(cor, 0.5))
  l.ret(-0.5, -0.58, 1, 1.06, 0.5, hex('fbf5e6'))
  l.traco([[0, 0.36], [0, -0.3]], 0.034, escuro(FOLHA, 0.2))
  for (const [y, c] of [[0.16, 0.38], [-0.04, 0.34], [-0.22, 0.24]] as const) { l.folha(0, y, -1.05, c, c * 0.62, FOLHA); l.folha(0, y, 1.05, c, c * 0.62, claro(FOLHA, 0.12)) }
  l.folha(0, -0.26, 0, 0.24, 0.16, claro(FOLHA, 0.2))
  l.ret(-0.38, 0.6, 0.76, 0.1, 0.03, hex('fbf5e6'))
  l.ret(-0.24, 0.77, 0.48, 0.045, 0.02, hex('fbf5e6'), 0.7)
}

function cesto(l: Lapis, cor: Cor) {
  for (const x of [-0.8, 0.8]) l.traco(arco(x, -0.42, 0.14, 0.2, 0, Math.PI * 2, 20), 0.06, escuro(cor, 0.2))
  const meia = (y: number) => 0.6 + 0.24 * Math.sin(((y + 0.6) / 1.6) * Math.PI * 0.85)
  const lado = Array.from({ length: 17 }, (_, i) => -0.6 + i * 0.1)
  l.poli([...lado.map((y) => [-meia(y), y] as const), ...lado.toReversed().map((y) => [meia(y), y] as const)], rolico(escuro(cor, 0.18)))
  for (let j = 0; j < 15; j++) {
    const y = -0.5 + j * 0.1, w = meia(y)
    for (let i = 0; i < 12; i++) if ((i + j) % 2) {
      const a = Math.sin(((i / 12) * 2 - 1) * (Math.PI / 2)) * w, b = Math.sin((((i + 1) / 12) * 2 - 1) * (Math.PI / 2)) * w
      l.traco([[a + 0.02, y], [b - 0.02, y]], 0.075, mistura(claro(cor, 0.2), escuro(cor, 0.22), i / 11))
    }
  }
  l.ret(-0.68, -0.7, 1.36, 0.15, 0.07, rolico(cor))
  l.elipse(0, -0.68, 0.62, 0.075, escuro(cor, 0.6))
}

function mangueira(l: Lapis, cor: Cor) {
  l.traco([[0.62, 0.62], [0.86, 0.76], [1, 0.6], [0.96, 0.2]], 0.09, escuro(cor, 0.1))
  l.poli([[0.9, 0.22], [1.03, 0.22], [1.01, -0.2], [0.91, -0.2]], rolico(hex('d9b25c')))
  for (let i = 0; i < 5; i++) {
    const r = 0.88 - i * 0.12
    l.traco(arco(0, 0.12, r, r, 0, Math.PI * 2, 60), 0.112, i % 2 ? cor : escuro(cor, 0.12))
    l.traco(arco(-0.012, 0.105, r, r, Math.PI * 0.95, Math.PI * 1.75, 30), 0.024, claro(cor, 0.5), 0.8)
  }
  for (const a of [-0.5, 2.64]) l.traco([[Math.cos(a) * 0.32, 0.12 + Math.sin(a) * 0.32], [Math.cos(a) * 0.96, 0.12 + Math.sin(a) * 0.96]], 0.06, hex('2d3133'))
}

export interface Objeto { desenhar: (l: Lapis) => void; fundo: Cor; altura: number; largura: number }
export const OBJETOS = {
  barro: { desenhar: (l) => vaso(l, hex('c4693f')), fundo: hex('dfe5d8'), altura: 18, largura: 16 },
  azul: { desenhar: (l) => vaso(l, hex('2f5f9e'), true), fundo: hex('f1dfc6'), altura: 18, largura: 16 },
  regador: { desenhar: (l) => regador(l, hex('3b7f74')), fundo: hex('f3d9cb'), altura: 32, largura: 41 },
  suculenta: { desenhar: (l) => suculenta(l, hex('d98ca0')), fundo: hex('e4dcec'), altura: 14, largura: 12 },
  cacto: { desenhar: (l) => cacto(l, hex('4d9360')), fundo: hex('f6e0b5'), altura: 27, largura: 15 },
  pa: { desenhar: (l) => pa(l, MADEIRA), fundo: hex('cfdcd9'), altura: 31, largura: 8 },
  borrifador: { desenhar: (l) => borrifador(l, hex('b46a2a')), fundo: hex('dce6ee'), altura: 21, largura: 10 },
  substrato: { desenhar: (l) => substrato(l, hex('6a8f4e')), fundo: hex('eadfce'), altura: 46, largura: 32 },
  costela: { desenhar: (l) => costela(l, hex('2f7d54')), fundo: hex('f4dcd6'), altura: 64, largura: 58 },
  trio: { desenhar: (l) => trio(l, hex('b9573b')), fundo: hex('dbe4e6'), altura: 24, largura: 37 },
  sementes: { desenhar: (l) => sementes(l, hex('d8703c')), fundo: hex('d6e4d0'), altura: 15, largura: 9 },
  cesto: { desenhar: (l) => cesto(l, hex('d0a060')), fundo: hex('d5dfe8'), altura: 28, largura: 30 },
  mangueira: { desenhar: (l) => mangueira(l, hex('4a9c4e')), fundo: hex('f4e3c0'), altura: 34, largura: 38 },
} satisfies Record<string, Objeto>
export type NomeObjeto = keyof typeof OBJETOS
