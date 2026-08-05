#!/usr/bin/env python3
"""Verifica un token de Meta: tipo, permisos, Pagina e Instagram vinculado.

Uso: python3 scripts/meta-check.py <archivo_con_token>
Escribe el token de Pagina derivado en /home/ubuntu/.meta_page_token
"""
import json
import sys
import urllib.parse
import urllib.request

API = "https://graph.facebook.com/v26.0"
PAGE_ID = "1626707244243538"


def get(path, params):
    url = f"{API}/{path}?{urllib.parse.urlencode(params)}"
    with urllib.request.urlopen(url) as r:
        return json.loads(r.read().decode())


def safe(path, params):
    try:
        return get(path, params)
    except urllib.error.HTTPError as e:
        try:
            return json.loads(e.read().decode())
        except Exception:
            return {"error": {"message": str(e)}}


def main():
    token = open(sys.argv[1]).read().strip()

    info = safe("debug_token", {"input_token": token, "access_token": token})
    data = info.get("data", {})
    print("== token entregado ==")
    print("  app        :", data.get("application"), data.get("app_id"))
    print("  tipo       :", data.get("type"))
    print("  valido     :", data.get("is_valid"))
    print("  expira_en  :", data.get("expires_at"), "(0 = sin caducidad)")
    print("  permisos   :", ", ".join(data.get("scopes", [])))

    page_token = token
    if data.get("type") != "PAGE":
        accounts = safe("me/accounts", {"fields": "id,name,access_token,tasks",
                                        "access_token": token})
        for page in accounts.get("data", []):
            if page.get("id") == PAGE_ID and page.get("access_token"):
                page_token = page["access_token"]
                print("\n== token de Pagina derivado ==")
                print("  pagina :", page.get("name"))
                print("  tareas :", ", ".join(page.get("tasks", [])))

    with open("/home/ubuntu/.meta_page_token", "w") as fh:
        fh.write(page_token)

    pdbg = safe("debug_token", {"input_token": page_token, "access_token": token})
    pdata = pdbg.get("data", {})
    print("\n== token de Pagina ==")
    print("  tipo      :", pdata.get("type"))
    print("  expira_en :", pdata.get("expires_at"), "(0 = sin caducidad)")
    print("  permisos  :", ", ".join(pdata.get("scopes", [])))

    ig = safe(PAGE_ID, {"fields": "id,name,instagram_business_account",
                        "access_token": page_token})
    print("\n== Instagram vinculado a la Pagina ==")
    if "error" in ig:
        print("  ERROR:", ig["error"].get("message"))
    else:
        acct = ig.get("instagram_business_account")
        if not acct:
            print("  NO HAY cuenta profesional vinculada todavia")
        else:
            ig_id = acct.get("id")
            print("  id:", ig_id)
            detail = safe(ig_id, {"fields": "username,followers_count,media_count",
                                  "access_token": page_token})
            print("  detalle:", json.dumps(detail, ensure_ascii=False))
            with open("/home/ubuntu/.meta_ig_id", "w") as fh:
                fh.write(ig_id)


main()
