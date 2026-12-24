import os
import json
import psycopg2
from psycopg2.extras import execute_values
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

ROOT_DIR = Path(__file__).resolve().parent.parent.parent
MATERIAIS_PATH = ROOT_DIR / "app" / "src" / "data" / "materiaisCatalog.json"
APARELHOS_PATH = ROOT_DIR / "app" / "src" / "data" / "aparelhosCatalog.json"

host = os.getenv("SUPABASE_DB_HOST", "aws-0-us-east-1.pooler.supabase.com")
port = int(os.getenv("SUPABASE_DB_PORT", 5432))
user = os.getenv("SUPABASE_DB_USER", "postgres.seu-projeto-demo")
password = os.getenv("SUPABASE_DB_PASSWORD", "2ZgjkRrKB9spUW-")
dbname = os.getenv("SUPABASE_DB_NAME", "postgres")

print(f"Conectando ao PostgreSQL do Supabase ({host})...")
conn = psycopg2.connect(dbname=dbname, user=user, password=password, host=host, port=port)
conn.autocommit = True
cur = conn.cursor()

# 1. Carregar e sincronizar materiaisCatalog.json
if MATERIAIS_PATH.exists():
    with open(MATERIAIS_PATH, "r", encoding="utf-8") as f:
        materiais = json.load(f)

    print(f"Importando {len(materiais)} materiais para o Supabase...")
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
        print(f"  Lote {i} a {i+len(lote)} inserido com sucesso.")
    print("MATERIAIS IMPORTADOS COM SUCESSO!")

# 2. Carregar e sincronizar aparelhosCatalog.json
if APARELHOS_PATH.exists():
    with open(APARELHOS_PATH, "r", encoding="utf-8") as f:
        aparelhos = json.load(f)

    # Filtra aparelhos que possuem etiqueta
    aparelhos_com_etiqueta = [a for a in aparelhos if a.get("etiqueta")]
    if aparelhos_com_etiqueta:
        print(f"Importando {len(aparelhos_com_etiqueta)} aparelhos para o Supabase...")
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
        print("APARELHOS IMPORTADOS COM SUCESSO!")

# Contar registros
cur.execute("SELECT count(*) FROM public.materiais;")
total_mat = cur.fetchone()[0]
cur.execute("SELECT count(*) FROM public.materiais WHERE saldo_bimer > 0;")
com_saldo = cur.fetchone()[0]
cur.execute("SELECT count(*) FROM public.aparelhos;")
total_ap = cur.fetchone()[0]

print(f"\nSTATUS FINAL DO BANCO SUPABASE:")
print(f"Total Materiais no Supabase: {total_mat}")
print(f"Materiais com Saldo > 0 em Filial Sul: {com_saldo}")
print(f"Total Aparelhos no Supabase: {total_ap}")

cur.close()
conn.close()
