"""
Extract Router - File-to-text extraction
Supported: PDF, PPTX, PPT, DOCX, DOC, TXT
"""

import io
import logging
from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel

logger = logging.getLogger(__name__)

router = APIRouter()

SUPPORTED_EXTENSIONS = {"pdf", "pptx", "ppt", "docx", "doc", "txt"}
MAX_FILE_SIZE = 20 * 1024 * 1024  # 20 MB


class ExtractResponse(BaseModel):
    success: bool
    text: str
    filename: str
    file_type: str
    char_count: int


@router.post("/extract", response_model=ExtractResponse)
async def extract_text_from_file(file: UploadFile = File(...)) -> ExtractResponse:
    """
    Extract plain text from an uploaded file.
    All extracted text is fed directly into the RoBERTa NER pipeline.
    """
    filename = file.filename or "unknown"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""

    if ext not in SUPPORTED_EXTENSIONS:
        raise HTTPException(
            status_code=415,
            detail=(
                f"Format non supporté: .{ext}. "
                "Formats acceptés: PDF, PPTX, PPT, DOCX, DOC, TXT"
            ),
        )

    content = await file.read()

    if len(content) > MAX_FILE_SIZE:
        mb = len(content) / 1024 / 1024
        raise HTTPException(
            status_code=413,
            detail=f"Fichier trop volumineux ({mb:.1f} Mo). Maximum: 20 Mo.",
        )

    try:
        if ext == "pdf":
            text = _extract_pdf(content)
        elif ext in ("pptx", "ppt"):
            text = _extract_pptx(content)
        elif ext in ("docx", "doc"):
            text = _extract_docx(content)
        else:
            text = content.decode("utf-8", errors="replace")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Extraction failed for {filename}: {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Échec de l'extraction: {str(e)}",
        )

    text = text.strip()
    if not text:
        raise HTTPException(
            status_code=422,
            detail=(
                "Aucun texte extractible dans ce fichier. "
                "Vérifiez que le fichier n'est pas scanné ou protégé par un mot de passe."
            ),
        )

    logger.info(f"Extracted {len(text)} chars from {filename} ({ext})")
    return ExtractResponse(
        success=True,
        text=text,
        filename=filename,
        file_type=ext,
        char_count=len(text),
    )


def _extract_pdf(content: bytes) -> str:
    import pdfplumber
    parts: list[str] = []
    with pdfplumber.open(io.BytesIO(content)) as pdf:
        for page in pdf.pages:
            page_text = page.extract_text()
            if page_text:
                parts.append(page_text)
    return "\n".join(parts)


def _extract_pptx(content: bytes) -> str:
    from pptx import Presentation
    prs = Presentation(io.BytesIO(content))
    parts: list[str] = []
    for slide in prs.slides:
        for shape in slide.shapes:
            if not shape.has_text_frame:
                continue
            for para in shape.text_frame.paragraphs:
                line = " ".join(run.text for run in para.runs if run.text.strip())
                if line.strip():
                    parts.append(line)
    return "\n".join(parts)


def _extract_docx(content: bytes) -> str:
    from docx import Document
    doc = Document(io.BytesIO(content))
    paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
    return "\n".join(paragraphs)
