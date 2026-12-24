# -*- coding: utf-8 -*-
"""
Gerenciador de Missões de Conversa Ativa - Hermes Agent
Permite ao Hermes conduzir conversas e negociações 24/7 com fornecedores,
clínicas e prestadores de serviços no WhatsApp por solicitação do Tony Costa.
"""

import os
import re
import json
import logging
from pathlib import Path
from datetime import datetime
from typing import Dict, Any, List, Optional

logger = logging.getLogger("HermesMissions")

# Locais de dados (sincronizados entre Hermes e MVP logistica)
CURRENT_FILE = Path(__file__).resolve()
base_parent = None
for p in CURRENT_FILE.parents:
    if (p / "Hermes").exists() and (p / "MVP logistica").exists():
        base_parent = p
        break

if base_parent:
    ROOT_HERMES = base_parent / "Hermes"
    ROOT_MVP = base_parent / "MVP logistica"
else:
    ROOT_MVP = Path(__file__).resolve().parent.parent.parent
    ROOT_HERMES = ROOT_MVP.parent / "Hermes"

HERMES_DATA_DIR = ROOT_HERMES / "data"
MVP_DATA_DIR = ROOT_MVP / "data"

HERMES_DATA_DIR.mkdir(parents=True, exist_ok=True)
MVP_DATA_DIR.mkdir(parents=True, exist_ok=True)

MISSOES_FILE_HERMES = HERMES_DATA_DIR / "missoes_ativas.json"
MISSOES_FILE_MVP = MVP_DATA_DIR / "missoes_ativas.json"

def normalizar_numero(numero: str) -> str:
    """Extrai apenas dígitos e remove sufixos de JID do WhatsApp"""
    if not numero:
        return ""
    limpo = re.sub(r"\D", "", str(numero).split("@")[0])
    if len(limpo) > 11 and limpo.startswith("55"):
        return limpo[2:]
    return limpo

def carregar_missoes() -> List[Dict[str, Any]]:
    """Carrega lista de missões do arquivo JSON"""
    target = MISSOES_FILE_HERMES if MISSOES_FILE_HERMES.exists() else MISSOES_FILE_MVP
    if not target.exists():
        return []
    try:
        with open(target, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        logger.error(f"Erro ao ler missões ativas: {e}")
        return []

def salvar_missoes(missoes: List[Dict[str, Any]]):
    """Salva missões nos dois diretórios para garantir sincronia perfeita"""
    conteudo = json.dumps(missoes, indent=2, ensure_ascii=False)
    for p in (MISSOES_FILE_HERMES, MISSOES_FILE_MVP):
        try:
            with open(p, "w", encoding="utf-8") as f:
                f.write(conteudo)
        except Exception as e:
            logger.error(f"Erro ao salvar missões em {p}: {e}")

def criar_missao(
    contato_numero: str,
    contato_nome: str,
    tipo: str,
    objetivo: str,
    mensagem_inicial: str = ""
) -> Dict[str, Any]:
    """
    Cria uma nova Missão Ativa para acompanhamento contínuo de conversa no WhatsApp.
    Tipos comuns: 'agendamento_consulta', 'negociacao_fornecedor', 'cotacao_pecas', 'exame_medico'
    """
    missoes = carregar_missoes()
    num_limpo = normalizar_numero(contato_numero)
    missao_id = f"missao_{num_limpo}_{datetime.now().strftime('%Y%m%d_%H%M%S')}"

    # Se já existir uma missão aberta para este mesmo número, arquiva a anterior
    for m in missoes:
        if normalizar_numero(m.get("contato_numero", "")) == num_limpo and m.get("status") in ("ativa", "aguardando_aprovacao_tony"):
            m["status"] = "substituida"
            m["ultima_atualizacao"] = datetime.now().strftime("%d/%m/%Y %H:%M:%S")

    agora = datetime.now().strftime("%d/%m/%Y %H:%M:%S")
    nova_missao = {
        "id": missao_id,
        "contato_numero": contato_numero,
        "contato_numero_limpo": num_limpo,
        "contato_nome": contato_nome or contato_numero,
        "tipo": tipo or "geral",
        "objetivo": objetivo,
        "status": "ativa",
        "criada_em": agora,
        "ultima_atualizacao": agora,
        "historico_mensagens": []
    }

    if mensagem_inicial:
        nova_missao["historico_mensagens"].append({
            "de": "hermes",
            "texto": mensagem_inicial,
            "horario": agora
        })

    missoes.append(nova_missao)
    salvar_missoes(missoes)
    logger.info(f"🚀 [MISSÃO CRIADA] {missao_id} para {contato_nome} ({contato_numero}) - Objetivo: {objetivo}")
    return nova_missao

def buscar_missao_ativa_por_contato(contato_identificador: str) -> Optional[Dict[str, Any]]:
    """
    Busca se há uma missão ativa aberta para determinado número ou nome de contato.
    Suporta variações de 9 dígitos e comparação por DDD.
    """
    missoes = carregar_missoes()
    num_busca = normalizar_numero(contato_identificador)

    for m in missoes:
        if m.get("status") not in ("ativa", "aguardando_aprovacao_tony"):
            continue

        m_num = normalizar_numero(m.get("contato_numero", ""))
        
        # 1. Comparação numérica exata
        if num_busca and m_num:
            if num_busca == m_num:
                return m
            # Tolerância para 9 dígitos extra (ex: 4899998888 vs 48999998888)
            if len(num_busca) in (10, 11) and len(m_num) in (10, 11):
                if num_busca[:2] == m_num[:2] and num_busca[-8:] == m_num[-8:]:
                    return m

        # 2. Comparação por nome aproximado
        m_nome = m.get("contato_nome", "").lower()
        id_lower = str(contato_identificador).lower()
        if len(id_lower) >= 3 and (id_lower in m_nome or m_nome in id_lower):
            return m

    return None

def registrar_mensagem_missao(missao_id: str, de: str, texto: str):
    """Adiciona uma mensagem enviada ou recebida ao histórico da missão"""
    missoes = carregar_missoes()
    agora = datetime.now().strftime("%d/%m/%Y %H:%M:%S")

    for m in missoes:
        if m.get("id") == missao_id or m.get("contato_numero_limpo") == normalizar_numero(missao_id):
            m.setdefault("historico_mensagens", []).append({
                "de": de,
                "texto": texto,
                "horario": agora
            })
            m["ultima_atualizacao"] = agora
            salvar_missoes(missoes)
            return

def atualizar_status_missao(missao_id_ou_contato: str, novo_status: str, motivo: str = "") -> bool:
    """Atualiza o status de uma missão ('ativa', 'aguardando_aprovacao_tony', 'concluida', 'cancelada')"""
    missoes = carregar_missoes()
    alvo_norm = normalizar_numero(missao_id_ou_contato)
    agora = datetime.now().strftime("%d/%m/%Y %H:%M:%S")
    atualizou = False

    for m in missoes:
        if m.get("id") == missao_id_ou_contato or (alvo_norm and m.get("contato_numero_limpo") == alvo_norm):
            m["status"] = novo_status
            m["ultima_atualizacao"] = agora
            if motivo:
                m["motivo_encerramento"] = motivo
            atualizou = True

    if atualizou:
        salvar_missoes(missoes)
    return atualizou

def listar_missoes(apenas_ativas: bool = True) -> List[Dict[str, Any]]:
    """Retorna a lista de missões cadastradas"""
    missoes = carregar_missoes()
    if apenas_ativas:
        return [m for m in missoes if m.get("status") in ("ativa", "aguardando_aprovacao_tony")]
    return missoes
