"""
OmniRoute: Roteador Inteligente de LLMs para Logística & Estoque.
Gerencia provedores (OpenRouter, DeepSeek), modelos gratuitos e fallback automático.
"""
import os
import json
import logging
from pathlib import Path
from typing import List, Dict, Any, Optional
import httpx
from dotenv import load_dotenv

load_dotenv()
logger = logging.getLogger("OmniRoute")

CONFIG_FILE = Path(__file__).parent / "config.json"

class OmniRouter:
    def __init__(self, config_path: Optional[Path] = None):
        path = config_path or CONFIG_FILE
        if path.exists():
            with open(path, "r", encoding="utf-8") as f:
                self.config = json.load(f)
        else:
            self.config = {}

        self.active_provider_name = self.config.get("active_provider", "openrouter")
        self.settings = self.config.get("router_settings", {})

    def get_provider_details(self, provider_name: str) -> Dict[str, Any]:
        providers = self.config.get("providers", {})
        return providers.get(provider_name, {})

    def chat_completion(
        self,
        messages: List[Dict[str, Any]],
        tools: Optional[List[Dict[str, Any]]] = None,
        model: Optional[str] = None,
        temperature: Optional[float] = None
    ) -> Dict[str, Any]:
        """
        Envia mensagem para o provedor ativo com tentativa automática de fallback.
        """
        provider = self.get_provider_details(self.active_provider_name)
        base_url = provider.get("base_url")
        api_key_env = provider.get("api_key_env")
        api_key = os.getenv(api_key_env, "")

        if not api_key:
            # Tenta verificar se tem DeepSeek configurada se OpenRouter faltar
            if self.active_provider_name == "openrouter" and os.getenv("DEEPSEEK_API_KEY"):
                self.active_provider_name = "deepseek"
                provider = self.get_provider_details("deepseek")
                base_url = provider.get("base_url")
                api_key = os.getenv("DEEPSEEK_API_KEY", "")

        candidates = []
        if model:
            candidates.append(model)
        default_m = provider.get("default_model")
        if default_m and default_m not in candidates:
            candidates.append(default_m)
        fallbacks = provider.get("fallback_models", [])
        for fb in fallbacks:
            if fb not in candidates:
                candidates.append(fb)

        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://github.com/logicore-air/mvp-logistica",
            "X-Title": "MVP Logistica Almoxarifado"
        }

        last_error = None
        for candidate_model in candidates:
            payload = {
                "model": candidate_model,
                "messages": messages,
                "temperature": temperature if temperature is not None else self.settings.get("temperature", 0.2),
                "max_tokens": self.settings.get("max_tokens", 2048)
            }
            if tools:
                payload["tools"] = tools
                payload["tool_choice"] = "auto"

            try:
                endpoint = f"{base_url.rstrip('/')}/chat/completions"
                with httpx.Client(timeout=self.settings.get("timeout_seconds", 30)) as client:
                    response = client.post(endpoint, headers=headers, json=payload)
                    if response.status_code == 200:
                        return response.json()
                    else:
                        last_error = f"Status {response.status_code}: {response.text}"
                        logger.warning(f"⚠️ Modelo {candidate_model} retornou status {response.status_code}. Tentando próximo candidato...")
                        continue
            except Exception as e:
                last_error = str(e)
                continue

        raise RuntimeError(f"OmniRoute falhou ao obter resposta dos modelos {candidates}. Último erro: {last_error}")

if __name__ == "__main__":
    router = OmniRouter()
    print(f"OmniRoute inicializado. Provedor ativo: {router.active_provider_name}")
