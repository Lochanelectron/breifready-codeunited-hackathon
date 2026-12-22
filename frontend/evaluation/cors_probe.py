"""No credentials or model calls; validate live preflight."""
import urllib.request
import urllib.error
api="https://briefready-api-eta.vercel.app/api/v1/briefs/analyze"
for origin in ("https://breifready-codeunited-hackathon-48ptq2in8-rise-1219.vercel.app","https://breifready-codeunited-hackathon.vercel.app","https://untrusted.example.invalid"):
    req=urllib.request.Request(api,method="OPTIONS",headers={"Origin":origin,"Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"authorization,content-type"})
    try:
        with urllib.request.urlopen(req,timeout=20) as response:
            status=response.status
            allowed=response.headers.get("Access-Control-Allow-Origin")
    except urllib.error.HTTPError as e:
        status=e.code
        allowed=e.headers.get("Access-Control-Allow-Origin")
    if origin.endswith(".invalid"):
        assert allowed is None, "Unexpected untrusted origin allowed"
    else:
        assert status==200 and allowed==origin, "Expected exact origin allowlist"
    print(f"Preflight {origin}: HTTP {status}, policy passed")
