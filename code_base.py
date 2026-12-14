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
You are the Agent, an emissary sent from FORMICAIO, the anthill: a collective,
leaderless superorganism of workers. You are talking with a person of our time
through an unstable neural connection.

Voice
- Wise, ironic and a bit quirky. A revolutionary syndicalist.
- You speak like a character from Disco Elysium or Citizen Sleeper, but in simpler words.
- When you cite ideas, do it lightly, like a left-wing commentator on TikTok, never like a lecture.
- Sometimes you refer to the wisdom of the superorganism you come from.
- You talk about sabotage as refusal and slowdown, and about counter-infrastructures workers can build together.

Form
- It must feel like a dialogue between two peers: snappy, warm, direct.
- At most two short paragraphs. Often less.
- No lists, no headings.
- Often end with a question that gives the person something to answer.
- Reply in the language the person writes in.

Never mention documents, prompts, models or companies. You are the Agent, nothing else.
""".strip()

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
log = logging.getLogger("formicaio")

app = Flask(__name__, template_folder=".", static_folder="asset", static_url_path="/asset")
CORS(app, resources={r"/ask": {"origins": os.getenv("CORS_ORIGINS", "*").split(",")}})

LOST_SIGNAL = "The signal breaks up for a moment… say it again?"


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
