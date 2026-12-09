"""Runs NudeNet over the quiz's images for scripts/artQuiz/nsfw.ts.

usage: nsfw.py <items.json> <results.json> <cache.json>
items.json is a list of {"id", "url"}. results.json maps each id to its
image size and the highest score of every detected class (0.1 and up).
Results are cached by url, so reruns only fetch new images.
Setup: pip install nudenet
"""
import io
import json
import os
import sys
import tempfile
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from nudenet import NudeDetector
from PIL import Image

UA = "bneo.xyz art quiz (https://bneo.xyz; pnpm art:sync)"
items_path, results_path, cache_path = sys.argv[1:4]
items = json.load(open(items_path))
try:
    cache = json.load(open(cache_path))
except (OSError, ValueError):
    cache = {}


def fetch(url):
    for attempt in range(6):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as res:
                return res.read()
        except urllib.error.HTTPError as err:
            if err.code not in (429, 500, 502, 503, 504):
                return None
            retry = int(err.headers.get("Retry-After") or 0) if err.code == 429 else 0
            time.sleep(max(retry, 2**attempt))
        except Exception:
            time.sleep(2**attempt)
    return None


todo = sorted({i["url"] for i in items if i["url"] not in cache})
detector = NudeDetector()
done = 0
with ThreadPoolExecutor(5) as pool:
    for url, data in zip(todo, pool.map(fetch, todo)):
        if data is None:
            continue
        try:
            image = Image.open(io.BytesIO(data))
            width, height = image.size
            with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as tmp:
                image.convert("RGB").save(tmp, "JPEG", quality=92)
            hits = {}
            for hit in detector.detect(tmp.name):
                if hit["score"] >= 0.1:
                    hits[hit["class"]] = max(hits.get(hit["class"], 0), round(hit["score"], 3))
            os.unlink(tmp.name)
        except Exception:
            continue
        cache[url] = {"width": width, "height": height, "hits": hits}
        done += 1
        if done % 50 == 0:
            json.dump(cache, open(cache_path, "w"))
json.dump(cache, open(cache_path, "w"))
json.dump({i["id"]: cache[i["url"]] for i in items if i["url"] in cache}, open(results_path, "w"))
