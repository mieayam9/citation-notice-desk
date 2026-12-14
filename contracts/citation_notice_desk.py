# { "Depends": "py-genlayer:kzybg95x1gn21dw72m7hyg0maaap04n4nx55j9yt6fkdqxtz6bz0" }
"""Verify exact Crossref notice-to-work links and preserve material revisions."""
import json
import re
import genlayer as gl
from genlayer import u256
from genlayer.storage import TreeMap

API = "https://api.crossref.org/works/"
DOI = r"10\.[0-9]{4,9}/[a-z0-9][a-z0-9._;()/-]{0,159}"
LIMIT = 350000
KNOWN = ("retraction", "correction", "expression-of-concern",
         "withdrawal", "reinstatement", "removal", "erratum", "corrigendum",
         "partial-retraction", "new-edition", "new-version", "addendum")


def encode(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"))


def pair_object(pairs):
    d = {}
    for k, v in pairs:
        if k in d:
            raise ValueError("Duplicate Crossref JSON field")
        d[k] = v
    return d


def normal(value):
    if type(value) is not str or not value.isascii():
        raise ValueError("Only bounded ASCII DOIs are supported")
    s = value.strip().lower()
    if not re.fullmatch(DOI, s) or any(seg in ("", ".", "..") for seg in s.split("/")):
        raise ValueError("Unsupported DOI syntax")
    return s


def fetch(doi):
    response = gl.nondet.web.get(API + doi)
    if response.status != 200 or len(response.body) > LIMIT:
        raise ValueError("Crossref response unavailable or oversized")
    data = json.loads(response.body.decode("utf-8"), object_pairs_hook=pair_object)
    if data.get("status") != "ok" or data.get("message-type") != "work":
        raise ValueError("Crossref returned no work record")
    record = data["message"]
    if normal(record["DOI"]) != doi:
        raise ValueError("Crossref returned a different DOI")
    return record


def decision(work, notice, notice_record):
    rows = notice_record.get("update-to", [])
    if not isinstance(rows, list) or len(rows) > 100:
        raise ValueError("Invalid Crossref update-to listing")
    matched = {}
    for row in rows:
        target = row.get("DOI")
        if type(target) is not str or not target or not target.isascii() or target != target.strip():
            raise ValueError("Malformed Crossref target DOI")
        typ = row.get("type")
        if type(typ) is not str or not re.fullmatch(r"[a-z0-9_-]{1,45}", typ):
            raise ValueError("Malformed Crossref notice type")
        if target.lower() == work:
            source = row.get("source", "unspecified")
            if type(source) is not str or not re.fullmatch(r"[a-z0-9_-]{1,50}", source):
                raise ValueError("Malformed Crossref source label")
            typ = typ.replace("_", "-")
            matched.setdefault(typ, {})[source] = True
    types = sorted(matched)
    recognized = [x for x in types if x in KNOWN]
    if not types:
        result = "no_link_in_this_notice"
    elif len(types) != 1:
        result = "multiple_types_review_required"
    elif recognized:
        result = "explicit_update_link"
    else:
        result = "unknown_type_review_required"
    return encode({"registry": "Crossref REST API", "work": work, "notice": notice,
                   "result": result, "update_types": types,
                   "sources_by_type": {t: sorted(matched[t]) for t in types}})


class CitationNoticeDesk(gl.contract.Contract):
    latest_revision: TreeMap[str, u256]
    snapshots: TreeMap[str, str]

    def __init__(self):
        pass

    @gl.public.view
    def latest(self, work: str, notice: str) -> str:
        key = normal(work) + "|" + normal(notice)
        n = self.latest_revision.get(key, u256(0))
        return self.snapshots.get(key + "|" + str(int(n)), "")

    @gl.public.view
    def revision(self, work: str, notice: str, number: u256) -> str:
        key = normal(work) + "|" + normal(notice)
        return self.snapshots.get(key + "|" + str(int(number)), "")

    @gl.public.write
    def verify_notice(self, work: str, notice: str) -> str:
        work = normal(work)
        notice = normal(notice)
        if work == notice:
            raise ValueError("Work and notice must be different DOIs")
        key = work + "|" + notice

        def observe():
            fetch(work)
            return decision(work, notice, fetch(notice))

        def validate(proposed: gl.vm.Result) -> bool:
            if not isinstance(proposed, gl.vm.Return) or type(proposed.calldata) is not str:
                return False
            try:
                return observe() == proposed.calldata
            except Exception:
                return False

        verdict = json.loads(gl.vm.run_nondet(observe, validate))
        n = int(self.latest_revision.get(key, u256(0)))
        previous = self.snapshots.get(key + "|" + str(n), "")
        if previous and json.loads(previous)["decision"] == verdict:
            return previous
        receipt = encode({"revision": n + 1, "decision": verdict})
        self.snapshots[key + "|" + str(n + 1)] = receipt
        self.latest_revision[key] = u256(n + 1)
        return receipt
