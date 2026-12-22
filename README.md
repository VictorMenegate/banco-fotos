# Banco de Fotos

Biblioteca de fotos de produto: mostra o que falta fotografar, o que espera aprovação e o que está repetido, e entrega tudo com nome padronizado.

![Mesa de luz: fotos em molduras sobre um painel aceso, com marcas de aprovada e reprovada, e a foto escolhida ao lado](docs/inicio.png)

A loja, os produtos e as pessoas são fictícios. As fotos de exemplo são desenhadas por código, e não há integração com serviço nenhum.

## O que faz

- **Mesa de luz**: todas as fotos numa grade, com lupa. Setas andam, `A` aprova e `R` reprova com motivo.
- **Envio** por arrastar e soltar em qualquer tela. O SKU e o tipo no nome do arquivo já preenchem o destino, e a foto fora da regra ou parecida com outra é avisada antes de enviar.
- **Pendências**: produto por tipo exigido (capa, detalhe, medidas, ambiente), com o que falta, o que refazer e o que saiu da regra. Um tipo pode ser dispensado num produto.
- **Versões**: a versão aprovada continua valendo enquanto a nova não passa. Dá para voltar a uma antiga.
- **Ordem da galeria** por arraste ou botões, sempre com uma capa na frente.
- **Duplicadas**: agrupa fotos quase iguais, compara com uma cortina e arquiva as que sobram. A tolerância é ajustável.
- **Regras** por tipo (quantidade, tamanho, quadrada, fundo branco) e padrão de nome na exportação em ZIP.

![Produto: a galeria como tira de filme e as vagas de cada tipo](docs/produto.png)

![Duplicadas: pares de fotos parecidas lado a lado](docs/duplicadas.png)

## Como rodar

Precisa de Node 22.18 ou mais novo e pnpm.

```sh
pnpm install
pnpm build
pnpm start      # http://localhost:3000
```

Para desenvolver, `pnpm dev` abre a interface em http://localhost:5173 com a API na porta 3000. O banco é um arquivo SQLite (`app.db`), criado com dados de exemplo na primeira vez; desenhar as fotos leva alguns segundos.

### Demo no navegador

`pnpm build:demo` gera `dist-demo/`, uma página estática em que a mesma API roda dentro do navegador, sobre SQLite em WebAssembly. Recarregar a página volta aos dados de exemplo.

## Decisões técnicas

**O formato é decidido pelos bytes.** `src/core/imagem.ts` percorre os blocos do PNG e os segmentos do JPEG para achar as dimensões e recusar arquivo cortado, sem decodificar a imagem. No JPEG ele também lê a orientação do EXIF: câmera em pé grava a foto deitada, e sem isso largura e altura sairiam trocadas. Os pixels em si não são conferidos, então um arquivo com cabeçalho certo e miolo estragado só é barrado pelo navegador que envia.

**Parecida é uma distância, não uma igualdade.** Cada foto vira 128 bits (dHash): 64 comparações de brilho com o vizinho da direita e 64 com o de baixo. Duas fotos são parecidas se diferem em poucos bits, mesmo com outra resolução ou outro brilho. Diferenças mínimas de brilho não contam, senão o ruído de um fundo liso viraria bits aleatórios. O hash ignora cor: dois vasos de mesmo formato e cores diferentes aparecem como par, e por isso existe “Manter todas”. Recorte forte, espelhamento e rotação escapam.

**Um grupo só cresce se todos os pares cabem na tolerância.** Ligar em corrente (A parece B, B parece C) juntaria fotos que não se parecem. O custo é comparar todas com todas a cada consulta: serve para um acervo pequeno, e um grande pediria um índice e resultado guardado.

**A decisão vale para a versão que estava na tela.** Aprovar e reprovar levam o id da versão. Se alguém enviou outra nesse meio tempo, a API responde com conflito em vez de aprovar uma imagem que ninguém viu.

**PNG e ZIP escritos à mão.** A exportação só armazena, porque PNG e JPEG já vêm comprimidos. As fotos de exemplo saem de um pequeno desenhador de polígonos e de um codificador PNG próprio, o que evita guardar imagens no repositório e faz a demo nascer igual no Node e no navegador.

O que ele não resolve:

- O hash e o percentual de fundo branco são calculados no navegador de quem envia, e o servidor só confere o formato. Um cliente mal-intencionado pode mentir.
- As imagens ficam em base64 no SQLite, com limite de 5 MB por arquivo, e o ZIP é montado em memória. Para um acervo grande, o lugar delas é um armazenamento de objetos.
- Não há login: quem envia ou revisa é escolhido numa lista.
- O leitor de JPEG foi testado com arquivos sintéticos e com um gerado pelo navegador, não com um acervo de câmeras.

## Estrutura

```
src/core/      regras puras: leitura de imagem, semelhança, vagas, nomes e ZIP
src/semente/   desenho das fotos de exemplo e codificador PNG
src/server/    esquema, consultas, validação e rotas (Hono + SQLite)
src/web/       telas em React; o envio usa o mesmo core da API
src/demo/      adaptador de banco para o navegador
tests/         regras e API
```

## Testes

`pnpm check` roda tipos, testes e build. `CHROMIUM=/caminho/do/chromium pnpm captura` refaz as imagens de `docs/` e falha se houver erro no console ou rolagem lateral.

## Licença

MIT
