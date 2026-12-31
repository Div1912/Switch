"""Pull every transaction that touches a Blend pool in a ledger range from the public Stellar ledger dataset
(AWS Open Data, s3://aws-public-blockchain/v1.1/stellar/parquet/pubnet/v1, no key needed). Read only.
Usage: python3 -I scan.py yb|v21     -> raw-<name>.jsonl (one line per tx, failed ones too)"""
import io,json,multiprocessing as mp,os,re,sys,time,urllib.parse,concurrent.futures as cf
import pyarrow.parquet as pq,urllib3
B="https://aws-public-blockchain.s3.us-east-2.amazonaws.com/"; PR="v1.1/stellar/parquet/pubnet/v1/"
J={ # pool, [(date(s), first, last)]
"yb":("CCCCIQSDILITHMM7PBSLVDT5MISSY7R26MNZXCX4H7J5JQ5FPIYOGYFS",[(["2026-02-22"],61340350,61343500)]),
"v21":("CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO",[
 (["2026-11-02"],65263600,65268050),(["2026-11-10"],65407500,65408250),(["2026-11-10","2026-11-11"],65412300,65413800),
 (["2026-11-30"],65752450,65752800),(["2026-12-03"],65798750,65802400),(["2026-12-04"],65825650,65826000),(["2026-12-06"],65854450,65855550)])}
H=None
def http():
    global H
    if H is None:
        px=os.environ.get("HTTPS_PROXY"); ca=os.environ.get("SSL_CERT_FILE") or os.path.expanduser("~/.ccr/ca-bundle.crt")
        H=urllib3.ProxyManager(px,maxsize=16,ca_certs=ca) if px else urllib3.PoolManager(maxsize=16)
    return H
def get(u):
    for i in range(5):
        try:
            r=http().request("GET",u,timeout=60)
            if r.status==200: return r.data
        except Exception: pass
        time.sleep(1+i)
def keys(d):
    ks=[];tok=None
    while True:
        s=get(B+f"?list-type=2&prefix={PR}date={d}/&max-keys=1000"+(f"&continuation-token={urllib.parse.quote(tok,safe='')}" if tok else "")).decode()
        ks+=re.findall("<Key>([^<]*)",s); m=re.search("<NextContinuationToken>([^<]*)",s)
        if not m: return ks
        tok=m[1]
def buf_has(arr,p):
    return any(b is not None and p in b.to_pybytes() for b in arr.buffers())
def one(a):
    k,P=a; d=get(B+k)
    if d is None: return [{"err":k}]
    try: t=pq.ParquetFile(io.BytesIO(d)).read(columns=["sequence","closed_at","transactions"])
    except Exception as e: return [{"err":k,"why":str(e)[:100]}]
    if not any(buf_has(c,P.encode()) for c in t["transactions"].chunks): return []
    out=[]
    for row in t.to_pylist():
        for n,tx in enumerate(row["transactions"]):
            de=tx.get("diagnostic_events") or []
            if P not in json.dumps([tx["operations"],de],default=str): continue
            o=dict(ledger=row["sequence"],at=row["closed_at"].isoformat()[:19],i=n,tx=tx["transaction_hash"],src=tx["account"],ok=tx["successful"],code=tx["transaction_result_code"],body=[],ev=[],ch=[])
            for op in tx["operations"]:
                o["body"].append(op["body"])
                for e in op["events"] or []:
                    if e["contract_id"]==P or P in (e["topics"] or ""): o["ev"].append([e["contract_id"],e["topics"],e["data"]])
                for c in op["ledger_entry_changes"] or []:
                    x=c["entry_data"] or ""
                    if P in x and ('"ResData"' in x or '"Positions"' in x or '"Balance"' in x) and c["ledger_entry_type"]=="contract_data": o["ch"].append([c["change_type"],x])
            if not tx["successful"]: o["diag"]=[[e["type"],e["contract_id"],e["topics"],e["data"]] for e in de]
            out.append(o)
    return out
def chunk(a):
    with cf.ThreadPoolExecutor(10) as ex: return [y for r in ex.map(one,a) for y in r]
if __name__=="__main__":
    P,rs=J[sys.argv[1]]; t=time.time(); ks=[];want=0
    for ds,a,b in rs:
        s=[k for d in ds for k in keys(d) if a<=int(k.split("/")[-1].split(".")[0])<=b]; ks+=s; want+=b-a+1
    print("ledgers wanted",want,"listed",len(ks),flush=True)
    cs=[[(k,P) for k in ks[i:i+60]] for i in range(0,len(ks),60)]
    with mp.Pool(4) as p: r=[x for c in p.imap_unordered(chunk,cs) for x in c]
    e=[x for x in r if "err" in x]; r=sorted((x for x in r if "err" not in x),key=lambda x:(x["ledger"],x["i"]))
    open(f"raw-{sys.argv[1]}.jsonl","w").write("".join(json.dumps(x)+"\n" for x in r))
    print("txs",len(r),"failed",sum(not x["ok"] for x in r),"read errors",e[:3],len(e),round(time.time()-t),"s")
