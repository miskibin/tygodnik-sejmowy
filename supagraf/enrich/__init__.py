# DeepSeek V4.1 Flash handles text and vision at the same rates.
# Roles remain configurable; Pro routing is explicit opt-in only.
import logging
import os

# Names DeepSeek replaced with a newer model. Deployed .env files outlive
# releases: a leftover pin kept print analysis on the old model for months.
RETIRED_MODELS = {
    "deepseek-chat": "deepseek-flash",
    "deepseek-v4-flash": "deepseek-flash",
    "deepseek-v4-flash-vision-exp": "deepseek-flash",
}


def current_model(name: str) -> str:
    """Resolve a retired model id to its successor; other ids pass through."""
    successor = RETIRED_MODELS.get(name)
    if successor is None:
        return name
    logging.getLogger(__name__).warning("model %s is retired, using %s", name, successor)
    return successor


DEFAULT_LLM_BACKEND = os.environ.get("SUPAGRAF_LLM_BACKEND", "deepseek")

LLM_MODELS = {
    "pro": current_model(os.environ.get("SUPAGRAF_LLM_MODEL_PRO", "deepseek-v4-pro")),
    "flash": current_model(os.environ.get("SUPAGRAF_LLM_MODEL_FLASH", "deepseek-flash")),
    "vision": current_model(os.environ.get("SUPAGRAF_LLM_MODEL_VISION", "deepseek-flash")),
}

# "single" (default): every print goes to LLM_MODELS["vision"].
# "pro_flash": legacy router — substantive bills to pro, procedural to flash.
LLM_ROUTING = os.environ.get("SUPAGRAF_LLM_ROUTING", "single").lower()

DEFAULT_LLM_MODEL = current_model(os.environ.get("SUPAGRAF_LLM_MODEL", LLM_MODELS["vision"]))
