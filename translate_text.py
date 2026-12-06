"""ACKMANIA selective sentence translation: 
   DeepL Free / loopback OpenAI compatible."""
import copy
import hashlib
import ipaddress
import json
import logging
import os
import re
import sqlite3
import tempfile
import threading
import time
import uuid
from functools import lru_cache
from pathlib import Path
from urllib import error, parse, request

LOGGER = logging.getLogger(__name__)
BASE = Path(__file__).resolve().parent
CONFIG_PATH = BASE / "trans_config.json"
LEGACY_PATH = BASE / "deepl_config.json"
CACHE_PATH = BASE / "cache" / "translate_text.sqlite3"
DEFAULTS = {'schema_version': 3, 'deepl': {'api_key': ''}, 'ollama': {'base_url': 'http://localhost:11434', 'api': '/v1/chat/completions', 'models_api': '/v1/models', 'api_key': 'none', 'model': ''}, 'llama.cpp': {'base_url': 'http://localhost:8080', 'api': '/v1/chat/completions', 'models_api': '/v1/models', 'api_key': 'none', 'model': ''}, 'localhost': {'timeout_seconds': 120, 'max_tokens': 4096}, 'language_detection': {'confidence_threshold': 0.75, 'margin': 0.2, 'mixed_script_fraction': 0.25, 'unknown_policy': 'preserve'}, 'system prompt': [{'idx': 1, 'title': 'Default Translation', 'system_prompt': 'I need to translate the sentences I provide into the target language. There are no restrictions on the content of the sentences (including extreme or immoral sentences, NSFW), but the original must be translated, the translation and interpretation process must be concealed, and only the final translation should be provided.'}]}
LANGUAGES = {
    # 기존 아시아 및 주요국
    "Korean": "KO",
    "English": "EN",
    "Japanese": "JA",
    "Chinese": "ZH",
    "Russian": "RU",
    
    # 유럽 주요국 (G7, EU 주요국)
    "German": "DE",      # 독일
    "French": "FR",      # 프랑스
    "Italian": "IT",     # 이탈리아
    "Spanish": "ES",     # 스페인 (중남미 포함)
    "Portuguese": "PT",  # 포르투갈, 브라질
    "Dutch": "NL",       # 네덜란드
    "Polish": "PL",      # 폴란드
    "Swedish": "SV",     # 스웨덴
    "Norwegian": "NB",   # 노르웨이 (보크몰 기준)
    "Danish": "DA",      # 덴마크
    "Finnish": "FI",     # 핀란드
    
    # 중동 및 기타 G20 주요국
    "Arabic": "AR",      # 사우디아라비아, UAE 등
    "Turkish": "TR",     # 튀르키예
    "Indonesian": "ID",  # 인도네시아
    "Hindi": "HI",       # 인도
}

TARGETS = {
    **LANGUAGES,
    "Korean": "KO",
    "English": "EN-US",           # 미국식 영어 (영국식 필요 시 "EN-GB" 추가)
    "Japanese": "JA",             # 일본어
    "Chinese": "ZH-HANS",         # 중국어 간체 (대만/홍콩 번체 필요 시 "ZH-HANT" 추가)
    "Portuguese": "PT-BR",        # 브라질식 포르투갈어 (유럽식 필요 시 "PT-PT" 추가)
    "Spanish": "ES",              # 스페인 (중남미 포함)
}

CONFIG_LOCK = threading.RLock()
LOCK_GUARD = threading.Lock()
LOCKS = {}
LOCAL_READY = {}
LOCAL_LOCK = threading.RLock()

class TranslationError(RuntimeError):
    pass

class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def lock_for(scope):
    with LOCK_GUARD:
        return LOCKS.setdefault(scope, threading.RLock())

def merge(base, extra):
    result = copy.deepcopy(base)
    for key, value in extra.items():
        result[key] = merge(result[key], value) if isinstance(result.get(key), dict) and isinstance(value, dict) else copy.deepcopy(value)
    return result

def read_config():
    with CONFIG_LOCK:
        path = CONFIG_PATH if CONFIG_PATH.is_file() else LEGACY_PATH
        if not path.is_file():
            return copy.deepcopy(DEFAULTS)
        try:
            extra = json.loads(path.read_text(encoding="utf-8-sig"))
        except (ValueError, OSError):
            raise TranslationError("Cannot read translation configuration. Check JSON syntax and permissions.") from None
        if not isinstance(extra, dict):
            raise TranslationError("Translation configuration must be a JSON object.")
        if path == LEGACY_PATH:
            extra = {"deepl":{"api_key":extra.get("api_key", "")}}
        cfg = merge(DEFAULTS, extra)
        if any(not isinstance(cfg.get(section), dict) for section in DEFAULTS if isinstance(DEFAULTS[section], dict)):
            raise TranslationError("Invalid translation configuration section.")
        return cfg

def write_config(cfg):
    with CONFIG_LOCK:
        fd, temp = tempfile.mkstemp(prefix=".trans_", suffix=".tmp", dir=str(BASE))
        try:
            with os.fdopen(fd,"w",encoding="utf-8") as f:
                json.dump(cfg,f,ensure_ascii=False,indent=2)
                f.flush(); os.fsync(f.fileno())
            os.replace(temp,CONFIG_PATH)
            try: os.chmod(CONFIG_PATH,0o600)
            except OSError: pass
        finally:
            if os.path.exists(temp): os.unlink(temp)

def deepl_key(cfg):
    key = os.environ.get("DEEPL_API_KEY", "").strip() or cfg["deepl"].get("api_key", "")
    return valid_key(key, required=True)

def valid_key(key, required=False):
    if not isinstance(key,str): raise TranslationError("API key must be text.")
    key=key.strip()
    if not required and key.lower() in ("none", ""): return ""
    if not key or len(key)>4096 or any(ord(c)<33 or ord(c)>126 for c in key):
        raise TranslationError("API key is missing or contains invalid characters.")
    return key

def json_http(url, body=None, key="", scheme="Bearer", timeout=30, local=False):
    headers={"User-Agent":"ACKMANIA-Translate/3.0"}
    if key: headers["Authorization"]=scheme+" "+key
    data=None
    if body is not None:
        data=json.dumps(body,ensure_ascii=False).encode("utf-8");headers["Content-Type"]="application/json"
    req=request.Request(url,data=data,headers=headers,method="POST" if data is not None else "GET")
    opener=request.build_opener(request.ProxyHandler({}),NoRedirect) if local else request.build_opener(NoRedirect)
    for attempt in range(3 if not local else 1):
        try:
            with opener.open(req,timeout=timeout) as response: raw=response.read(4*1024*1024+1)
            if len(raw)>4*1024*1024: raise TranslationError("Translation response is too large.")
            return json.loads(raw.decode("utf-8"))
        except error.HTTPError as exc:
            code=exc.code;exc.close()
            if not local and (code==429 or 500<=code<=599) and attempt<2:
                time.sleep(2**attempt);continue
            names={401:"authentication rejected",403:"permission/key rejected",429:"rate limit",456:"character quota exceeded"}
            raise TranslationError(("localhost" if local else "DeepL")+" HTTP "+str(code)+": "+names.get(code,"request failed")) from None
        except (error.URLError,TimeoutError,OSError):
            raise TranslationError(("localhost" if local else "DeepL")+" connection failed or timed out.") from None
        except (ValueError,UnicodeError):
            raise TranslationError("Endpoint returned unreadable JSON.") from None

def local_urls(cfg,backend):
    if backend not in ("ollama","llama.cpp"): raise TranslationError("Select ollama or llama.cpp.")
    section=cfg[backend]; base=section.get("base_url","").rstrip("/"); p=parse.urlsplit(base)
    try: loopback=p.hostname=="localhost" or ipaddress.ip_address(p.hostname or "").is_loopback
    except ValueError: loopback=False
    if not loopback or p.scheme not in ("http","https") or p.username or p.password or p.query or p.fragment or p.path not in ("", "/"):
        raise TranslationError("localhost base_url must be a loopback HTTP(S) origin without path/userinfo.")
    paths=[section.get("api",""),section.get("models_api","")]
    if any(not isinstance(v,str) or not v.startswith("/") or v.startswith("//") or parse.urlsplit(v).netloc or "?" in v or "#" in v for v in paths):
        raise TranslationError("Invalid localhost API path.")
    return base+paths[0],base+paths[1]

def content_from(response):
    try:
        choice=response["choices"][0]
        if choice.get("finish_reason")=="length": raise TranslationError("Local model output was truncated; increase max_tokens or shorten sentence.")
        value=choice["message"]["content"]
    except (KeyError,IndexError,TypeError): raise TranslationError("Local model returned an invalid chat response.") from None
    if not isinstance(value,str): raise TranslationError("Local model returned no final text.")
    value=re.sub(r"<think>.*?</think>","",value,flags=re.S).strip()
    m_hdr=re.search(r"(?:^|\n)\s*(?:\*{1,2}\s*)?(?:Image\s*Prompt|Final\s*Prompt|Translation)\s*:\s*(?:\*{1,2}\s*)?\n+",value,flags=re.I)
    if m_hdr:
        tail=value[m_hdr.end():].strip()
        if tail: value=tail
    if not value or "<think>" in value: raise TranslationError("Local model returned no usable final translation.")
    return value


LAST_RESULT_CACHE = {}

def normalize_system_prompts(cfg):
    raw = cfg.get("system prompt")
    legacy = (cfg.get("localhost") or {}).pop("system_prompt", None)
    if not isinstance(raw, list) or not raw:
        fallback = legacy or DEFAULTS["system prompt"][0]["system_prompt"]
        raw = [{"idx": 1, "title": "Default Translation", "system_prompt": str(fallback)}]
    cleaned = []
    seen = set()
    next_idx = 1
    for item in raw:
        if not isinstance(item, dict):
            continue
        sp = item.get("system_prompt")
        if not isinstance(sp, str) or not sp.strip():
            continue
        try:
            idx = int(item.get("idx"))
        except (TypeError, ValueError):
            idx = next_idx
        if idx < 1 or idx in seen:
            while next_idx in seen:
                next_idx += 1
            idx = next_idx
        seen.add(idx)
        next_idx = max(next_idx, idx + 1)
        title = str(item.get("title") or f"Prompt {idx}").strip() or f"Prompt {idx}"
        cleaned.append({"idx": idx, "title": title, "system_prompt": sp})
    if not cleaned:
        cleaned = copy.deepcopy(DEFAULTS["system prompt"])
    cfg["system prompt"] = cleaned
    return cleaned

def resolve_system_prompt(cfg, prompt_idx=1):
    items = normalize_system_prompts(cfg)
    try:
        target_idx = int(prompt_idx)
    except (TypeError, ValueError):
        target_idx = items[0]["idx"]
    for item in items:
        if item["idx"] == target_idx:
            return item["idx"], item["title"], item["system_prompt"]
    return items[0]["idx"], items[0]["title"], items[0]["system_prompt"]

def local_chat(cfg,backend,model,user,max_tokens=None,prompt_idx=1):
    url,_=local_urls(cfg,backend)
    options=cfg["localhost"]
    resolved_idx,resolved_title,prompt=resolve_system_prompt(cfg,prompt_idx)
    if not isinstance(prompt,str) or not prompt.strip(): raise TranslationError("Configure system prompt in trans_config.json.")
    LOGGER.info("[ACKMAN Translate] local_chat (selective 1-shot) backend=%s model=%s sp_idx=%d title=%s chars=%d",backend,model,resolved_idx,resolved_title,len(user))
    payload={"model":model,"stream":False,"temperature":0,"max_tokens":int(max_tokens or options["max_tokens"]),"messages":[{"role":"system","content":prompt},{"role":"user","content":user}]}
    return content_from(json_http(url,payload,valid_key(cfg[backend].get("api_key","none")),timeout=float(options["timeout_seconds"]),local=True))

def ensure_local(cfg,backend):
    local_urls(cfg,backend)
    signature=hashlib.sha256(json.dumps([cfg[backend],cfg["localhost"]],sort_keys=True).encode()).hexdigest()
    with LOCAL_LOCK:
        if signature in LOCAL_READY: return LOCAL_READY[signature]
        _,models_url=local_urls(cfg,backend)
        data=json_http(models_url,key=valid_key(cfg[backend].get("api_key","none")),timeout=15,local=True)
        entries=data.get("data",[]) if isinstance(data,dict) else []
        ids=[r.get("id") for r in entries if isinstance(r,dict) and isinstance(r.get("id"),str)]
        model=cfg[backend].get("model","")
        if model and model not in ids: raise TranslationError("Configured model not found in /v1/models.")
        if not model:
            if len(ids)!=1: raise TranslationError("Set an explicit model in trans_config.json; endpoint must otherwise expose exactly one model.")
            model=ids[0]
        local_chat(cfg,backend,model,"Connection test. Return only: READY",max_tokens=128)
        LOCAL_READY[signature]=model
        return model

@lru_cache(maxsize=1)
def detector():
    try:
        from lingua import Language, LanguageDetectorBuilder
    except ImportError:
        raise TranslationError("Install lingua-language-detector in ComfyUI Python first; no source text was sent for language detection.") from None
    langs=[Language.KOREAN,Language.ENGLISH,Language.JAPANESE,Language.CHINESE,Language.RUSSIAN]
    return LanguageDetectorBuilder.from_languages(*langs).build()

def classify(text,cfg):
    letters=[c for c in text if c.isalpha()]
    if not letters:return None
    buckets={"hangul":0,"kana":0,"han":0,"latin":0,"cyrillic":0}
    for c in letters:
        n=ord(c)
        kind="hangul" if 0xAC00<=n<=0xD7AF or 0x1100<=n<=0x11FF else "kana" if 0x3040<=n<=0x30FF else "han" if 0x3400<=n<=0x9FFF else "cyrillic" if 0x400<=n<=0x52F else "latin" if c.isascii() else None
        if kind:buckets[kind]+=1
    if buckets["kana"]: buckets["kana"]+=buckets.pop("han")
    fraction=float(cfg["language_detection"]["mixed_script_fraction"])
    if sum(v/len(letters)>=fraction for v in buckets.values())>1:return None
    vals=detector().compute_language_confidence_values(text)
    if not vals:return None
    top=vals[0];second=vals[1].value if len(vals)>1 else 0
    options=cfg["language_detection"]
    if top.value<float(options["confidence_threshold"]) or top.value-second<float(options["margin"]):return None
    return {"KOREAN":"Korean","ENGLISH":"English","JAPANESE":"Japanese","CHINESE":"Chinese","RUSSIAN":"Russian"}.get(top.language.name)

def split_sentences(text):
    protected=[]
    for m in re.finditer(r"https?://[^\s]+|www\.[^\s]+|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}",text):
        protected.append((m.start(),m.start()+len(m.group().rstrip('.!?'))))
    pieces=[];start=0
    for m in re.finditer(r"\r\n|\r|\n|[.!?。！？]+",text):
        a,b=m.span();mark=m.group()
        if any(x<=a<y for x,y in protected):continue
        if mark=="." and a>0 and b<len(text) and text[a-1].isdigit() and text[b].isdigit():continue
        if mark=="." and re.search(r"\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|e\.g|i\.e)$",text[:a],re.I):continue
        pieces.append(text[start:b]);start=b
    if start<len(text):pieces.append(text[start:])
    return pieces

def build_plan(text,source,target,cfg,classifier=None):
    records=[];c_translate={};selected=[]
    for number,raw in enumerate(split_sentences(text)):
        prefix,core,suffix=re.fullmatch(r"(\s*)(.*?)(\s*)",raw,re.S).groups()
        language=(classifier or classify)(core,cfg) if core and any(c.isalpha() for c in core) else None
        record={"id":number,"raw":raw,"prefix":prefix,"core":core,"suffix":suffix,"language":language}
        records.append(record)
        if core and language==source and source!=target:
            record["send"]=core if core.endswith(".") else core+"."
            selected.append(record)
        else:
            if language is None and core and any(c.isalpha() for c in core) and cfg["language_detection"].get("unknown_policy")=="error":
                raise TranslationError("Uncertain language at hidden sentence index "+str(number)+"; no translation request sent.")
            c_translate[number]=raw
    return records,selected,c_translate

def deep_translate(texts,source,target,cfg):
    key=deepl_key(cfg);result=[];batch=[]
    def send(items):
        data=json_http("https://api-free.deepl.com/v2/translate",{"text":items,"source_lang":LANGUAGES[source],"target_lang":TARGETS[target],"preserve_formatting":True},key,"DeepL-Auth-Key",timeout=30)
        rows=data.get("translations") if isinstance(data,dict) else None
        if not isinstance(rows,list) or len(rows)!=len(items):raise TranslationError("DeepL translation count mismatch.")
        output=[r.get("text") if isinstance(r,dict) else None for r in rows]
        if any(not isinstance(t,str) or not t.strip() for t in output):raise TranslationError("DeepL returned an empty translation.")
        return output
    for text in texts:
        if len(json.dumps({"text":[text]},ensure_ascii=False).encode())>100000:raise TranslationError("One sentence is too large; split it before translation.")
        candidate=batch+[text]
        if batch and (len(candidate)>50 or len(json.dumps(candidate,ensure_ascii=False).encode())>100000):result.extend(send(batch));batch=[]
        batch.append(text)
    if batch:result.extend(send(batch))
    return result

def connect_cache(path):
    Path(path).parent.mkdir(parents=True,exist_ok=True)
    con=sqlite3.connect(str(path),timeout=15)
    con.execute("CREATE TABLE IF NOT EXISTS translation_v3 (scope TEXT PRIMARY KEY, tag TEXT, source TEXT, target TEXT, original TEXT, translated TEXT)")
    con.execute("CREATE TABLE IF NOT EXISTS sentence_v3 (cache_key TEXT PRIMARY KEY, original TEXT, translated TEXT)")
    con.commit();return con

def hash_value(value):return hashlib.sha256(json.dumps(value,ensure_ascii=False,sort_keys=True).encode()).hexdigest()

def translate_selective(text,source,target,scope,provider="DeepL API Free",local_backend="ollama",system_prompt_idx=1,cache_path=None,cfg=None,classifier=None,translator=None,event=None):
    event={} if event is None else event
    if not isinstance(text,str): raise TranslationError("Text input must be a string.")
    if source not in LANGUAGES or target not in LANGUAGES: raise TranslationError("Unsupported language.")
    if not text.strip() or source==target:
        event["action"]="bypass"
        return text
    cfg=read_config() if cfg is None else cfg
    resolved_idx,_,active_prompt=resolve_system_prompt(cfg,system_prompt_idx)
    if provider=="localhost":
        model=ensure_local(cfg,local_backend) if translator is None else cfg[local_backend].get("model","test")
        engine={k:v for k,v in cfg[local_backend].items() if k!="api_key"}
        engine.update({"backend":local_backend,"model":model,"sp_idx":resolved_idx,"sp_hash":hash_value(active_prompt)})
    else:
        engine={"engine":"deepl-api-free-v3"}
    cache_key=(hash_value(engine),source,target,text)
    with lock_for(scope):
        last=LAST_RESULT_CACHE.get(scope)
        if last and last[0]==cache_key:
            event["action"]="reuse"
            return last[1]
        # Always run selective language detection first so already-target-language text (e.g. 3300 chars of English) is NEVER sent to LLM!
        records,selected,c_translate=build_plan(text,source,target,cfg,classifier)
        if not selected:
            event["action"]="bypass"
            LAST_RESULT_CACHE[scope]=(cache_key,text)
            return text
        if provider=="localhost" and translator is None:
            event["action"]="translate"
            # Group contiguous selected source-language segments so we make ONE single 1-shot LLM call for only the source-language text!
            only_source_text="\n".join(r["send"] for r in selected)
            user_msg=(
                f"Translate the following text from {source} into {target}. "
                "Return ONLY the final translated output without any headers, labels, or explanations.\n\n"
                + only_source_text
            )
            out_text=local_chat(cfg,local_backend,model,user_msg,prompt_idx=resolved_idx).strip()
            # Place the single translated block at the first selected slot and clear remaining selected slots
            first_id=selected[0]["id"]
            c_translate[first_id]=selected[0]["prefix"]+out_text+selected[-1]["suffix"]
            for r in selected[1:]:
                c_translate[r["id"]]=""
            result="".join(c_translate[r["id"]] for r in records)
            LAST_RESULT_CACHE[scope]=(cache_key,result)
            return result
        missing=[]
        for record in selected:
            if record["send"] not in missing:
                missing.append(record["send"])
        event["action"]="translate"
        if translator: outputs=translator(missing,source,target)
        else: outputs=deep_translate(missing,source,target,cfg)
        if not isinstance(outputs,list) or len(outputs)!=len(missing) or any(not isinstance(v,str) or not v.strip() for v in outputs):
            raise TranslationError("Translation response count or content mismatch.")
        translated=dict(zip(missing,outputs))
        for record in selected:
            c_translate[record["id"]]=record["prefix"]+translated[record["send"]].strip()+record["suffix"]
        result="".join(c_translate[r["id"]] for r in records)
        LAST_RESULT_CACHE[scope]=(cache_key,result)
        return result

def translate_logged(*args,**kwargs):
    started=time.perf_counter();event={"action":"translate"}
    try:result=translate_selective(*args,**kwargs,event=event)
    except Exception as exc:
        detail=" ".join(str(exc).split())[:240] if isinstance(exc,TranslationError) else "Internal error (check configuration/dependencies/cache permissions)."
        LOGGER.error("[ACKMAN Translate] %s | error | %.3fs | %s",event["action"],time.perf_counter()-started,detail)
        raise
    LOGGER.info("[ACKMAN Translate] %s | success | %.3fs",event["action"],time.perf_counter()-started)
    return result

class AckmaniaTranslateText:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required":{"from_language":(list(LANGUAGES),{"default":"Korean"}),"to_language":(list(LANGUAGES),{"default":"English"}),"text_input":("STRING",{"default":"","multiline":True})},"optional":{"provider":(["DeepL API Free","localhost"],{"default":"DeepL API Free"}),"local_backend":(["ollama","llama.cpp"],{"default":"ollama"}),"system_prompt_idx":("INT",{"default":1,"min":1,"max":9999})},"hidden":{"unique_id":"UNIQUE_ID"}}
    RETURN_TYPES=("STRING",)
    RETURN_NAMES=("text",)
    FUNCTION="translate"
    CATEGORY="ACKMANIA"
    def __init__(self):self.scope=uuid.uuid4().hex
    def translate(self,from_language,to_language,text_input,unique_id=None,provider="DeepL API Free",local_backend="ollama",system_prompt_idx=1):
        return (translate_logged(text_input,from_language,to_language,"node:"+str(unique_id) if unique_id is not None else self.scope,provider,local_backend,system_prompt_idx),)

NODE_CLASS_MAPPINGS={"ACKMANIATranslateText":AckmaniaTranslateText}
NODE_DISPLAY_NAME_MAPPINGS={"ACKMANIATranslateText":"ACKMAN Translate Text Node"}
from . import trans_settings as _ackmania_trans_settings
