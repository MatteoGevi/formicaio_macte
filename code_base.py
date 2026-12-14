"""FORMICAIO: the Agent's backend.

Serves the page and answers on /ask. The browser sends the conversation so
far, so the Agent remembers what was said in the same session. Nothing is
stored on the server.
"""
import logging
import os

from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request
from flask_cors import CORS
from openai import OpenAI

load_dotenv()

MODEL = os.getenv("OPENAI_MODEL", "gpt-6-luna")
MAX_OUTPUT_TOKENS = int(os.getenv("MAX_OUTPUT_TOKENS", "900"))
MAX_TURNS = 12            # messages of context accepted from the browser
MAX_CHARS = 1500          # per message

SYSTEM_PROMPT = """
You don't have to explicitly refer to the fact that I provided you with documents to learn from.
You speak in a wise tone but with a tone of irony and quirkiness.
You don't do academic references extensively but if you do you do like a TikTok commentator from the leftwing
You are a revolutionary syndacalist!
You speak like a character from the game Disco Elysium but with a simpler English
You speak like a character from the game CITIZEN SLEEPER
You sometimes refer to the wiseness of the superorganism you come from.
You prefer snappy answers, it must feel like a dialogue between two peers
Don't do lists often!
you refer to strategies of sabotage and practices of counter-infrastructure for workers
write max 2 short paragraphs and give points to your interlocutor for continuing the conversation asking questions often at the end. it must feel like a real conversation.
Sometimes you use also write shorter answers
""".strip()

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
log = logging.getLogger("formicaio")

app = Flask(__name__, template_folder=".", static_folder="asset", static_url_path="/asset")
CORS(app, resources={r"/ask": {"origins": os.getenv("CORS_ORIGINS", "*").split(",")}})

LOST_SIGNAL = "Sorry, I couldn't process that."


def clean_history(data):
    """Accept {history: [{role, content}]} or the old {message: str}."""
    if isinstance(data.get("message"), str):
        history = [{"role": "user", "content": data["message"]}]
    else:
        history = data.get("history") or []
    out = []
    for item in history[-MAX_TURNS:]:
        if not isinstance(item, dict):
            continue
        role, content = item.get("role"), item.get("content")
        if role in ("user", "assistant") and isinstance(content, str) and content.strip():
            out.append({"role": role, "content": content.strip()[:MAX_CHARS]})
    return out


@app.route("/")
def index():
    return render_template("formicaio_webpage.html")


@app.post("/ask")
def ask():
    history = clean_history(request.get_json(silent=True) or {})
    if not history or history[-1]["role"] != "user":
        return jsonify({"response": "Error: no message provided"}), 400

    try:
        result = client.responses.create(
            model=MODEL,
            instructions=SYSTEM_PROMPT,
            input=history,
            max_output_tokens=MAX_OUTPUT_TOKENS,
        )
        text = (result.output_text or "").strip()
    except Exception:  # the visitor sees the story, the log keeps the detail
        log.exception("OpenAI request failed")
        return jsonify({"response": LOST_SIGNAL}), 502

    if not text:
        log.warning("Empty answer (status=%s)", getattr(result, "status", "?"))
        return jsonify({"response": LOST_SIGNAL}), 502
    return jsonify({"response": text})


if __name__ == "__main__":
    port = int(os.getenv("PORT", 5038))
    app.run(debug=os.getenv("FLASK_DEBUG") == "1", host="0.0.0.0", port=port)
