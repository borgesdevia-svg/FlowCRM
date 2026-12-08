# Guia: leads dos anúncios do Facebook e do Instagram (Meta Lead Ads)

Quando alguém preenche o formulário de um anúncio teu no Facebook ou no Instagram, o lead entra sozinho
na **Entrada** do FlowCRM, com o nome, o e-mail, o telefone e as outras respostas. Na lista aparece com a
origem **Anúncio** e o canal **Facebook** ou **Instagram**.

Enquanto as três variáveis (`META_APP_ID`, `META_APP_SECRET` e `META_VERIFY_TOKEN`) não existirem, esta
ligação fica escondida: o cartão não aparece em Configurações e o endereço do webhook responde 404.

Precisas de uma conta do Facebook que seja **administradora da página** da empresa (e, de preferência,
de um Business Manager / Meta Business Suite onde a página está).

---

## 1. Criar a app da Meta

1. Vai a <https://developers.facebook.com> e entra com a tua conta do Facebook.
   Se for a primeira vez, aceita os termos de programador.
2. **My Apps → Create App**.
3. No que queres fazer, escolhe a opção para **outro / "Other"** e depois o tipo **Business**.
4. Dá-lhe um nome (ex.: «FlowCRM Leads»), o teu e-mail e, se pedir, liga-a ao teu Business Manager.
5. Na app, em **App settings → Basic**:
   - copia o **App ID** → é o `META_APP_ID`;
   - carrega em «Show» no **App Secret** → é o `META_APP_SECRET` (é um segredo: não o partilhes nem o
     ponhas no código);
   - preenche o **Privacy Policy URL** com `https://flow-crm-blush-psi.vercel.app/privacidade`
     (é preciso para pôr a app em modo «Live»);
   - em **App Domains** põe `flow-crm-blush-psi.vercel.app`.

## 2. Juntar o Facebook Login

1. No painel da app, **Add product** (ou «Use cases») → **Facebook Login for Business** (ou «Facebook Login»).
2. Em **Settings** do Facebook Login, em **Valid OAuth Redirect URIs**, põe exatamente:
   ```
   https://flow-crm-blush-psi.vercel.app/api/meta/callback
   ```
   O CRM usa sempre um endereço de volta fixo (não o tira do pedido): por omissão é o endereço do site
   (`NEXT_PUBLIC_SITE_URL`, ou o domínio de produção da Vercel) + `/api/meta/callback`. Para outro
   endereço, põe-no inteiro na variável `META_REDIRECT_URI` (e regista-o aqui, exatamente igual).
   Para testar no teu PC: `META_REDIRECT_URI=http://localhost:3001/api/meta/callback` no `.env.local`
   (com a porta que usares; a 3000 é de outro projeto) e junta esse endereço aqui também.
3. Guarda.

**Nota sobre o «Facebook Login for Business»:** este produto costuma pedir uma **configuração**
(Configurations → Create configuration) com as permissões, que gera um `config_id`. O CRM pede as
permissões pela lista `scope` (a forma clássica, que funciona com o produto «Facebook Login»). Se a
tua app só tiver o «Facebook Login for Business» e o login não mostrar as permissões, junta o produto
«Facebook Login» clássico, ou diz-nos para passarmos a usar o `config_id`.

## 3. Juntar os Webhooks

1. Inventa um **verify token**: uma frase comprida ao acaso, só com letras, números e traços
   (ex.: corre `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`).
   É o `META_VERIFY_TOKEN`.
2. **Põe primeiro as variáveis na Vercel e publica** (passo 6): a Meta testa o endereço logo a seguir,
   e sem as variáveis o endereço responde 404.
3. No painel da app, **Add product → Webhooks**.
4. Na lista escolhe o objeto **Page** e carrega em **Subscribe to this object**:
   - **Callback URL**: `https://flow-crm-blush-psi.vercel.app/api/meta/webhook`
   - **Verify token**: o mesmo `META_VERIFY_TOKEN`
   - carrega em **Verify and save**. Se der erro, confirma o token e se a Vercel já tem as variáveis.
5. Na lista de campos do objeto Page, liga a subscrição do campo **leadgen**.

O CRM confirma a assinatura de cada aviso (cabeçalho `X-Hub-Signature-256`, feita com o App Secret):
um pedido que não venha da Meta é recusado.

## 4. Permissões e App Review

O CRM pede estas permissões quando carregas em «Ligar página do Facebook»:

| Permissão | Para quê |
|---|---|
| `pages_show_list` | ver a lista das tuas páginas |
| `pages_read_engagement` | ler os dados da página |
| `pages_manage_metadata` | subscrever a app aos avisos de leads da página |
| `leads_retrieval` | ler as respostas dos formulários |
| `ads_management` | ler o lead e os dados do anúncio de onde veio (pedido pela Meta para os webhooks de leads) |

**Modo de desenvolvimento (Development):** a app funciona logo, mas **só com páginas de pessoas que
têm um papel na app** (App roles → Roles: administrador, programador ou testador). Para a tua própria
página chega: és administrador da app.

**Para clientes teus (outras pessoas) ligarem as páginas delas**, a app tem de estar em modo **Live** e
passar a **App Review** da Meta para cada permissão acima («Advanced access»). Para isso a Meta costuma pedir:
- a **verificação do negócio** (Business Verification) no Business Manager;
- para cada permissão, uma explicação curta de como é usada e um **vídeo** a mostrar o fluxo:
  entrar no FlowCRM → Configurações → «Ligar página do Facebook» → escolher a página → o lead do
  anúncio a aparecer na Entrada;
- uma conta de teste para a Meta entrar no FlowCRM (cria uma só para isso).

A revisão pode demorar de alguns dias a algumas semanas.

## 5. Ligar a página no FlowCRM

1. Entra no FlowCRM como **dono ou administrador**.
2. **Configurações → Anúncios do Facebook e Instagram → Ligar página do Facebook**.
3. No Facebook, escolhe as páginas e aceita as permissões.
4. De volta ao CRM, marca as páginas que queres ligar e carrega em **Ligar página**.
   O CRM subscreve a app aos leads dessa página e guarda o token da página **cifrado**.
5. O cartão mostra as páginas ligadas, quando chegou o último lead e, se houver, o erro.
   **Desligar** anula a subscrição na Meta e apaga o token.

Os leads dos anúncios seguem as mesmas regras dos do formulário público: entram mesmo que o plano da
empresa esteja por pagar (ficam à espera na Entrada) e contam para a distribuição automática do Pro.
Avisos de páginas que não estão ligadas a nenhuma empresa são ignorados.

Se mudares a palavra-passe do Facebook ou perderes o papel na página, o token deixa de valer: o cartão
avisa e basta desligar e voltar a ligar.

## 6. Onde pôr as variáveis

**Na Vercel** (para o site publicado): projeto → **Settings → Environment Variables** → junta, para
*Production* (e *Preview*, se quiseres):

```
META_APP_ID=o App ID
META_APP_SECRET=o App Secret
META_VERIFY_TOKEN=o verify token que inventaste
```

Depois faz **Redeploy** (as variáveis só valem a partir da publicação seguinte).

**No teu PC**, no ficheiro `.env.local` na raiz do projeto, as mesmas três linhas. Reinicia o `npm run dev`.

Opcionais:
- `META_REDIRECT_URI`: o endereço de volta do Facebook Login, inteiro (por omissão, o endereço do site +
  `/api/meta/callback`; ver o passo 2). Tem de estar igual em «Valid OAuth Redirect URIs».
- `META_GRAPH_VERSAO=v27.0` para escolher a versão da Graph API (por omissão é a v27.0).

As outras variáveis que isto usa já existem: `EMAIL_CHAVE` (cifra dos tokens), `SUPABASE_SECRET_KEY` e
`EMAIL_CRON_SEGREDO` (o cron que volta a tentar os leads que falharam, de hora a hora).

## 7. Testar com a Lead Ads Testing Tool

1. Vai a <https://developers.facebook.com/tools/lead-ads-testing>.
2. Escolhe a **página** ligada e um **formulário** (se não tiveres, cria um em Meta Business Suite →
   Formulários instantâneos, ou na própria ferramenta).
3. Carrega em **Create lead** (se já houver um lead de teste, apaga-o primeiro com **Delete lead**).
4. Em poucos segundos o lead aparece na **Entrada** do FlowCRM (com o aviso no ecrã e o aviso push, se
   estiverem ligados). Na ferramenta, em «Track status», deve aparecer o envio para a tua app com
   o código **200**.

Se o lead não chegar:
- confirma que o campo **leadgen** está subscrito nos Webhooks da app (passo 3);
- confirma que a página aparece como ligada em Configurações, sem erro;
- se a Meta falhar ao entregar as respostas, o CRM guarda o pedido e volta a tentar de hora a hora
  (o cartão diz quantos estão à espera);
- vê os logs da função `/api/meta/webhook` na Vercel.
