# NutriControl

Aplicativo para registrar o suplemento fornecido a lotes de gado e calcular o consumo estimado. Funciona no celular e sem internet.

Os dados ficam **somente no aparelho**. Não há servidor nem login. Por isso, **faça backup**.

## Colocar no ar (uma vez só)

1. No GitHub, abra o repositório e entre em **Settings** e depois em **Pages**.
2. Em **Source**, escolha **Deploy from a branch**.
3. Escolha a branch `main` e a pasta `/ (root)`. Toque em **Save**.
4. Espere alguns minutos. O endereço será `https://SEU-USUARIO.github.io/nutricontrol/`.

## Instalar no iPhone

Precisa do iOS 15.4 ou mais novo.

1. Com internet, abra o endereço no **Safari**.
2. Toque no botão **Compartilhar** (quadrado com seta para cima).
3. Toque em **Adicionar à Tela de Início** e em **Adicionar**.
4. Feche o Safari e abra o NutriControl **pelo ícone**, ainda com internet.
5. Espere a mensagem "Pronto para usar sem internet".

**Instale antes de cadastrar.** No iPhone, o que é gravado no Safari não aparece no aplicativo da Tela de Início. Use sempre o ícone.

## Instalar no Android

1. Com internet, abra o endereço no **Chrome**.
2. Toque nos **três pontos** no canto de cima.
3. Toque em **Instalar aplicativo** ou **Adicionar à tela inicial** e confirme.
4. Abra pelo ícone e espere a mensagem "Pronto para usar sem internet".

## Primeiros passos

1. Escreva seu nome e o nome da fazenda.
2. Cadastre o **produto**: peso do saco, mínimo, meta e máximo do rótulo ou do responsável técnico. O aplicativo não sugere números.
3. Cadastre o **lote**: categoria, quantidade de animais e peso médio.
4. Toque em **Novo lançamento** cada vez que abastecer ou olhar o cocho.

Para só conhecer, use **Ver com dados de demonstração**. Tudo aparece marcado "EXEMPLO - NÃO USAR" e pode ser apagado em **Mais**.

## Como lançar

- **Sobra no cocho**: anote o que ainda estava lá **antes** de abastecer. Se não olhou, escolha "Não verificada". Não chute zero.
- **Perdas**: produto molhado, derramado ou jogado fora. Não conte esse peso na sobra.
- **Esqueceu de lançar?** Em "Data e hora", toque em **Mudar** e coloque o momento certo. As contas são refeitas.
- **Errou?** No painel do lote, toque no lançamento e corrija. O valor antigo fica guardado no histórico.
- **Entrou ou saiu animal, ou pesou de novo?** Use **Movimentar animais**, no painel do lote.

## O que aparece no painel

| Texto | Significado |
|---|---|
| Consumo estimado | Havia leitura de sobra no começo e no fim do período |
| Consumo aparente (estimativa) | Faltou uma leitura. A conta supõe que o cocho estava vazio nesse momento |
| Dados incompletos | Falta informação. Nada foi calculado, e isso não quer dizer consumo zero |
| Dados inconsistentes | Os números não batem, como sobra maior do que havia no cocho |
| Dentro ou fora da faixa | Comparação com o mínimo e o máximo que você cadastrou, e nada além disso |

O cálculo é uma média do lote, pelo que sumiu do cocho. Toque em **Ver a conta** para conferir cada parcela.

## Backup

- Em **Mais**, toque em **Fazer ou restaurar backup** e depois em **Fazer backup agora**.
- No iPhone, escolha **Salvar em Arquivos** ou envie para você mesmo. No Android, o arquivo vai para Downloads.
- Guarde uma cópia **fora do celular**. O aplicativo lembra depois de 7 dias sem backup.
- Para trocar de celular, instale no novo, toque em **Já tenho um backup** e escolha o arquivo.
- Restaurar **substitui** tudo o que está no aparelho. O arquivo é conferido antes e o aplicativo pede confirmação.
- Apagar o aplicativo ou limpar os dados do navegador apaga os registros.
- O arquivo tem os dados da fazenda. **Não coloque neste repositório**, que é público.

## Versão nova

Com internet, o aplicativo mostra "Há uma versão nova". Toque em **Atualizar agora**. Os registros continuam no aparelho.

## Para quem mexe no código

Não há nada para instalar nem compilar. As regras do projeto estão em [CLAUDE.md](CLAUDE.md).

```sh
node --test                    # testes (Node 22 ou mais novo)
python3 -m http.server 8000    # abrir em http://localhost:8000/
```
