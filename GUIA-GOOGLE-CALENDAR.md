# Guia: ligar o FlowCRM ao Google Calendar

Com isto, cada pessoa da equipa pode ligar a sua conta Google em **A minha conta › Perfil**. As reuniões dos seus leads (marcadas online ou na ficha do lead) passam a aparecer sozinhas no Google Calendar dela, com o link para a ficha e o e-mail do cliente. O cliente **não** é convidado e a Google não lhe envia e-mails.

Enquanto as duas variáveis (`GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`) não existirem, o cartão não aparece e nada corre. Há uma terceira, `GOOGLE_REDIRECT_URI`, opcional (vê o passo 5).

Demora uns 15 minutos. Só precisas de uma conta Google.

---

## 1. Criar o projeto no Google Cloud

1. Abre <https://console.cloud.google.com/> e entra com a tua conta Google.
2. No topo, carrega no seletor de projetos › **Novo projeto**.
3. Nome: `FlowCRM` (ou outro). Carrega em **Criar** e espera uns segundos.
4. Confirma que o projeto novo está escolhido no topo.

## 2. Ativar a Google Calendar API

1. Menu › **APIs e serviços › Biblioteca**.
2. Procura **Google Calendar API** e abre-a.
3. Carrega em **Ativar**.

## 3. Ecrã de consentimento (o que as pessoas veem ao ligar)

1. Menu › **APIs e serviços › Ecrã de consentimento OAuth** (em algumas contas chama-se **Google Auth Platform › Branding**).
2. Tipo de utilizador: **Externo** (ou **Interno**, se a equipa toda usar o mesmo Google Workspace da empresa: assim não precisas de verificação nem de utilizadores de teste).
3. Preenche:
   - Nome da app: `FlowCRM`
   - E-mail de apoio: o teu
   - Domínio autorizado: `flow-crm-blush-psi.vercel.app` (ou o teu domínio, se tiveres um). Não ponhas só `vercel.app`: esse domínio é da Vercel, não é teu.
   - Link da política de privacidade: `https://flow-crm-blush-psi.vercel.app/privacidade`
   - E-mail de contacto do programador: o teu
4. **Acesso a dados / Scopes** › **Adicionar ou remover scopes** e escolhe só estes:
   - `openid`
   - `.../auth/userinfo.email` (aparece como `email`)
   - `https://www.googleapis.com/auth/calendar.events.owned` — criar, mudar e apagar eventos nos calendários da própria pessoa
   - `https://www.googleapis.com/auth/calendar.freebusy` — ver só as horas ocupadas (sem títulos nem detalhes)

   Se algum não aparecer na lista, cola o endereço na caixa **Adicionar scopes manualmente**.
5. **Público / Utilizadores de teste**: enquanto a app estiver **Em teste**, só entram as contas que puseres aqui (até 100). Adiciona o e-mail Google de cada pessoa da equipa que vai ligar o calendário.

### Modo de teste e verificação da Google

- **Em teste** funciona logo, mas só para os utilizadores de teste, e a Google mostra um aviso "A Google não verificou esta app" (carrega em **Continuar**).
- Em modo de teste, a autorização **caduca ao fim de 7 dias**: a pessoa vê no cartão "A Google deixou de aceitar a ligação" e tem de carregar em **Ligar outra vez**. Para uso a sério, publica a app.
- Para abrir a **todos** (Publicar app › **Em produção**), os scopes do calendário são "sensíveis" e a Google pede a **verificação**:
  - página inicial pública da app e política de privacidade no mesmo domínio (de preferência um domínio teu, verificado no Google Search Console; o `vercel.app` pode não chegar);
  - explicar para que serve cada scope (podes usar as frases do passo 4);
  - um vídeo curto (YouTube, pode ser não listado) a mostrar o ecrã de consentimento e onde os dados aparecem no FlowCRM;
  - a análise demora normalmente de alguns dias a algumas semanas.
- Se usarem todos o mesmo Google Workspace, escolher **Interno** evita tudo isto.

## 4. Criar o OAuth Client ID (Web)

1. Menu › **APIs e serviços › Credenciais** (ou **Google Auth Platform › Clientes**).
2. **Criar credenciais › ID do cliente OAuth**.
3. Tipo de aplicação: **Aplicação Web**. Nome: `FlowCRM`.
4. **Origens JavaScript autorizadas**: não é preciso nenhuma (o fluxo corre no servidor).
5. **URIs de redirecionamento autorizados** — adiciona exatamente estes (sem barra no fim):
   - `https://flow-crm-blush-psi.vercel.app/api/google/callback` (o site publicado)
   - `http://localhost:3001/api/google/callback` (para testar no teu computador; troca `3001` pela porta onde corres o `npm run dev`)
   - se tiveres um domínio teu: `https://o-teu-dominio.pt/api/google/callback`

   O endereço de retorno é **fixo** (nunca vem do endereço aberto no browser): é o valor de `GOOGLE_REDIRECT_URI` ou, se não existir, o domínio de produção do projeto na Vercel + `/api/google/callback` (hoje `https://flow-crm-blush-psi.vercel.app/api/google/callback`; se um dia ligares um domínio teu na Vercel, passa a ser esse). Tem de estar nesta lista, escrito igual.
6. Carrega em **Criar**. Copia o **ID do cliente** e o **Segredo do cliente**. O segredo não se mostra a ninguém nem se põe no código.

## 5. Pôr as variáveis

### No teu computador (`.env.local`, na raiz do projeto)

```
GOOGLE_CLIENT_ID=o-id-do-cliente.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=o-segredo-do-cliente
GOOGLE_REDIRECT_URI=http://localhost:3001/api/google/callback
```

No computador a `GOOGLE_REDIRECT_URI` é **obrigatória** (com a tua porta): sem ela, a Google devolvia-te ao site publicado e a ligação falhava ("A ligação expirou ou não veio deste browser"). Depois para e volta a arrancar o `npm run dev`.

### Na Vercel

1. <https://vercel.com> › projeto **flow-crm** › **Settings › Environment Variables**.
2. Adiciona `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` só em **Production**. A `GOOGLE_REDIRECT_URI` não é precisa em Production (o padrão já é `https://flow-crm-blush-psi.vercel.app/api/google/callback`); se usares um domínio teu, põe `GOOGLE_REDIRECT_URI=https://o-teu-dominio.pt/api/google/callback`.

   **Preview** (os links de pré-visualização da Vercel): não ponhas lá as variáveis. Cada pré-visualização tem um endereço diferente, que não está registado na Google, e o cookie de segurança da ligação fica nesse endereço: ligar a conta não funcionaria lá. Testa no teu computador ou no site publicado.
3. **Deployments** › último deploy › **⋯ › Redeploy** (as variáveis só entram num deploy novo).

As variáveis que já existem (`EMAIL_CHAVE` e `EMAIL_CRON_SEGREDO`) também são usadas: a `EMAIL_CHAVE` cifra o token da Google na base de dados, e o `EMAIL_CRON_SEGREDO` protege o cron de hora a hora que volta a tentar o que falhou.

---

## Como funciona (resumo)

- **Ligar**: A minha conta › Perfil › **Ligar a minha conta Google**. A Google pede autorização e volta ao FlowCRM. A ligação guarda só o e-mail da conta e um token **cifrado** (AES-256-GCM); o browser nunca o vê.
- **De quem é o calendário**: o evento vai para o calendário principal do **responsável do lead**. Leads sem responsável (na Entrada) não têm evento até alguém os aceitar; se o lead mudar de responsável, o evento passa para o calendário da pessoa nova.
- **Mudanças**: se a reunião for cancelada, o evento é apagado; se o lead for apagado, também. Num só sentido: mexer no evento dentro do Google Calendar não muda nada no CRM.
- **Falhas**: se a Google falhar, a marcação fica feita na mesma. O FlowCRM volta a tentar no cron de hora a hora.
- **Horas ocupadas**: se o **dono da empresa** tiver o Google ligado, a página pública de marcações esconde as horas em que ele está ocupado no Google Calendar. Se a Google não responder, as horas aparecem como sempre.
- **Desligar**: tira do calendário as reuniões futuras que o CRM lá pôs, revoga o acesso na Google e apaga o token.

## Testar quando tiveres as chaves

1. Põe as três variáveis no `.env.local` (com a `GOOGLE_REDIRECT_URI` de localhost e a tua porta) e arranca o `npm run dev`.
2. Entra no FlowCRM e abre **A minha conta**: no separador **Perfil** aparece o cartão **Google Calendar**.
3. Carrega em **Ligar a minha conta Google**, escolhe a conta (tem de estar nos utilizadores de teste) e aceita. Voltas ao FlowCRM com "Conta Google ligada" e o teu e-mail no cartão.
4. Abre um lead **teu** (és o responsável) › **Marcar reunião** e marca para amanhã. Em segundos aparece no teu Google Calendar "Reunião: nome do lead", à hora certa, com o link para a ficha e o e-mail do cliente na descrição, e sem convidados.
5. Cancela essa reunião na ficha: o evento desaparece do Google Calendar.
6. Marca outra e passa o lead a outra pessoa da equipa (sem Google ligado): o evento sai do teu calendário (logo na volta seguinte do cron, até 1 hora).
7. Se fores o dono: cria no Google Calendar um evento "Ocupado" amanhã às 10:00 e abre a tua página pública de marcações (`/m/<o-teu-slug>`): as horas das 10:00 já não aparecem.
8. Em **A minha conta**, carrega em **Desligar** › **Sim, desligar**: o cartão volta a mostrar "Ligar a minha conta Google", e em <https://myaccount.google.com/permissions> o FlowCRM já não aparece.
9. Na Vercel, repete os passos 2 a 8 no site publicado.
