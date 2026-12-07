"""Knowledge VenDe diuji memakai KnowledgeBase + Pipeline asli CS BuatinWeb, dengan LLM tiruan."""
import asyncio
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, "C:/Users/USER/Documents/project-pribadi/cs-buatinweb (1)/cs-buatinweb/ai-service")

from app.knowledge import KnowledgeBase  # noqa: E402
from app.pipeline import Pipeline  # noqa: E402

KB = KnowledgeBase(str(ROOT / "knowledge"))


class FakeLLM:
    last: list[dict] = []

    async def complete(self, messages, skip=None):
        self.last = messages
        return "Skin Booster DNA Salmon mulai Rp2.000.000.", "fake"


fake = FakeLLM()
pipe = Pipeline(kb=KB, llm=fake, decider=None, faq_threshold=82)
handle = lambda text: asyncio.run(pipe.handle(text, []))  # noqa: E731


def test_prompt_has_context_slot():
    assert "{context}" in KB.system_prompt


def test_faq_disabled_goes_to_llm():
    assert KB.faq == []
    assert KB.match_faq("jam buka") is None
    assert handle("jam buka").source == "llm:fake"


def test_context_has_prices():
    assert "Rp2.000.000" in KB.context_for("skin booster dna salmon")


def test_context_has_branch_address():
    assert "Mayjen Sungkono" in KB.context_for("cabang surabaya")


def test_iritasi_is_handoff():
    assert handle("muka saya iritasi setelah peeling").handoff


def test_dokter_question_not_handoff():
    assert not handle("konsultasi dokternya gratis kah?").handoff


def test_free_question_uses_llm_with_vende_prompt():
    out = handle("skin booster sakit nggak?")
    assert out.source == "llm:fake"
    assert "VenDe" in fake.last[0]["content"]


def test_pregnancy_safety_question_is_handoff():
    assert handle("apakah produk aman untuk ibu hamil").handoff


def test_sensitive_skin_question_uses_llm():
    assert handle("produk aman untuk kulit sensitif?").source == "llm:fake"


def test_all_docs_fit_in_context():
    assert len(KB.docs) <= 3
    ctx = KB.context_for("harga skin booster")
    assert "dr. Vera" in ctx and "Rp2.000.000" in ctx and "Sunscreen" in ctx

def test_booking_is_by_button_not_by_typing():
    assert "tombol Booking" in KB.system_prompt


def test_prompt_keeps_refusal_phrase_the_server_detects():
    # router.REFUSAL_PHRASES mendeteksi "belum punya informasi"; singkatan di kalimat ini mematikan tombol admin
    assert "belum punya informasinya" in KB.system_prompt


def test_prompt_sets_casual_cs_style():
    p = KB.system_prompt
    assert "singkatan" in p and "markdown" in p.lower()

