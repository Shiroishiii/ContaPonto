# ContaPonto

## 1. Apresentação

O **ContaPonto** é um sistema web para organizar o registro e o acompanhamento da jornada de trabalho por empresa. Ele centraliza funcionários, jornadas, marcações de ponto, solicitações de correção e relatórios em áreas próprias para administração e funcionários.

O sistema busca reduzir controles manuais dispersos e facilitar a consulta dos horários registrados e das divergências da jornada. Seus objetivos atuais são manter os registros em um banco centralizado, aplicar jornadas configuradas por funcionário e oferecer um fluxo administrativo para analisar correções.

## 2. Funcionalidades

### Autenticação e usuários

- Cadastro de empresa com criação da conta administradora.
- Login por e-mail e senha. As senhas são armazenadas com hash bcrypt; a API emite JWT e valida o usuário e seu perfil nas rotas protegidas.
- Perfis de administrador e funcionário, autorização por papel e separação dos dados por empresa.
- O administrador cadastra o funcionário e suas credenciais de acesso.
- A sessão do frontend pode ser restaurada após recarregar a página; o token fica no `localStorage` do navegador.
- Existem telas de recuperação e redefinição de senha, mas esses fluxos ainda não estão disponíveis na API.

### Gerenciamento de funcionários

- Cadastro de funcionário com nome, matrícula, e-mail e senha. CPF, telefone, cargo e data de admissão são opcionais.
- Consulta, edição e alteração de status: ativo, inativo ou afastado.
- Associação de funcionário a uma jornada com data inicial.
- Validação de CPF e telefone, unicidade da matrícula e CPF por empresa e unicidade global do e-mail de usuário.

### Registro de ponto

- Registro pela área do funcionário, seguindo a sequência definida para o dia: entrada, início do intervalo, retorno e saída.
- Se a jornada não tiver intervalo, a sequência é entrada e saída.
- Consulta das marcações do dia e do histórico diário. O horário é gerado pelo servidor e a origem é registrada como `WEB`.
- O funcionário pode solicitar inclusão ou ajuste de uma marcação. Um administrador pode aprovar ou rejeitar o pedido, com anotação opcional; inclusões e ajustes aprovados alteram os registros.
- O serviço de correção também suporta remoção de registro, embora o formulário atual do funcionário ofereça os fluxos de inclusão e ajuste.

### Cálculo de jornada

- Apuração diária com base na jornada atribuída e nos registros do funcionário.
- Cálculo de minutos trabalhados e de intervalo, carga prevista, saldo, horas extras, déficit, atraso e saída antecipada quando aplicáveis.
- Situações diárias incluem folga, sem jornada, não iniciada, em andamento e concluída.
- Cálculo conforme o fuso horário definido pela empresa, cujo padrão é `America/Sao_Paulo`. Dias sem jornada não recebem carga prevista.

### Reconhecimento facial e geolocalização

- Reconhecimento facial/biometria e validação por geolocalização não estão implementados. O schema, as rotas e o serviço de marcação não armazenam imagem ou template biométrico, coordenadas nem resultados de validação facial ou geográfica.

### Jornadas, solicitações e auditoria

- Criação, consulta, edição e ativação ou desativação de jornadas.
- Configuração de horários por dia da semana, com intervalo opcional e carga horária diária calculada.
- Associação de jornada a funcionário com data inicial.
- Consulta de solicitações de correção pelo funcionário e pelo administrador; análise e decisão ficam restritas ao administrador.
- Registro de eventos administrativos de funcionários, jornadas e solicitações no log de auditoria, com filtros por categoria, entidade e ação.

### Relatórios e exportação

- Relatório administrativo por período e, opcionalmente, por funcionário ativo. O período máximo é de 93 dias.
- Consolidação de carga prevista, tempo trabalhado, horas extras, atrasos e dias incompletos.
- Exportação de relatórios em CSV e PDF no navegador. A tela de funcionários também exporta a lista em PDF.

## 3. Tecnologias

- **Frontend:** React 18, React Router, Vite e Tailwind CSS; jsPDF e jsPDF-AutoTable para exportação PDF.
- **Backend:** Node.js, Express 5, Prisma 6, Zod, JWT e bcrypt.
- **Banco de dados:** MySQL.
- **Infraestrutura da API:** Helmet, CORS configurável e Morgan para logs HTTP em desenvolvimento.

## 4. Estrutura do projeto

```text
.
├── backend/
│   ├── prisma/             # Schema e migrations
│   ├── src/
│   │   ├── config/         # Ambiente e conexão Prisma
│   │   ├── controllers/    # Tratamento das requisições
│   │   ├── middlewares/    # Autenticação, autorização e erros
│   │   ├── routes/         # Rotas da API
│   │   ├── services/       # Regras de negócio
│   │   ├── utils/          # Regras compartilhadas
│   │   └── validators/     # Validação de entradas com Zod
│   ├── test/               # Testes automatizados
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/     # Layout, formulários e componentes visuais
│   │   ├── context/        # Sessão e estado compartilhado
│   │   ├── pages/          # Telas administrativas e do funcionário
│   │   └── services/       # Comunicação com a API
│   └── .env.example
└── README.md
```

## 5. Requisitos

- Node.js (recomendado: versão 20 ou superior) e npm.
- Instância MySQL acessível pela URL de conexão configurada.

## 6. Configuração e execução local

### Backend

Crie um banco MySQL vazio e configure o backend:

```powershell
cd backend
npm install
Copy-Item .env.example .env
```

Edite `backend/.env`. Configure `DATABASE_URL` com credenciais, host e nome do banco, e defina um segredo longo e aleatório em `JWT_SECRET`.

| Variável | Finalidade | Padrão/observação |
| --- | --- | --- |
| `PORT` | Porta HTTP da API | `3333` |
| `NODE_ENV` | Ambiente; Morgan registra requisições em desenvolvimento | `development` |
| `DATABASE_URL` | Conexão Prisma com MySQL | Obrigatória |
| `JWT_SECRET` | Segredo usado para assinar tokens | Obrigatória |
| `JWT_EXPIRES_IN` | Validade do JWT | `1d` |
| `FRONTEND_URL` | Origem autorizada pelo CORS | `http://localhost:5173` |

Gere o Prisma Client, aplique as migrations e inicie o servidor:

```powershell
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

A API ficará disponível em `http://localhost:3333/api`. `GET /api/health` verifica a conexão com o banco. O seed cria uma empresa, um administrador, cinco funcionários, jornadas e marcações recentes. Para entrar, use `admin@demo.contaponto.com` com a senha `Demo123!`; a mesma senha funciona nas contas dos funcionários. O seed pode ser executado novamente e recria os dados da empresa de demonstração.

### Frontend

Em outro terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

O Vite inicia em `http://localhost:5173`. `VITE_API_URL` define a URL base da API; sem essa variável, o frontend usa `http://localhost:3333/api`.

## 7. Scripts disponíveis

Execute cada comando a partir da pasta indicada.

### Backend (`backend/`)

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia a API com Nodemon |
| `npm start` | Inicia a API com Node.js |
| `npm test` | Executa os testes em `test/*.test.js` usando `node --test` |
| `npm run db:generate` | Gera o Prisma Client |
| `npm run db:migrate` | Executa `prisma migrate dev` |
| `npm run db:studio` | Abre o Prisma Studio |
| `npm run db:seed` | Recria os dados da empresa de demonstração |

### Frontend (`frontend/`)

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia o servidor de desenvolvimento Vite |
| `npm run build` | Gera os arquivos de produção em `dist/` |
| `npm run preview` | Serve localmente o build de produção |

## 8. API

Todas as rotas têm o prefixo `/api`. Rotas protegidas recebem `Authorization: Bearer <token>`. A API valida o token, carrega o usuário e aplica autorização por perfil.

| Método | Caminho | Acesso | Operação |
| --- | --- | --- | --- |
| `GET` | `/` | Público | Identificação da API |
| `GET` | `/health` | Público | Verifica a conexão com o banco |
| `POST` | `/auth/register` | Público | Cria empresa e administrador |
| `POST` | `/auth/login` | Público | Autentica e emite JWT |
| `GET` | `/auth/me` | Autenticado | Retorna o usuário da sessão |
| `GET`, `POST` | `/employees` | Administrador | Lista e cadastra funcionários |
| `GET`, `PUT` | `/employees/:id` | Administrador | Consulta e edita funcionário |
| `PATCH` | `/employees/:id/status` | Administrador | Altera status do funcionário |
| `GET`, `POST` | `/schedules` | Administrador | Lista e cria jornadas |
| `GET`, `PUT` | `/schedules/:id` | Administrador | Consulta e edita jornada |
| `PATCH` | `/schedules/:id/status` | Administrador | Ativa ou desativa jornada |
| `POST` | `/schedules/:id/assign` | Administrador | Atribui jornada a funcionário |
| `GET` | `/time-records/today` | Autenticado | Consulta registros do dia; funcionário vê os próprios |
| `POST` | `/time-records` | Funcionário | Registra a próxima marcação válida |
| `GET` | `/workday/:employeeId/:date` | Autenticado | Consulta jornada calculada (`YYYY-MM-DD`) |
| `GET`, `POST` | `/corrections` | Autenticado / funcionário | Lista solicitações e cria solicitação |
| `POST` | `/corrections/:id/review` | Administrador | Aprova ou rejeita solicitação |
| `GET` | `/activities` | Administrador | Consulta log de auditoria |
| `GET` | `/reports` | Administrador | Consulta relatório por período |

O schema Prisma também define modelos para tokens de recuperação de senha, mas a API não possui rotas ou serviço para executar esse fluxo.

## 9. Testes

Os testes automatizados cobrem validações de autenticação, funcionários, jornadas, sequência de marcações sem intervalo e solicitações de correção. Execute-os com `cd backend` e `npm test`. `backend/test-workday.js` é um utilitário separado e não é executado por esse comando.

## 10. Deploy

O repositório não contém configuração de deploy, container, pipeline CI/CD ou provedor de hospedagem. Para publicar, gere o frontend com `npm run build` e hospede `frontend/dist` em um servidor de arquivos estáticos; configure `VITE_API_URL` com a URL pública da API. Publique o backend em ambiente Node.js com acesso ao MySQL, configure as variáveis de ambiente e aplique as migrations Prisma durante a implantação. Configure `FRONTEND_URL` com a origem pública do frontend.

## 11. Licença

Distribuído sob a licença descrita no arquivo [LICENSE](LICENSE).
