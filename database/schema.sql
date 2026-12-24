-- ==============================================================================
-- SCHEMA SUPABASE DEFINITIVO: LOGICORE · GESTÃO DE ALMOXARIFADO & IA (FILIAL SUL)
-- Integração ERP Bimer (Materiais/Insumos) + Portal de Ativos (Aparelhos/Ativos)
-- ==============================================================================

-- 1. TABELA DE MATERIAIS & INSUMOS (Origem: ERP Bimer)
CREATE TABLE IF NOT EXISTS public.materiais (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    codigo VARCHAR(50) UNIQUE NOT NULL,          -- Código Bimer (ex: "018393", "023841")
    nome TEXT NOT NULL,                         -- Descrição completa
    unidade VARCHAR(10) DEFAULT 'UN',           -- UN, MT, KG, CX, PC, RL
    ean VARCHAR(50),                            -- Código de barras comercial
    saldo_bimer NUMERIC(12, 2) DEFAULT 0,       -- Saldo registrado na planilha do Bimer
    saldo_fisico NUMERIC(12, 2) DEFAULT 0,      -- Saldo conferido fisicamente no galpão
    localizacao VARCHAR(100),                   -- Prateleira / Gaveta / Corredor
    grupo VARCHAR(100),                         -- Ex: Materiais de Climatização
    familia VARCHAR(100),                       -- Ex: Material de Instalação
    empresa VARCHAR(150),                       -- TechClima / TechClima
    status_divergencia VARCHAR(50) DEFAULT 'ok',-- 'ok', 'sobra_fisica', 'falta_fisica', 'sem_saldo'
    observacoes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_materiais_codigo ON public.materiais(codigo);
CREATE INDEX IF NOT EXISTS idx_materiais_ean ON public.materiais(ean);
CREATE INDEX IF NOT EXISTS idx_materiais_nome ON public.materiais USING gin(to_tsvector('portuguese', nome));
CREATE INDEX IF NOT EXISTS idx_materiais_saldo ON public.materiais(saldo_bimer);

-- 2. TABELA DE APARELHOS & EQUIPAMENTOS (Origem: Portal de Ativos (PAT))
CREATE TABLE IF NOT EXISTS public.aparelhos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    etiqueta VARCHAR(50) UNIQUE NOT NULL,        -- Número do QR Code / Patrimônio (ex: "034.82.383")
    codigo_aparelho VARCHAR(50),                -- Código no CIS (ex: "244637")
    material_modelo VARCHAR(100) NOT NULL,      -- Modelo técnico (ex: "50UK660H4SA.BWZ", "38AGCA09M5")
    categoria VARCHAR(150),                     -- Ex: 'Televisor Hotel LED 50" 4K Smart', 'Split'
    tipo VARCHAR(50),                           -- Televisor, Split, Refrigerador, Condensadora, Evaporadora
    estado VARCHAR(50) DEFAULT 'Novo',          -- Novo, Revisado, Seminovos, Em Manutenção
    numero_serie VARCHAR(100),                  -- Ex: "S03482383"
    proprietario VARCHAR(150) DEFAULT 'TechClima Logística — Filial Sul',
    estoque_cis VARCHAR(100) DEFAULT 'Sul - Aparelhos', -- Estoque no CIS (ex: 'Sul - Aparelhos', 'Litoral - Aparelhos' Filial Litoral)
    localizacao_fisica VARCHAR(100) DEFAULT 'Galpão Filial Sul',
    status_divergencia VARCHAR(50) DEFAULT 'ok',-- 'ok', 'fisico_em_filial_sul_mas_sistema_outra_filial', 'em_cliente_sem_baixa', 'extraviado'
    observacoes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_aparelhos_etiqueta ON public.aparelhos(etiqueta);
CREATE INDEX IF NOT EXISTS idx_aparelhos_serie ON public.aparelhos(numero_serie);
CREATE INDEX IF NOT EXISTS idx_aparelhos_modelo ON public.aparelhos(material_modelo);
CREATE INDEX IF NOT EXISTS idx_aparelhos_estoque ON public.aparelhos(estoque_cis);

-- 3. TABELA DE TÉCNICOS
CREATE TABLE IF NOT EXISTS public.tecnicos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(150) NOT NULL,
    matricula VARCHAR(50),
    telefone VARCHAR(50),
    ativo BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

INSERT INTO public.tecnicos (nome, matricula) VALUES
    ('Carlos Silva', 'TEC-001'),
    ('Mariana Costa', 'TEC-002'),
    ('Rafael Souza', 'TEC-003'),
    ('Técnico Padrão', 'TEC-000')
ON CONFLICT DO NOTHING;

-- 4. TABELA DE REQUISIÇÕES & RETIRADAS
CREATE TABLE IF NOT EXISTS public.requisicoes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    numero_requisicao BIGSERIAL,
    tipo VARCHAR(20) DEFAULT 'materiais',       -- 'materiais' ou 'aparelhos'
    tecnico_id UUID REFERENCES public.tecnicos(id) ON DELETE SET NULL,
    tecnico_nome VARCHAR(150) NOT NULL,
    status VARCHAR(30) DEFAULT 'pendente',      -- 'pendente', 'atendida_bimer', 'atendida_cis', 'cancelada'
    observacoes TEXT,
    assinatura_base64 TEXT,                     -- Assinatura digital desenhada na tela
    pdf_url TEXT,
    data_requisicao TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. ITENS DA REQUISIÇÃO (COM SUPORTE A DEVOLUÇÃO E CONSUMO LÍQUIDO)
CREATE TABLE IF NOT EXISTS public.itens_requisicao (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requisicao_id UUID NOT NULL REFERENCES public.requisicoes(id) ON DELETE CASCADE,
    codigo_item VARCHAR(50) NOT NULL,           -- Código Bimer ou Etiqueta CIS
    descricao_item TEXT NOT NULL,
    unidade VARCHAR(10) DEFAULT 'UN',
    quantidade_retirada NUMERIC(12, 2) NOT NULL,
    quantidade_devolvida NUMERIC(12, 2) DEFAULT 0,
    consumo_liquido NUMERIC(12, 2) GENERATED ALWAYS AS (quantidade_retirada - quantidade_devolvida) STORED,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_itens_req_id ON public.itens_requisicao(requisicao_id);

-- 6. REGISTRO HISTÓRICO DE DIVERGÊNCIAS (Para saneamento da filial nova)
CREATE TABLE IF NOT EXISTS public.historico_divergencias (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tipo_item VARCHAR(20) NOT NULL,             -- 'material' ou 'aparelho'
    identificador VARCHAR(50) NOT NULL,         -- Código Bimer ou Etiqueta CIS
    descricao TEXT NOT NULL,
    tipo_divergencia VARCHAR(50) NOT NULL,      -- 'filial_divergente', 'em_cliente_sem_baixa', 'extraviado', 'sem_etiqueta'
    detalhes TEXT,
    resolvido BOOLEAN DEFAULT false,
    resolvido_em TIMESTAMP WITH TIME ZONE,
    criado_em TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 7. POLÍTICAS DE ACESSO (Row Level Security)
ALTER TABLE public.materiais ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aparelhos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tecnicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requisicoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itens_requisicao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historico_divergencias ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Acesso total materiais" ON public.materiais FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Acesso total aparelhos" ON public.aparelhos FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Acesso total tecnicos" ON public.tecnicos FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Acesso total requisicoes" ON public.requisicoes FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Acesso total itens_requisicao" ON public.itens_requisicao FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Acesso total divergencias" ON public.historico_divergencias FOR ALL USING (true) WITH CHECK (true);
