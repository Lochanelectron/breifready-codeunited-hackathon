"""Manual integration test; no personal data, no privileged credentials in CI."""
import io
import json
import re
import subprocess
import tempfile
from pathlib import Path
import os
import struct
import time
import urllib.error
import urllib.request
import zlib

API = "https://briefready-api-eta.vercel.app"
SUPABASE = "https://uzyagtiblwigcgkjcsdp.supabase.co"
# Supabase publishable key is intentionally public, not the service role key.
PUBLIC_KEY = "sb_publishable_MSoq2_CtO1YZajPn9ZxrJA_YyJLEApf"

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

opener = urllib.request.build_opener(NoRedirect())

def request(url, label, *, data=None, headers=None, expected=200):
    req = urllib.request.Request(url, data=data, headers=headers or {})
    try:
        with opener.open(req, timeout=100) as r:
            status, raw = r.status, r.read()
    except urllib.error.HTTPError as e:
        # Never log response bodies, which may contain private data or tokens.
        status, raw = e.code, e.read()
    if status != expected:
        raise SystemExit(f"{label}: HTTP {status}; expected {expected}")
    print(f"{label}: HTTP {status}", flush=True)
    return json.loads(raw) if raw else None

def json_post(url, label, payload, headers=None, expected=200):
    return request(url,label,data=json.dumps(payload).encode(),
                   headers={"Content-Type":"application/json",**(headers or {})},
                   expected=expected)

def synthetic_png():
    def chunk(kind, data):
        return (struct.pack(">I",len(data))+kind+data+
                struct.pack(">I",zlib.crc32(kind+data)&0xffffffff))
    # 64x64 image: red left half, blue right half.
    pixels=(b"\0"+b"\xff\0\0"*32+b"\0\0\xff"*32)*64
    return (b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",64,64,8,2,0,0,0))
            +chunk(b"IDAT",zlib.compress(pixels))+chunk(b"IEND",b""))

def upload_image(auth):
    boundary="BriefReadySyntheticBoundary"
    raw=(f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"colors.png\"\r\n"
         "Content-Type: image/png\r\n\r\n").encode()+synthetic_png()+f"\r\n--{boundary}--\r\n".encode()
    return request(API+"/api/v1/attachments/extract","Vision",data=raw,
        headers={**auth,"Content-Type":"multipart/form-data; boundary="+boundary})

def upload(auth, label, filename, mime, raw, speech=False, consent=True):
    boundary="BriefReadySyntheticUploadBoundary"
    body=(f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n"
          f"Content-Type: {mime}\r\n\r\n").encode()+raw+b"\r\n"
    if speech:
        body+=(f"--{boundary}\r\nContent-Disposition: form-data; name=\"consent\"\r\n\r\n"
               +str(consent).lower()+"\r\n").encode()
    body+=f"--{boundary}--\r\n".encode()
    endpoint="/api/v1/speech/transcribe" if speech else "/api/v1/attachments/extract"
    return request(API+endpoint,label,data=body,headers={**auth,
        "Content-Type":"multipart/form-data; boundary="+boundary},
        expected=400 if speech and not consent else 200)

def synthetic_pdf():
    stream=b"BT /F1 12 Tf 50 700 Td (Deliver two posters.) Tj ET"
    objects=[
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length "+str(len(stream)).encode()+b" >>\nstream\n"+stream+b"\nendstream"]
    pdf=b"%PDF-1.4\n"
    offsets=[0]
    for i,obj in enumerate(objects,1):
        offsets.append(len(pdf))
        pdf+=f"{i} 0 obj\n".encode()+obj+b"\nendobj\n"
    xref=len(pdf)
    pdf+=f"xref\n0 {len(offsets)}\n0000000000 65535 f \n".encode()
    for offset in offsets[1:]:
        pdf+=f"{offset:010d} 00000 n \n".encode()
    pdf+=f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return pdf

def check_sources(result, text, answers=()):
    if not result.get("brief") or not result.get("requirements"):
        raise SystemExit("Expected structured brief and requirements")
    for r in result["requirements"]:
        if r["status"] in ("confirmed","unclear"):
            sources=[text] if r["source"]=="request" else list(answers) if r["source"]=="answer" else []
            if not r["quote"] or not any(r["quote"] in s for s in sources):
                raise SystemExit("Invalid verbatim source evidence")

def extended_suite(suite, auth, text):
    if suite=="clarification":
        data={"request":text,"answers":[{"question":"What is the exact deadline?",
                "answer":"15 February 2027"}],"preferences":{"friendly":True}}
        json_post(API+"/api/v1/briefs/refine","Unapproved refinement blocked",data,auth,expected=400)
        data["consent_to_update"]=True
        result=json_post(API+"/api/v1/briefs/refine","Approved refinement",data,auth)
        check_sources(result,text,["15 February 2027"])
        if not any(r["status"]=="confirmed" and r["source"]=="answer" and r["quote"] in "15 February 2027" and r["quote"] for r in result["requirements"]):
            raise SystemExit("Approved deadline evidence missing")
        if not result.get("mascot_message"):
            raise SystemExit("Friendly-mode response missing")
        print("Consent gate, approved-answer evidence and mascot response verified.")
    elif suite=="round3_integrity":
        source="Build a mobile-friendly bakery website. Budget INR 15000. Budget INR 25000. Do not include online payments."
        first=json_post(API+"/api/v1/briefs/analyze","Round 3 conflicting budget",
                        {"request":source},auth)
        check_sources(first,source)
        issue=next((i for i in first.get("integrity_issues",[]) if i["field"]=="budget (INR)"),None)
        if not issue or "Use INR 15000" not in issue["choices"] or first.get("readiness",{}).get("state")!="needs_decisions":
            raise SystemExit("Expected explicit competing budgets and essential readiness")
        if not any(q["question"]==issue["question"] and q["priority"]=="high" and q["field_type"]=="choice" for q in first["questions"]):
            raise SystemExit("Expected essential conflict selection")
        print("Synthetic conflicting brief:",json.dumps(first,ensure_ascii=True),flush=True)
        time.sleep(61)
        selection="Use INR 15000"
        second=json_post(API+"/api/v1/briefs/refine","Round 3 approved selection",
            {"request":source,"answers":[{"question":issue["question"],"answer":selection}],"consent_to_update":True},auth)
        check_sources(second,source,[selection])
        if any(i["field"]=="budget (INR)" for i in second.get("integrity_issues",[])) or not any(r["status"]=="confirmed" and r["source"]=="answer" and r["quote"]==selection for r in second["requirements"]):
            raise SystemExit("Expected resolved budget with approved answer evidence")
        print("Synthetic resolved brief:",json.dumps(second,ensure_ascii=True),flush=True)
        print("Conflict detection and approved resolution checks passed. Review scope, exclusions and wording manually.")
    elif suite=="round3_context":
        source="Design a portable water-filter prototype that lasts 100 years. Deliver a working prototype, not a slide deck."
        result=json_post(API+"/api/v1/briefs/analyze","Round 3 domain-aware clarification",{"request":source},auth)
        check_sources(result,source)
        readiness=result.get("readiness") or {}
        if readiness.get("state")!="needs_decisions" or not readiness.get("essential_open"):
            raise SystemExit("Expected essential decisions before sharing an ambitious prototype")
        print("Synthetic prototype brief:",json.dumps(result,ensure_ascii=True),flush=True)
        print("Readiness shape passed. Human reviewer must assess feasibility, validation questions and preservation of the exclusion.")
    elif suite=="humanize":
        result=json_post(API+"/api/v1/rewrite","Humanization",
            {"text":"The implementation shall deliver 3 pages. Do not include payment processing.",
             "action":"humanize","word_limit":100},auth)
        if not result.get("text") or not result.get("review_required"):
            raise SystemExit("Invalid humanization response")
        if not re.search(r"\b(3|three)\b",result["text"],re.I):
            raise SystemExit("Original quantity not retained")
        print("Humanization response and quantity retention verified; meaning and negation need human review.")
    elif suite=="voice":
        with tempfile.TemporaryDirectory() as directory:
            wav=Path(directory)/"voice.wav"
            subprocess.run(["espeak-ng","-v","en-us","-s","145","-w",str(wav),
                            "Build a website for a bakery."],check=True,timeout=20)
            raw=wav.read_bytes()
        upload(auth,"Voice without consent blocked","voice.wav","audio/wav",raw,speech=True,consent=False)
        result=upload(auth,"Voice transcription","voice.wav","audio/wav",raw,speech=True)
        if not result.get("review_required") or not all(w in result.get("text","").lower() for w in ("website","bakery")):
            raise SystemExit("Expected synthetic speech words or review flag missing")
        print("Speech consent and expected transcript keywords verified.")
    elif suite=="documents":
        from docx import Document
        doc=Document()
        doc.add_paragraph("Deliver three brochures.")
        buffer=io.BytesIO()
        doc.save(buffer)
        for label,name,mime,raw,expected in [
            ("TXT extraction","notes.txt","text/plain",b"Deliver a banner.","Deliver a banner."),
            ("PDF extraction","notes.pdf","application/pdf",synthetic_pdf(),"Deliver two posters."),
            ("DOCX extraction","notes.docx","application/vnd.openxmlformats-officedocument.wordprocessingml.document",
             buffer.getvalue(),"Deliver three brochures.")]:
            result=upload(auth,label,name,mime,raw)
            if expected not in result.get("context","") or not result.get("requires_confirmation"):
                raise SystemExit(label+": expected text or confirmation flag missing")
        print("TXT, PDF and DOCX content extraction verified; no AI quota consumed.")
    else:
        raise SystemExit("Unknown test suite")

def main():
    email=os.getenv("BRIEFREADY_TEST_EMAIL")
    password=os.getenv("BRIEFREADY_TEST_PASSWORD")
    if not email or not password:
        raise SystemExit("Configure the two dedicated test-account secrets in the briefready-live-test environment.")
    health=request(API+"/health","Health")
    if health.get("provider")!="groq" or not health.get("text_ai_configured"):
        raise SystemExit("Production Groq profile not configured")
    token=json_post(SUPABASE+"/auth/v1/token?grant_type=password","Email login",
                    {"email":email,"password":password},{"apikey":PUBLIC_KEY})["access_token"]
    auth={"Authorization":"Bearer "+token}
    try:
        session=request(API+"/api/v1/session","Session and quota RPC",headers=auth)
        if session!={"authenticated":True,"usage_budget_connected":True}:
            raise SystemExit("Session or quota RPC did not verify")
        text="Build a mobile-friendly website for a bakery. Budget is 15000 INR. I need it ASAP."
        suite=os.getenv("BRIEFREADY_TEST_SUITE","text")
        if suite=="vision":
            result=upload_image(auth)
            if not result.get("context") or not result.get("requires_confirmation"):
                raise SystemExit("Image reference result invalid")
            print("Vision response present; semantic review still required.")
        elif suite=="text":
            payload={"request":text,"preferences":{"word_limit":250,"friendly":False}}
            result=json_post(API+"/api/v1/briefs/analyze","Generate brief",payload,auth)
            confirmed=[r for r in result["requirements"] if r["status"]=="confirmed"]
            if not confirmed or not result.get("brief") or not result.get("questions"):
                raise SystemExit("Expected confirmed evidence, brief and open questions")
            for r in result["requirements"]:
                if r["status"] in ("confirmed","unclear"):
                    if r["source"]!="request" or not r["quote"] or r["quote"] not in text:
                        raise SystemExit("Invalid verbatim source evidence")
            # The first request consumed one slot. Wait across the next minute
            # before the second so this suite doesn't burst into the global cap.
            time.sleep(61)
            rewrite=json_post(API+"/api/v1/rewrite","Grammar correction",
                       {"text":"The website have two pages.","action":"grammar","word_limit":250},auth)
            if not rewrite.get("text") or not rewrite.get("review_required"):
                raise SystemExit("Invalid rewrite response")
            print("Brief and rewrite shape/evidence checks passed; human semantic review still required.")
        else:
            extended_suite(suite,auth,text)
    finally:
        # Best-effort session cleanup; no token is printed.
        try:
            req=urllib.request.Request(SUPABASE+"/auth/v1/logout?scope=local",data=b"",
                headers={"apikey":PUBLIC_KEY,**auth},method="POST")
            with opener.open(req,timeout=10):
                pass
        except (urllib.error.URLError,TimeoutError):
            print("Test session logout could not be confirmed.")
    print("Live suite completed. Public signup SMTP and full frontend testing remain separate.")

if __name__=="__main__":
    main()
