"""
API & Servidor de Estoque - MVP Logística
Endpoints REST rápidos para o App Mobile e integração de ferramentas MCP.
"""
import os
import json
import logging
import asyncio
from pathlib import Path
from typing import List, Dict, Any, Optional

import uvicorn
from starlette.applications import Starlette
from starlette.responses import JSONResponse, FileResponse
from starlette.routing import Route
from starlette.middleware import Middleware
from starlette.middleware.cors import CORSMiddleware
from starlette.requests import Request

from mcp_server.tools.gerar_etiquetas_pdf import gerar_pdf_etiquetas, carregar_catalogo, OUTPUT_DEFAULT

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("EstoqueAPI")

ROOT_DIR = Path(__file__).parent.parent
CATALOG_PATH = ROOT_DIR / "data" / "materiaisCatalog.json"

# Cache em memória do catálogo para buscas instantâneas (<1ms)
CATALOGO_CACHE: List[Dict[str, Any]] = []

def get_catalogo() -> List[Dict[str, Any]]:
    global CATALOGO_CACHE
    if not CATALOGO_CACHE:
        try:
            with open(CATALOG_PATH, "r", encoding="utf-8-sig") as f:
                CATALOGO_CACHE = json.load(f)
            logger.info(f"Catalogo carregado: {len(CATALOGO_CACHE)} itens.")
        except Exception as e:
            logger.error(f"Erro ao carregar catalogo: {e}")
            CATALOGO_CACHE = []
    return CATALOGO_CACHE

async def index(request: Request):
    catalogo = get_catalogo()
    return JSONResponse({
        "status": "online",
        "sistema": "MVP Logistica - API Almoxarifado & Estoque",
        "total_itens_catalogo": len(catalogo),
        "rotas": [
            "/api/produtos?busca=...&limite=50",
            "/api/produtos/{codigo}",
            "/api/etiquetas/gerar (POST)",
            "/api/etiquetas/download",
            "/api/tecnicos"
        ]
    })

APARELHOS_PATH = ROOT_DIR / "app" / "src" / "data" / "aparelhosCatalog.json"
DIVERGENCIAS_PATH = ROOT_DIR / "app" / "src" / "data" / "divergencias.json"

APARELHOS_CACHE: List[Dict[str, Any]] = []

def get_aparelhos() -> List[Dict[str, Any]]:
    global APARELHOS_CACHE
    if not APARELHOS_CACHE:
        try:
            if APARELHOS_PATH.exists():
                with open(APARELHOS_PATH, "r", encoding="utf-8") as f:
                    APARELHOS_CACHE = json.load(f)
                logger.info(f"Catalogo de aparelhos carregado: {len(APARELHOS_CACHE)} itens.")
        except Exception as e:
            logger.error(f"Erro ao carregar aparelhos: {e}")
            APARELHOS_CACHE = []
    return APARELHOS_CACHE

def carregar_divergencias() -> List[Dict[str, Any]]:
    if DIVERGENCIAS_PATH.exists():
        try:
            with open(DIVERGENCIAS_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return []
    return []

def salvar_divergencias(lista: List[Dict[str, Any]]):
    DIVERGENCIAS_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(DIVERGENCIAS_PATH, "w", encoding="utf-8") as f:
        json.dump(lista, f, ensure_ascii=False, indent=2)

async def listar_produtos(request: Request):
    """Busca produtos por código, EAN ou parte do nome com suporte a filtro de saldo"""
    busca = request.query_params.get("busca", "").strip().lower()
    apenas_saldo = request.query_params.get("apenas_saldo", "false").lower() == "true"
    
    try:
        limite = int(request.query_params.get("limite", 100))
    except ValueError:
        limite = 100

    catalogo = get_catalogo()
    resultados = []

    for item in catalogo:
        saldo = float(item.get("saldo_bimer", 0))
        if apenas_saldo and saldo <= 0:
            continue

        if not busca:
            resultados.append(item)
            if len(resultados) >= limite:
                break
            continue

        cod = str(item.get("codigo", "")).lower()
        nome = str(item.get("nome", "")).lower()
        ean = str(item.get("ean", "")).lower()

        if busca in cod or busca in nome or (ean and busca in ean):
            resultados.append(item)
            if len(resultados) >= limite:
                break

    return JSONResponse({
        "termo_busca": busca,
        "apenas_saldo": apenas_saldo,
        "total_encontrados": len(resultados),
        "produtos": resultados
    })

async def listar_aparelhos(request: Request):
    """Busca modelos e estoques de aparelhos (CIS)"""
    busca = request.query_params.get("busca", "").strip().lower()
    apenas_filial_sul = request.query_params.get("filial_sul", "false").lower() == "true"
    
    try:
        limite = int(request.query_params.get("limite", 100))
    except ValueError:
        limite = 100

    aparelhos = get_aparelhos()
    resultados = []

    for ap in aparelhos:
        if apenas_filial_sul and not ap.get("is_filial_sul", False):
            continue

        if not busca:
            resultados.append(ap)
            if len(resultados) >= limite:
                break
            continue

        mat = str(ap.get("material_modelo", "")).lower()
        tipo = str(ap.get("tipo", "")).lower()
        est = str(ap.get("estoque", "")).lower()
        etiq = str(ap.get("etiqueta", "")).lower()
        ser = str(ap.get("numero_serie", "")).lower()
        loc = str(ap.get("localizacao", "")).lower()
        cod = str(ap.get("codigo_aparelho", "")).lower()

        if busca in mat or busca in tipo or busca in est or busca in etiq or busca in ser or busca in loc or busca in cod:
            resultados.append(ap)
            if len(resultados) >= limite:
                break

    return JSONResponse({
        "termo_busca": busca,
        "apenas_filial_sul": apenas_filial_sul,
        "total_encontrados": len(resultados),
        "aparelhos": resultados
    })

async def obter_produto(request: Request):
    """Busca produto exato por código Bimer ou EAN"""
    codigo = request.path_params["codigo"].strip().lower()
    catalogo = get_catalogo()

    for item in catalogo:
        cod = str(item.get("codigo", "")).strip().lower()
        ean = str(item.get("ean", "")).strip().lower()
        if cod == codigo or (ean and ean == codigo):
            return JSONResponse({"encontrado": True, "produto": item})

    return JSONResponse({"encontrado": False, "mensagem": f"Item {codigo} nao encontrado"}, status_code=404)

async def listar_tecnicos(request: Request):
    """Retorna lista de técnicos cadastrados e autorizados"""
    try:
        from agent.whatsapp.whatsapp_service import carregar_whitelist
        tecnicos = carregar_whitelist()
        return JSONResponse({"total": len(tecnicos), "tecnicos": tecnicos})
    except Exception as e:
        logger.error(f"Erro ao carregar tecnicos: {e}")
        return JSONResponse({"total": 0, "tecnicos": []})

async def obter_divergencias(request: Request):
    """Retorna lista de divergências registradas no galpão"""
    divs = carregar_divergencias()
    return JSONResponse({"total": len(divs), "divergencias": divs})

async def registrar_divergencia(request: Request):
    """Registra uma nova divergência (ex: físico em Filial Sul mas cadastrado em Filial Litoral)"""
    try:
        dados = await request.json()
    except Exception:
        return JSONResponse({"erro": "JSON inválido"}, status_code=400)

    divs = carregar_divergencias()
    novo_id = len(divs) + 1
    dados["id"] = novo_id
    import datetime
    dados["data_hora"] = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    divs.insert(0, dados)
    salvar_divergencias(divs)

    return JSONResponse({"sucesso": True, "divergencia": dados})

async def gerar_etiquetas_endpoint(request: Request):
    """Gera PDF de etiquetas sob demanda"""
    try:
        dados = await request.json()
    except Exception:
        dados = {}

    limite = dados.get("limite", 24)
    codigos = dados.get("codigos", [])

    catalogo = get_catalogo()
    if codigos:
        codigos_set = set(str(c).strip() for c in codigos)
        itens = [it for it in catalogo if str(it.get("codigo", "")).strip() in codigos_set]
    else:
        itens = [it for it in catalogo if it.get("codigo")][:limite]

    pdf_path = gerar_pdf_etiquetas(itens=itens, limite=len(itens))
    return JSONResponse({
        "sucesso": True,
        "total_etiquetas": len(itens),
        "arquivo": str(pdf_path.name),
        "download_url": "/api/etiquetas/download"
    })

async def download_etiquetas(request: Request):
    """Baixa o PDF de etiquetas específico ou o mais recente"""
    arquivo_nome = request.query_params.get("arquivo", "").strip()
    templates_dir = ROOT_DIR / "templates"

    if arquivo_nome:
        alvo = templates_dir / Path(arquivo_nome).name
        if alvo.exists():
            return FileResponse(
                path=str(alvo),
                media_type="application/pdf",
                filename=alvo.name
            )

    # Se não informou ou não achou, busca o mais recente na pasta templates
    pdfs = list(templates_dir.glob("*.pdf"))
    if not pdfs:
        return JSONResponse({"erro": "Nenhum arquivo de etiquetas gerado ainda."}, status_code=404)

    mais_recente = max(pdfs, key=lambda p: p.stat().st_mtime)
    return FileResponse(
        path=str(mais_recente),
        media_type="application/pdf",
        filename=mais_recente.name
    )

# Singleton do Hermes Agent na API
_hermes_agent = None

def get_hermes_agent():
    global _hermes_agent
    if _hermes_agent is None:
        try:
            from agent.hermes.agent import HermesAgent
            _hermes_agent = HermesAgent()
            logger.info("Hermes Agent carregado com sucesso na API.")
        except Exception as e:
            logger.error(f"Erro ao inicializar Hermes Agent: {e}")
    return _hermes_agent

async def hermes_status_endpoint(request: Request):
    """Retorna status do Hermes Agent e conexões do Composio"""
    agent = get_hermes_agent()
    if not agent:
        return JSONResponse({"status": "offline", "erro": "Hermes indisponível"}, status_code=500)

    conexoes = {}
    try:
        from agent.hermes.composio_client import composio_client
        conexoes = composio_client.status_conexoes()
    except Exception:
        pass

    return JSONResponse({
        "status": "online",
        "nome": "Hermes Agent",
        "ferramentas_ativas": len(agent.tools),
        "conexoes": conexoes
    })

CHAT_HISTORY_FILE = ROOT_DIR / "data" / "hermes_conversas.json"

def salvar_conversa_historico(usuario_msg: str, bot_resposta: str):
    try:
        CHAT_HISTORY_FILE.parent.mkdir(parents=True, exist_ok=True)
        historico = []
        if CHAT_HISTORY_FILE.exists():
            try:
                with open(CHAT_HISTORY_FILE, "r", encoding="utf-8") as f:
                    historico = json.load(f)
            except Exception:
                historico = []
        
        import datetime
        historico.append({
            "data_hora": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "usuario": usuario_msg,
            "hermes": bot_resposta
        })
        historico = historico[-100:]
        with open(CHAT_HISTORY_FILE, "w", encoding="utf-8") as f:
            json.dump(historico, f, ensure_ascii=False, indent=2)
    except Exception as e:
        logger.error(f"Erro ao salvar historico de conversa: {e}")

async def hermes_historico_endpoint(request: Request):
    """Retorna as conversas recentes do Hermes gravadas em disco"""
    if CHAT_HISTORY_FILE.exists():
        try:
            with open(CHAT_HISTORY_FILE, "r", encoding="utf-8") as f:
                return JSONResponse({"historico": json.load(f)})
        except Exception:
            pass
    return JSONResponse({"historico": []})

async def hermes_chat_endpoint(request: Request):
    """Recebe mensagem do frontend e executa o HermesAgent com Tool Calling completo"""
    try:
        dados = await request.json()
    except Exception:
        return JSONResponse({"erro": "JSON inválido"}, status_code=400)

    mensagem = dados.get("mensagem", "").strip()
    if not mensagem:
        return JSONResponse({"erro": "Mensagem não informada"}, status_code=400)

    agent = get_hermes_agent()
    if not agent:
        return JSONResponse({"erro": "Hermes Agent indisponível no servidor"}, status_code=503)

    try:
        resposta = agent.send_message(mensagem)
        salvar_conversa_historico(mensagem, resposta)
        return JSONResponse({
            "sucesso": True,
            "resposta": resposta
        })
    except Exception as e:
        logger.error(f"Erro no processamento do Hermes: {e}")
        return JSONResponse({"erro": f"Falha na IA: {str(e)}"}, status_code=500)

async def whatsapp_webhook(request: Request):
    """Recebe mensagens e áudios do WhatsApp (Baileys Gateway ou Evolution API)"""
    try:
        payload = await request.json()
    except Exception:
        return JSONResponse({"erro": "Payload JSON inválido"}, status_code=400)

    from agent.whatsapp.whatsapp_service import processar_mensagem_whatsapp
    # Processa em thread assíncrona para liberar o webhook imediatamente
    asyncio.create_task(asyncio.to_thread(processar_mensagem_whatsapp, payload))
    return JSONResponse({"status": "recebido", "sucesso": True})

async def whatsapp_status_endpoint(request: Request):
    """Consulta saúde do Gateway WhatsApp e Whitelist de técnicos"""
    from agent.whatsapp.whatsapp_service import verificar_status_gateway, carregar_whitelist
    status_gw = verificar_status_gateway()
    whitelist = carregar_whitelist()
    return JSONResponse({
        "status": "online",
        "gateway": status_gw,
        "total_tecnicos_cadastrados": len(whitelist)
    })

async def whatsapp_tecnicos_endpoint(request: Request):
    """Lista técnicos autorizados a enviar pedidos via WhatsApp"""
    from agent.whatsapp.whatsapp_service import carregar_whitelist
    whitelist = carregar_whitelist()
    return JSONResponse({
        "total": len(whitelist),
        "tecnicos": whitelist
    })

routes = [
    Route("/", endpoint=index, methods=["GET"]),
    Route("/api/produtos", endpoint=listar_produtos, methods=["GET"]),
    Route("/api/produtos/{codigo}", endpoint=obter_produto, methods=["GET"]),
    Route("/api/aparelhos", endpoint=listar_aparelhos, methods=["GET"]),
    Route("/api/divergencias", endpoint=obter_divergencias, methods=["GET"]),
    Route("/api/divergencias", endpoint=registrar_divergencia, methods=["POST"]),
    Route("/api/tecnicos", endpoint=listar_tecnicos, methods=["GET"]),
    Route("/api/etiquetas/gerar", endpoint=gerar_etiquetas_endpoint, methods=["POST"]),
    Route("/api/etiquetas/download", endpoint=download_etiquetas, methods=["GET"]),
    Route("/api/hermes/status", endpoint=hermes_status_endpoint, methods=["GET"]),
    Route("/api/hermes/chat", endpoint=hermes_chat_endpoint, methods=["POST"]),
    Route("/api/hermes/historico", endpoint=hermes_historico_endpoint, methods=["GET"]),
    Route("/api/webhook/whatsapp", endpoint=whatsapp_webhook, methods=["POST"]),
    Route("/api/whatsapp/status", endpoint=whatsapp_status_endpoint, methods=["GET"]),
    Route("/api/whatsapp/tecnicos", endpoint=whatsapp_tecnicos_endpoint, methods=["GET"]),
]

middleware = [
    Middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )
]

app = Starlette(routes=routes, middleware=middleware)

def start():
    print("==================================================")
    print("[API] SERVIDOR API DE ESTOQUE - MVP LOGISTICA")
    print("Iniciando em: http://127.0.0.1:8000")
    print("Pressione CTRL+C para encerrar")
    print("==================================================")
    uvicorn.run(app, host="127.0.0.1", port=8000, log_level="info")

if __name__ == "__main__":
    start()
