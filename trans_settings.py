"""Translation settings routes; secrets stay server-side."""
import asyncio
import json
import os
from urllib import parse
from aiohttp import web
from server import PromptServer
from . import translate_text as core

PREFIX="/ackmania/translate/settings"

def guard(req):
    if req.headers.get("X-ACKMANIA-Settings")!="1":raise web.HTTPForbidden()
    if req.headers.get("Sec-Fetch-Site")=="cross-site":raise web.HTTPForbidden()
    origin=req.headers.get("Origin")
    if origin:
        p=parse.urlsplit(origin)
        if p.netloc.lower()!=req.host.lower() or p.scheme!=req.scheme:raise web.HTTPForbidden()

def reply(data,status=200):return web.json_response(data,status=status,headers={"Cache-Control":"no-store"})

async def body(req):
    raw=bytearray()
    async for block in req.content.iter_chunked(4096):
        raw.extend(block)
        if len(raw)>32768:raise core.TranslationError("Settings request too large.")
    try:data=json.loads(raw.decode("utf-8"))
    except (ValueError,UnicodeError):raise core.TranslationError("Invalid settings JSON.") from None
    if not isinstance(data,dict):raise core.TranslationError("Settings request must be an object.")
    return data

def public_config():
    cfg=core.read_config();env=bool(os.environ.get("DEEPL_API_KEY","").strip())
    local={}
    for backend in ("ollama","llama.cpp"):
        section=cfg[backend]
        local[backend]={k:v for k,v in section.items() if k!="api_key"}
        local[backend]["key_configured"]=bool(core.valid_key(section.get("api_key","none")))
    prompts=core.normalize_system_prompts(cfg)
    return {"deepl_configured":env or bool(cfg["deepl"].get("api_key")),"deepl_source":"environment" if env else "file" if cfg["deepl"].get("api_key") else "none","local":local,"system_prompts":prompts}

def save_settings(data):
    with core.CONFIG_LOCK:
        cfg=core.read_config()
        key=data.get("deepl_key","")
        if key:
            if os.environ.get("DEEPL_API_KEY","").strip():raise core.TranslationError("DEEPL_API_KEY environment variable is active; file key would not take effect.")
            cfg["deepl"]["api_key"]=core.valid_key(key,required=True)
        backend=data.get("local_backend")
        if backend:
            if backend not in ("ollama","llama.cpp"):raise core.TranslationError("Unknown local backend.")
            values=data.get("local",{})
            if not isinstance(values,dict):raise core.TranslationError("Invalid local settings.")
            for k in ("base_url","api","models_api","model"):
                if k in values:
                    if not isinstance(values[k],str) or len(values[k])>2048:raise core.TranslationError("Invalid local connection field.")
                    cfg[backend][k]=values[k].strip()
            if values.get("api_key"):
                v=core.valid_key(values["api_key"]);cfg[backend]["api_key"]=v or "none"
            core.local_urls(cfg,backend)
        cfg.get("localhost",{}).pop("system_prompt",None)
        if "system_prompts" in data:
            raw_list=data["system_prompts"]
            if not isinstance(raw_list,list) or not raw_list:raise core.TranslationError("At least one system prompt is required.")
            cleaned=[];seen=set()
            for item in raw_list:
                if not isinstance(item,dict):raise core.TranslationError("Invalid system prompt entry.")
                try: idx=int(item.get("idx"))
                except (TypeError,ValueError): raise core.TranslationError("System prompt idx must be an integer.")
                if idx<1 or idx in seen:raise core.TranslationError("System prompt idx must be a unique positive integer.")
                title=item.get("title","")
                sp=item.get("system_prompt","")
                if not isinstance(title,str) or not title.strip() or len(title)>120:raise core.TranslationError("System prompt title must contain 1..120 characters.")
                if not isinstance(sp,str) or not sp.strip() or len(sp)>16000:raise core.TranslationError("System prompt must contain 1..16000 characters.")
                seen.add(idx)
                cleaned.append({"idx":idx,"title":title.strip(),"system_prompt":sp})
            cfg["system prompt"]=cleaned
        core.write_config(cfg)
    return {"ok":True}

def check_connection(provider,backend):
    cfg=core.read_config()
    if provider=="localhost":return {"ok":True,"model":core.ensure_local(cfg,backend)}
    if provider!="DeepL API Free":raise core.TranslationError("Unsupported engine.")
    data=core.json_http("https://api-free.deepl.com/v2/usage",key=core.deepl_key(cfg),scheme="DeepL-Auth-Key",timeout=15)
    if not isinstance(data,dict) or type(data.get("character_count")) is not int or type(data.get("character_limit")) is not int:raise core.TranslationError("Invalid usage response.")
    return {"ok":True,"character_count":data["character_count"],"character_limit":data["character_limit"]}

routes=PromptServer.instance.routes
@routes.get(PREFIX+"/status")
async def status(req):
    guard(req)
    try:return reply(public_config())
    except core.TranslationError as exc:return reply({"error":str(exc)},400)

@routes.post(PREFIX+"/save")
async def save(req):
    guard(req)
    try:return reply(await asyncio.to_thread(save_settings,await body(req)))
    except core.TranslationError as exc:return reply({"error":str(exc)},400)
    except OSError:return reply({"error":"Cannot write trans_config.json; check server folder permissions."},500)

@routes.post(PREFIX+"/check")
async def check(req):
    guard(req)
    try:
        data=await body(req)
        return reply(await asyncio.to_thread(check_connection,data.get("provider","DeepL API Free"),data.get("local_backend","ollama")))
    except core.TranslationError as exc:return reply({"error":str(exc)},400)
