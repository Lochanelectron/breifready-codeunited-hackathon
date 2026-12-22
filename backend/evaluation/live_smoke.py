"""Manual integration test; no personal data, no privileged credentials in CI."""
import json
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
    return json.loads(raw)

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
        if os.getenv("BRIEFREADY_TEST_SUITE","text")=="vision":
            result=upload_image(auth)
            if not result.get("context") or not result.get("requires_confirmation"):
                raise SystemExit("Image reference result invalid")
            print("Vision response present; semantic review still required.")
        else:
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
    finally:
        # Best-effort session cleanup; no token is printed.
        try:
            req=urllib.request.Request(SUPABASE+"/auth/v1/logout?scope=local",data=b"",
                headers={"apikey":PUBLIC_KEY,**auth},method="POST")
            with opener.open(req,timeout=10):
                pass
        except (urllib.error.URLError,TimeoutError):
            print("Test session logout could not be confirmed.")
    print("Live suite completed. Public signup SMTP and voice still require separate tests.")

if __name__=="__main__":
    main()
