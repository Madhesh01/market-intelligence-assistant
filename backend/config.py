import os
from openai import AsyncOpenAI
from dotenv import load_dotenv

load_dotenv()

LLM_BASE_URL = os.environ["LLM_BASE_URL"]
LLM_API_KEY = os.environ["LLM_API_KEY"]
SUMMARIZER_MODEL = os.environ["SUMMARIZER_MODEL"]
JUDGE_MODEL = os.environ["JUDGE_MODEL"]
DATABASE_URL = os.environ["DATABASE_URL"]

# Single OpenAI-compatible client — works with Ollama and OpenRouter unchanged
llm_client = AsyncOpenAI(
    base_url=LLM_BASE_URL,
    api_key=LLM_API_KEY,
)
