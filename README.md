# 📦 Sistema de Almoxarifado, Inventário & Copiloto IA (LogiCore)

[![Demo ao Vivo](https://img.shields.io/badge/Demo_ao_Vivo-Vercel-111111?style=for-the-badge&logo=vercel)](https://sistema-almoxarifado-ia.vercel.app)
[![License: MIT](https://img.shields.io/badge/Licença-MIT-A8E62E?style=for-the-badge)](./LICENSE)
[![Stack](https://img.shields.io/badge/React_18_+_Supabase_+_Python_MCP-00D4EE?style=for-the-badge)](#arquitetura)

> **Ecossistema full-stack de gestão de estoque, requisições de campo, auditoria forense de inventário e assistente de IA (Hermes + MCP)** — nascido da estruturação real de um almoxarifado do zero, evoluído de planilhas para banco de dados relacional PostgreSQL (Supabase) + servidor MCP em Python.

> ⚠️ **Privacidade & Transparência:** Esta versão pública roda em **Modo Demo Sintético** (`297 materiais` + `90 ativos` fictícios preservando especificações técnicas reais de climatização/ferramentas). **Nenhum dado real de empresa, credencial, chave de API ou nome real de colaborador está presente neste repositório.**

---

## 🎯 A Dor Operacional Real

Ao estruturar do zero o estoque e as compras de uma operação de campo, três gargalos travam o turno todos os dias:

1. **Criar mais um sistema com login gera abandono na 1ª semana:** técnicos em campo já lidam com rotas e OS no WhatsApp.
2. **Inventário físico em prancheta e Excel cria furos:** sem validação de Patrimônio × Nº de Série na hora da bipagem (e sem modo offline no fundo do galpão), divergências fiscais entre filiais e retornos de clientes passam meses invisíveis.
3. **Retirada fracionada sem controle gera desperdício:** quando o técnico retira um rolo de cobre ou cabo e devolve parte depois, o almoxarife precisa calcular o **consumo líquido** para lançar corretamente no ERP (ex.: ERP Bimer).

---

## 🏗️ Arquitetura Completa

```mermaid
graph TB
    subgraph Operacao["👷 Chão de Operação & Campo"]
        WA[WhatsApp / Telegram<br/>Zero Login p/ Técnicos]
        MOB[App Mobile / Desktop PWA<br/>6 Módulos + Scanner + Offline]
    end

    subgraph IA["🤖 Camada de Inteligência (Baixo Custo)"]
        COP[Hermes Copilot Integrado<br/>Tradução Informal → SKU Oficial]
        OMNI[OmniRoute Multi-LLM<br/>IA só onde linguagem natural gera valor]
        MCP[Servidor MCP + API Python<br/>Starlette · Busca <1ms · Etiquetas QR PDF]
    end

    subgraph Dados["🗄️ Persistência & ERP"]
        SUP[(Supabase PostgreSQL<br/>8 Tabelas · GIN FTS · RLS)]
        ERP[ERP Bimer / Portal de Ativos<br/>Carga .xlsx + Cópia Tabulada 1-Clique]
    end

    WA --> OMNI
    MOB --> COP
    MOB <--> SUP
    OMNI --> MCP
    MCP <--> SUP
    ERP <--> MOB
```

### Por que o custo de IA fica abaixo de US$ 5 em 2 meses de operação?
Porque **código determinístico em Python e PostgreSQL faz 100% do trabalho pesado** (consultas, filtros, cruzamento multi-filial, cálculo de consumo líquido, consolidação de compras). A LLM entra apenas onde linguagem natural gera valor real — como traduzir *"preciso de um balde pequeno e 2 rolos de cobre 3/8"* para o código oficial do ERP.

---

## 📱 Os 6 Módulos do App (`app/`) + Copiloto IA

| Módulo | O que resolve no turno |
|---|---|
| **1. Requisição do Técnico** | Scanner câmera/lanterna + carrinho de retirada + controle de **insumos fracionados** (`Retirada - Devolução = Consumo Líquido`) + **assinatura digital em canvas** + envio direto para a mesa do almoxarife. |
| **2. Mesa de Atendimento (PC)** | Fila em tempo real das retiradas com **cópia tabulada em 1 clique** (`Código [TAB] Consumo Líquido [TAB] Unidade`) pronta para colar direto no ERP Bimer / Portal de Ativos. |
| **3. Inventário 2-em-1** | Conferência física de **Aparelhos/Ativos** (valida Patrimônio × Nº Série × Filial + diagnóstico visual **Verde / Vermelho / Amarelo**) e **Materiais/Insumos** (`+1/+5/+10/+50/+100`), parser automático de etiquetas e sintetizador sonoro em **Web Audio API** (bipe agudo acerto / buzina duplicidade). |
| **4. Central de Divergências** | Painel de saneamento com KPIs (em aberto, filial divergente, em cliente sem baixa), apontamento instantâneo e exportação `.csv` (UTF-8 `;`) pronta para cobrança/regularização. |
| **5. Carga Diária de Planilhas (`.xlsx`)** | Parser dinâmico via **SheetJS** (resiliente a colunas fora de ordem) que importa saldos do ERP e sincroniza em lotes com o Supabase exibindo barra de progresso. |
| **6. Fila Offline / Pendentes** | Sinal caiu no fundo do galpão? Salva no aparelho e sincroniza automaticamente quando a conexão voltar. |
| **🧠 Hermes Copilot (Botão Flutuante)** | Assistente embutido no app! Na demo pública, roda em **Modo Demo Interativo** sobre o catálogo sintético — teste digitar `"preciso de um balde pequeno e cobre 3/8"` ou `"resumo das divergências"`. |

---

## 🗂️ Estrutura do Repositório

```text
sistema-almoxarifado-ia/
├── app/                     # Frontend PWA (React 18 + Vite 5 + Supabase + SheetJS + HTML5-QRCode)
│   ├── public/data/         # Catálogos 100% sintéticos (297 materiais + 90 ativos)
│   └── src/
│       ├── components/      # 6 abas operacionais + HermesCopilot + Scanner + Autocomplete
│       ├── context/         # InventoryContext (estado global, lookup EAN, offline-first)
│       └── services/        # supabaseClient (Dual-Mode: Supabase real ou Demo Local), barcodeParser
├── database/
│   └── schema.sql           # Schema PostgreSQL completo (8 tabelas, índices GIN pt-BR, consumo_liquido)
├── mcp_server/
│   ├── server.py            # API REST & Servidor MCP em Python (Starlette + Uvicorn)
│   └── tools/               # Gerador de etiquetas QR PDF, importador de planilhas e sync Supabase
├── agent/                   # Módulos de referência do orquestrador Hermes (OmniRoute, missões, docs)
└── scripts/
    ├── converter_erp_universal.py  # Adaptador universal de planilhas ERP → JSON padrão
    └── gerar_termo_cautela.py      # Gerador de Termo de Cautela CLT (Art. 462 §1º) em 2 páginas
```

---

## 🚀 Como Rodar Localmente

### 1. Frontend (Modo Demo imediato — sem precisar de `.env`)
```bash
cd app
npm install
npm run dev
```
> Sem variáveis `VITE_SUPABASE_*`, o app sobe automaticamente em **Modo Demo Sintético** com 297 materiais, 90 ativos, 4 técnicos fictícios, 5 divergências pré-carregadas e Hermes Copilot interativo!

### 2. Conectar no seu próprio Supabase (Produção)
1. Execute [`database/schema.sql`](./database/schema.sql) no SQL Editor do seu projeto Supabase (ajuste as políticas RLS para exigir autenticação em produção).
2. Copie `.env.example` para `app/.env` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.

### 3. Servidor MCP & Scripts Python (Opcional)
```bash
python -m venv .venv
# Windows: .\.venv\Scripts\Activate.ps1  |  Linux/Mac: source .venv/bin/activate
pip install -r mcp_server/requirements.txt
uvicorn mcp_server.server:app --reload --port 8000
```

---

## 👤 Autor

**Tony Max da Silva Costa** — Logística, Estoque, Dados Operacionais, Automação & IA Aplicada (Grande Florianópolis / SC).
- GitHub: [github.com/YnotMax](https://github.com/YnotMax)
- LinkedIn: [linkedin.com/in/tony-max-da-silva-costa](https://www.linkedin.com/in/tony-max-da-silva-costa/)
