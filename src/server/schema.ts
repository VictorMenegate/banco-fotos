import type { Db } from './db.ts'
import { PADRAO } from '../core/nomes.ts'

export { semear } from '../semente/semear.ts'

export function criarTabelas(db: Db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS produto (
  id INTEGER PRIMARY KEY, sku TEXT NOT NULL COLLATE NOCASE UNIQUE, nome TEXT NOT NULL, criado_em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tipo (
  id INTEGER PRIMARY KEY, nome TEXT NOT NULL COLLATE NOCASE UNIQUE,
  minimo INTEGER NOT NULL CHECK (minimo BETWEEN 0 AND 20),
  lado_min INTEGER NOT NULL CHECK (lado_min BETWEEN 16 AND 12000),
  quadrada INTEGER NOT NULL CHECK (quadrada IN (0, 1)),
  fundo_branco INTEGER NOT NULL CHECK (fundo_branco IN (0, 1)),
  capa INTEGER NOT NULL DEFAULT 0 CHECK (capa IN (0, 1))
);
CREATE UNIQUE INDEX IF NOT EXISTS uma_capa ON tipo (capa) WHERE capa = 1;
CREATE TABLE IF NOT EXISTS dispensa (
  produto_id INTEGER NOT NULL REFERENCES produto (id) ON DELETE CASCADE,
  tipo_id INTEGER NOT NULL REFERENCES tipo (id) ON DELETE CASCADE,
  PRIMARY KEY (produto_id, tipo_id)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS arquivo (
  id INTEGER PRIMARY KEY, sha256 TEXT NOT NULL UNIQUE, mime TEXT NOT NULL CHECK (mime IN ('image/png', 'image/jpeg')),
  largura INTEGER NOT NULL, altura INTEGER NOT NULL, bytes INTEGER NOT NULL,
  dhash TEXT NOT NULL CHECK (length(dhash) = 32), borda INTEGER NOT NULL CHECK (borda BETWEEN 0 AND 100),
  dados TEXT NOT NULL, mini TEXT
);
CREATE TABLE IF NOT EXISTS foto (
  id INTEGER PRIMARY KEY, produto_id INTEGER NOT NULL REFERENCES produto (id), tipo_id INTEGER NOT NULL REFERENCES tipo (id),
  posicao INTEGER NOT NULL, arquivada_em TEXT
);
CREATE INDEX IF NOT EXISTS foto_produto ON foto (produto_id, posicao);
CREATE INDEX IF NOT EXISTS foto_tipo ON foto (tipo_id);
CREATE TABLE IF NOT EXISTS versao (
  id INTEGER PRIMARY KEY, foto_id INTEGER NOT NULL REFERENCES foto (id) ON DELETE CASCADE, numero INTEGER NOT NULL,
  arquivo_id INTEGER NOT NULL REFERENCES arquivo (id), nome_original TEXT NOT NULL,
  situacao TEXT NOT NULL DEFAULT 'pendente' CHECK (situacao IN ('pendente', 'aprovada', 'reprovada')), motivo TEXT,
  enviada_por TEXT NOT NULL, enviada_em TEXT NOT NULL, revisada_por TEXT, revisada_em TEXT,
  UNIQUE (foto_id, numero), CHECK ((situacao = 'reprovada') = (motivo IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS versao_arquivo ON versao (arquivo_id);
CREATE TABLE IF NOT EXISTS par_dispensado (
  a INTEGER NOT NULL REFERENCES versao (id) ON DELETE CASCADE, b INTEGER NOT NULL REFERENCES versao (id) ON DELETE CASCADE,
  PRIMARY KEY (a, b), CHECK (a < b)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS config (
  id INTEGER PRIMARY KEY CHECK (id = 1), padrao_nome TEXT NOT NULL, tolerancia INTEGER NOT NULL CHECK (tolerancia BETWEEN 0 AND 30)
);`)
  db.run('INSERT OR IGNORE INTO config (id, padrao_nome, tolerancia) VALUES (1, ?, 6)', PADRAO)
}
