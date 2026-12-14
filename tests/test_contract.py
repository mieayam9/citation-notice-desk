from pathlib import Path
import json, os, re
import pytest
from gltest.direct import VMContext, create_address, deploy_contract
SRC=Path(__file__).resolve().parents[1]/"contracts/citation_notice_desk.py"
A="10.1038/s41586-020-2801-z"
B="10.1038/s41586-022-05294-9"
C="10.1038/nature05587"
API="https://api.crossref.org/works/"

def raw(doi, rows=()):
    return json.dumps({"status":"ok","message-type":"work",
                       "message":{"DOI":doi,"update-to":list(rows)}})

def mock(vm,doi,body,status=200):
    vm.mock_web("^"+re.escape(API+doi)+"$",{"body":body,"status":status})

def fixture(vm, rows, *, status=200):
    vm.clear_mocks()
    mock(vm,A,raw(A))
    mock(vm,C,raw(C))
    mock(vm,B,raw(B,rows),status)

def row(t="retraction",source="publisher"):
    return {"DOI":A,"type":t,"source":source}

@pytest.fixture
def env():
    vm=VMContext()
    vm.check_pickling=True
    with vm.activate(),vm.prank(create_address("notice-desk")):
        yield vm,deploy_contract(SRC,vm)

def test_link_and_target_mismatch(env):
    vm,c=env
    fixture(vm,[row()])
    assert json.loads(c.verify_notice(A.upper(),B))["decision"]["result"]=="explicit_update_link"
    assert json.loads(c.verify_notice(C,B))["decision"]["result"]=="no_link_in_this_notice"
    assert c.latest(A,B)!=c.latest(C,B)

def test_type_and_provenance_conflict(env):
    vm,c=env
    fixture(vm,[row("correction","retraction-watch"),row()])
    d=json.loads(c.verify_notice(A,B))["decision"]
    assert d["result"]=="multiple_types_review_required"
    assert d["sources_by_type"]=={"correction":["retraction-watch"],"retraction":["publisher"]}

def test_idempotence_and_versioned_change(env):
    vm,c=env
    fixture(vm,[row("expression_of_concern")])
    first=c.verify_notice(A,B)
    fixture(vm,[row("expression-of-concern"),row("expression_of_concern")])
    assert c.verify_notice(A,B)==first
    fixture(vm,[row()])
    second=c.verify_notice(A,B)
    assert json.loads(second)["revision"]==2 and c.latest(A,B)==c.revision(A,B,2)
    assert c.revision(A,B,1)==first

def test_validator_rejects_changing_target_or_source(env):
    vm,c=env
    fixture(vm,[row()])
    got=json.loads(c.verify_notice(A,B))["decision"]
    assert vm.run_validator()
    got["work"]=C
    assert not vm.run_validator(leader_result=json.dumps(got,separators=(",",":"),sort_keys=True))
    fixture(vm,[row("retraction","retraction-watch")])
    assert not vm.run_validator()

def test_validator_deduplicates_rows(env):
    vm,c=env
    fixture(vm,[row(),row("correction","retraction-watch")])
    c.verify_notice(A,B)
    fixture(vm,[row("correction","retraction-watch"),row(),row()])
    assert vm.run_validator()

@pytest.mark.parametrize("bad",["https://doi.org/10.1234/a","10.1234/../a","10.1234/x?key=1","10.1234/x%2fy","10.1234/x//y"])
def test_only_registry_dois_are_accepted(env,bad):
    _,c=env
    with pytest.raises(Exception):
        c.verify_notice(bad,B)

def test_unavailable_evidence_is_not_negative(env):
    vm,c=env
    fixture(vm,[row()],status=503)
    with pytest.raises(Exception):
        c.verify_notice(A,B)
    assert c.latest(A,B)==""

def test_registry_identity_mismatch_cannot_write(env):
    vm,c=env
    mock(vm,A,raw(A))
    mock(vm,B,raw(C,[row()]))
    with pytest.raises(Exception):
        c.verify_notice(A,B)
    assert c.latest(A,B)==""

def test_official_response_replay(env):
    base=os.environ.get("CITATION_CAPTURE")
    if not base: pytest.skip("pass path prefix for captured official responses")
    vm,c=env
    for doi in (A,B,C,"10.1038/s41586-020-2955-8"):
        mock(vm,doi,Path(base+doi.split("/",1)[1]+".json").read_text())
    assert json.loads(c.verify_notice(A,B))["decision"]["result"]=="multiple_types_review_required"
    assert json.loads(c.verify_notice(C,B))["decision"]["result"]=="no_link_in_this_notice"
    assert json.loads(c.verify_notice(A,"10.1038/s41586-020-2955-8"))["decision"]["update_types"]==["correction"]
