"""
Script de Importação e Enriquecimento de Planilhas Diárias
Processa:
1. Planilha do ERP Bimer (ex: 'materiais bimer*.xlsx' ou 'SC FILIAL SUL*.xlsx') -> materiaisCatalog.json
2. Planilha do Portal CIS (ex: 'cts.aparelho*.xlsx' com QR Code ou 'cts.estoqueSaldo*.xlsx') -> aparelhosCatalog.json
3. Sincroniza nos diretórios data/, app/src/data/ e app/public/data/
"""

import os
import json
import glob
from pathlib import Path
import openpyxl

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
DATA_DIR = ROOT_DIR / "data"
TEMPLATES_DIR = ROOT_DIR / "templates"
APP_SRC_DATA = ROOT_DIR / "app" / "src" / "data"
APP_PUB_DATA = ROOT_DIR / "app" / "public" / "data"

DESTINOS_CATALOGO = [DATA_DIR, APP_SRC_DATA, APP_PUB_DATA]

def processar_planilha_bimer(caminho_arquivo: Path = None):
    if not caminho_arquivo:
        # Busca a planilha mais recente em data/ e templates/
        arquivos = (
            list(DATA_DIR.glob("*bimer*.xlsx")) +
            list(DATA_DIR.glob("*PALHO*.xlsx")) +
            list(TEMPLATES_DIR.glob("*bimer*.xlsx")) +
            list(TEMPLATES_DIR.glob("*PALHO*.xlsx"))
        )
        if not arquivos:
            print("[BIMER] Nenhuma planilha do Bimer encontrada em data/ ou templates/")
            return []
        # Ordena pela data de modificação mais recente
        arquivos.sort(key=lambda f: f.stat().st_mtime, reverse=True)
        caminho_arquivo = arquivos[0]

    print(f"[BIMER] Processando: {caminho_arquivo.name}")
    wb = openpyxl.load_workbook(caminho_arquivo, data_only=True, read_only=True)
    ws = wb.active

    rows = ws.iter_rows(values_only=True)
    raw_headers = next(rows)
    headers = [str(h).strip().lower() if h else "" for h in raw_headers]
    
    col_nome = 0
    col_codigo = 3 if len(headers) > 3 else 0
    col_ean = -1
    col_unidade = 6 if len(headers) > 6 else -1
    col_grupo = -1
    col_familia = -1
    col_empresa = -1
    col_saldo = 10 if len(headers) > 10 else -1

    for idx, h in enumerate(headers):
        if "nome do produto" in h or h == "produto" or h == "descricao":
            col_nome = idx
        elif "ean" in h or "barras" in h:
            col_ean = idx
        elif h in ["codigo", "código", "cod.", "cod"] or h.startswith("codigo"):
            col_codigo = idx
        elif h in ["unidade", "un"]:
            col_unidade = idx
        elif "qt. estoque (empresa)" in h or "qt. estoque" in h or h == "saldo" or h == "quantidade":
            col_saldo = idx
        elif "grupo" in h:
            col_grupo = idx
        elif "familia" in h or "família" in h:
            col_familia = idx
        elif "fornecedor principal" in h or "empresa" in h:
            col_empresa = idx

    # Campos extras do layout Bimer (mantem compatibilidade com o catalogo enriquecido)
    col_fornecedor = -1
    col_local = -1
    for idx, h in enumerate(headers):
        if "nome fornecedor" in h:
            col_fornecedor = idx
        if h.startswith("localiza"):
            col_local = idx

    catalogo = []
    com_saldo_count = 0

    for r in rows:
        if not r or not any(r):
            continue
        nome = str(r[col_nome]).strip() if len(r) > col_nome and r[col_nome] is not None else ""
        codigo = str(r[col_codigo]).strip() if len(r) > col_codigo and r[col_codigo] is not None else ""
        if not codigo or not nome or codigo.lower() == "none":
            continue

        ean = str(r[col_ean]).strip() if col_ean >= 0 and len(r) > col_ean and r[col_ean] is not None and str(r[col_ean]).lower() != "none" else ""
        unidade = str(r[col_unidade]).strip() if col_unidade >= 0 and len(r) > col_unidade and r[col_unidade] is not None else "UN"
        grupo = str(r[col_grupo]).strip() if col_grupo >= 0 and len(r) > col_grupo and r[col_grupo] is not None else ""
        familia = str(r[col_familia]).strip() if col_familia >= 0 and len(r) > col_familia and r[col_familia] is not None else ""
        empresa = str(r[col_empresa]).strip() if col_empresa >= 0 and len(r) > col_empresa and r[col_empresa] is not None else "TECHCLIMA SUL"
        fornecedor = str(r[col_fornecedor]).strip() if col_fornecedor >= 0 and len(r) > col_fornecedor and r[col_fornecedor] is not None else ""
        localizacao = str(r[col_local]).strip() if col_local >= 0 and len(r) > col_local and r[col_local] is not None and str(r[col_local]).strip().lower() != "none" else ""

        raw_qtd = r[col_saldo] if col_saldo >= 0 and len(r) > col_saldo else 0
        try:
            saldo = float(str(raw_qtd).replace(",", ".")) if raw_qtd is not None else 0.0
        except:
            saldo = 0.0

        if saldo > 0:
            com_saldo_count += 1

        item = {
            "codigo": codigo,
            "nome": nome,
            "descricao": nome,
            "unidade": unidade,
            "ean": ean or None,
            "saldo_bimer": saldo,
            "quantidade": saldo,
            "grupo": grupo,
            "familia": familia,
            "fornecedor": fornecedor,
            "empresa": empresa
        }
        if localizacao:
            item["localizacao"] = localizacao
        catalogo.append(item)

    wb.close()
    print(f"[BIMER] Concluido! Total: {len(catalogo)} itens. Com saldo positivo em Filial Sul: {com_saldo_count}")

    for dest in DESTINOS_CATALOGO:
        dest.mkdir(parents=True, exist_ok=True)
        dest_path = dest / "materiaisCatalog.json"
        with open(dest_path, "w", encoding="utf-8") as f:
            json.dump(catalogo, f, ensure_ascii=False, indent=2)
        print(f"[BIMER] Salvo em: {dest_path}")

    return catalogo

def processar_planilha_cis(caminho_arquivo: Path = None):
    if not caminho_arquivo:
        # Prioriza a planilha individual de aparelhos (com QR Code / Número de Série)
        arquivos_aparelhos = (
            list(DATA_DIR.glob("*cts.aparelho*.xlsx")) +
            list(TEMPLATES_DIR.glob("*cts.aparelho*.xlsx"))
        )
        arquivos_saldos = (
            list(DATA_DIR.glob("*cts.estoqueSaldo*.xlsx")) +
            list(TEMPLATES_DIR.glob("*cts.estoqueSaldo*.xlsx"))
        )
        if arquivos_aparelhos:
            arquivos_aparelhos.sort(key=lambda f: f.stat().st_mtime, reverse=True)
            caminho_arquivo = arquivos_aparelhos[0]
        elif arquivos_saldos:
            arquivos_saldos.sort(key=lambda f: f.stat().st_mtime, reverse=True)
            caminho_arquivo = arquivos_saldos[0]
        else:
            print("[CIS] Nenhuma planilha do CIS encontrada em data/ ou templates/")
            return []

    print(f"[CIS] Processando: {caminho_arquivo.name}")
    wb = openpyxl.load_workbook(caminho_arquivo, data_only=True, read_only=True)
    ws = wb.active

    rows = ws.iter_rows(values_only=True)
    headers = [str(h).strip() if h else "" for h in next(rows)]
    col_map = {h: i for i, h in enumerate(headers)}

    catalogo_aparelhos = []
    sc_count = 0

    # Verifica se é formato detalhado com UltimaEtiqueta (aparelhos individuais)
    if "UltimaEtiqueta" in col_map:
        for r in rows:
            if not r or not any(r):
                continue
            etiq = str(r[col_map['UltimaEtiqueta']]).strip() if r[col_map['UltimaEtiqueta']] is not None else ""
            if not etiq or etiq.lower() == 'none':
                continue

            cod = str(r[col_map['Codigo']]).strip() if r[col_map.get('Codigo', -1)] is not None else ""
            material = str(r[col_map['Material']]).strip() if r[col_map.get('Material', -1)] is not None else ""
            tipo = str(r[col_map['Tipo']]).strip() if r[col_map.get('Tipo', -1)] is not None else "Outro"
            categoria = str(r[col_map['Categoria']]).strip() if r[col_map.get('Categoria', -1)] is not None else ""
            marca = str(r[col_map['Marca']]).strip() if r[col_map.get('Marca', -1)] is not None else ""
            estado = str(r[col_map['Estado']]).strip() if r[col_map.get('Estado', -1)] is not None else "Novo"
            serie = str(r[col_map['NumeroSerie']]).strip() if r[col_map.get('NumeroSerie', -1)] is not None else ""
            estoque = str(r[col_map['Estoque']]).strip() if r[col_map.get('Estoque', -1)] is not None else "Sul - Aparelhos"
            localizacao = str(r[col_map['Localizacao']]).strip() if r[col_map.get('Localizacao', -1)] is not None else ""
            proprietario = str(r[col_map['Proprietario']]).strip() if r[col_map.get('Proprietario', -1)] is not None else "TechClima Logística — Filial Sul"
            auvo_id = r[col_map.get('AuvoID', -1)] if col_map.get('AuvoID', -1) >= 0 else None
            idade = r[col_map.get('IdadeEstoque', -1)] if col_map.get('IdadeEstoque', -1) >= 0 else None

            is_sc = "SC" in estoque
            if is_sc:
                sc_count += 1

            catalogo_aparelhos.append({
                "etiqueta": etiq,
                "codigo_aparelho": cod,
                "material_modelo": material,
                "tipo": tipo,
                "categoria": categoria,
                "marca": marca,
                "estado": estado,
                "numero_serie": serie,
                "estoque": estoque,
                "estoque_cis": estoque,
                "localizacao": localizacao,
                "localizacao_fisica": localizacao or "Galpão Filial Sul",
                "proprietario": proprietario,
                "auvo_id": auvo_id,
                "idade_estoque": idade,
                "is_filial_sul": is_sc,
                "em_estoque": 1.0
            })
    else:
        # Formato resumo de saldos por modelo
        for r in rows:
            if not r or not any(r):
                continue
            estoque = str(r[0]).strip() if r[0] is not None else ""
            material = str(r[1]).strip() if r[1] is not None else ""
            tipo = str(r[2]).strip() if len(r) > 2 and r[2] is not None else ""
            
            try:
                em_estoque = float(str(r[3]).replace(",", ".")) if len(r) > 3 and r[3] is not None else 0.0
            except:
                em_estoque = 0.0

            if not material:
                continue

            is_sc = "SC" in estoque
            if is_sc:
                sc_count += 1

            catalogo_aparelhos.append({
                "estoque": estoque,
                "material_modelo": material,
                "tipo": tipo,
                "em_estoque": em_estoque,
                "is_filial_sul": is_sc
            })

    wb.close()
    print(f"[CIS] Concluido! Total de registros: {len(catalogo_aparelhos)}. Modelos/Unidades em SC: {sc_count}")

    for dest in DESTINOS_CATALOGO:
        dest.mkdir(parents=True, exist_ok=True)
        dest_path = dest / "aparelhosCatalog.json"
        with open(dest_path, "w", encoding="utf-8") as f:
            json.dump(catalogo_aparelhos, f, ensure_ascii=False, indent=2)
        print(f"[CIS] Salvo em: {dest_path}")

    return catalogo_aparelhos

def sincronizar_materiais_supabase(materiais: list) -> dict:
    from dotenv import load_dotenv
    load_dotenv()
    host = os.getenv("SUPABASE_DB_HOST")
    user = os.getenv("SUPABASE_DB_USER")
    password = os.getenv("SUPABASE_DB_PASSWORD")
    dbname = os.getenv("SUPABASE_DB_NAME", "postgres")
    port = int(os.getenv("SUPABASE_DB_PORT", 5432))

    if not host or not password:
        print("[SUPABASE] Credenciais não configuradas no .env. Pulando sincronização remota.")
        return {"sucesso": False, "motivo": "sem_credenciais"}

    import psycopg2
    from psycopg2.extras import execute_values

    conn = psycopg2.connect(dbname=dbname, user=user, password=password, host=host, port=port)
    conn.autocommit = True
    cur = conn.cursor()

    query_materiais = """
        INSERT INTO public.materiais (codigo, nome, unidade, ean, saldo_bimer, grupo, familia, empresa, updated_at)
        VALUES %s
        ON CONFLICT (codigo) DO UPDATE SET
            nome = EXCLUDED.nome,
            unidade = EXCLUDED.unidade,
            ean = EXCLUDED.ean,
            saldo_bimer = EXCLUDED.saldo_bimer,
            grupo = EXCLUDED.grupo,
            familia = EXCLUDED.familia,
            empresa = EXCLUDED.empresa,
            updated_at = now();
    """

    val_materiais = [
        (
            m["codigo"],
            m["nome"],
            m.get("unidade", "UN"),
            m.get("ean", ""),
            m.get("saldo_bimer", 0),
            m.get("grupo", ""),
            m.get("familia", ""),
            m.get("empresa", "TECHCLIMA SUL"),
            "now()"
        )
        for m in materiais
    ]

    batch_size = 2000
    for i in range(0, len(val_materiais), batch_size):
        lote = val_materiais[i:i+batch_size]
        execute_values(cur, query_materiais, lote)

    cur.close()
    conn.close()
    print(f"[SUPABASE] {len(materiais)} materiais sincronizados com sucesso!")
    return {"sucesso": True, "total": len(materiais)}

def sincronizar_aparelhos_supabase(aparelhos: list) -> dict:
    from dotenv import load_dotenv
    load_dotenv()
    host = os.getenv("SUPABASE_DB_HOST")
    user = os.getenv("SUPABASE_DB_USER")
    password = os.getenv("SUPABASE_DB_PASSWORD")
    dbname = os.getenv("SUPABASE_DB_NAME", "postgres")
    port = int(os.getenv("SUPABASE_DB_PORT", 5432))

    if not host or not password:
        return {"sucesso": False, "motivo": "sem_credenciais"}

    aparelhos_com_etiqueta = [a for a in aparelhos if a.get("etiqueta")]
    if not aparelhos_com_etiqueta:
        return {"sucesso": True, "total": 0}

    import psycopg2
    from psycopg2.extras import execute_values

    conn = psycopg2.connect(dbname=dbname, user=user, password=password, host=host, port=port)
    conn.autocommit = True
    cur = conn.cursor()

    query_aparelhos = """
        INSERT INTO public.aparelhos (
            etiqueta, codigo_aparelho, material_modelo, categoria, tipo, 
            estado, numero_serie, proprietario, estoque_cis, localizacao_fisica, 
            observacoes, updated_at
        )
        VALUES %s
        ON CONFLICT (etiqueta) DO UPDATE SET
            codigo_aparelho = EXCLUDED.codigo_aparelho,
            material_modelo = EXCLUDED.material_modelo,
            categoria = EXCLUDED.categoria,
            tipo = EXCLUDED.tipo,
            estado = EXCLUDED.estado,
            numero_serie = EXCLUDED.numero_serie,
            proprietario = EXCLUDED.proprietario,
            estoque_cis = EXCLUDED.estoque_cis,
            localizacao_fisica = EXCLUDED.localizacao_fisica,
            observacoes = EXCLUDED.observacoes,
            updated_at = now();
    """

    val_aparelhos = [
        (
            a["etiqueta"],
            a.get("codigo_aparelho", ""),
            a.get("material_modelo", ""),
            a.get("categoria", ""),
            a.get("tipo", "Outro"),
            a.get("estado", "Novo"),
            a.get("numero_serie", ""),
            a.get("proprietario", "TechClima Logística — Filial Sul"),
            a.get("estoque_cis", a.get("estoque", "Sul - Aparelhos")),
            a.get("localizacao_fisica", a.get("localizacao", "Galpão Filial Sul")),
            f"Marca: {a.get('marca', '')} | AuvoID: {a.get('auvo_id', '')}".strip(" |"),
            "now()"
        )
        for a in aparelhos_com_etiqueta
    ]

    execute_values(cur, query_aparelhos, val_aparelhos)
    cur.close()
    conn.close()
    print(f"[SUPABASE] {len(val_aparelhos)} aparelhos sincronizados com sucesso!")
    return {"sucesso": True, "total": len(val_aparelhos)}

if __name__ == "__main__":
    mats = processar_planilha_bimer()
    if mats:
        sincronizar_materiais_supabase(mats)
    aps = processar_planilha_cis()
    if aps:
        sincronizar_aparelhos_supabase(aps)
