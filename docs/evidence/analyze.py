"""Reads raw-yb.jsonl / raw-v21.jsonl (made by scan.py) and writes results.json. USDC reserve only. Offline."""
import json,datetime as D,collections
from tl import load,val,P,U
IDX=1  # USDC reserve index, checked below from new Positions
T=lambda s:D.datetime.fromisoformat(s)
def flows(n):
    seq=[];st=None
    for x in load(n):
        if not x["ok"]: continue
        r=x["res"].get(U)
        if r and r[1]:
            q=r[1]; s=q["b_supply"]*q["b_rate"]/1e19; b=q["d_supply"]*q["d_rate"]/1e19; st=dict(saved=s,lent=b,free=s-b,b_rate=q["b_rate"]/1e12,d_rate=q["d_rate"]/1e12)
        for c,t,d in x["events"]:
            if c!=P[n]: continue
            e=dict(ledger=x["ledger"],at=x["at"],tx=x["tx"],kind=t[0],st=st,x=x)
            if t[0] in("repay","withdraw","withdraw_collateral","supply","supply_collateral","borrow","flash_loan") and t[1]==U:
                e.update(who=t[2],amt=d[0]/1e7); seq.append(e)
            elif t[0]=="fill_auction": e.update(who=d[0],liquidated=t[2]); seq.append(e)
        if r and r[1]: seq.append(dict(ledger=x["ledger"],at=x["at"],tx=x["tx"],kind="state",st=st))
    return seq
def left(e):
    p=e["x"]["pos"].get(e["who"])
    if not p or not p[1]: return None
    v=p[1]; return sum(int(v[k].get(IDX,0)) for k in("collateral","supply"))*e["st"]["b_rate"]/1e7
def window(n,a,b,pad=0):
    s=flows(n); w=[e for e in s if a<=e["ledger"]<=b]; fills={}
    for e in s:
        if e["kind"]=="fill_auction": fills.setdefault(e["who"],e["ledger"])
    states=[e for e in s if e["kind"]=="state"]
    dry=0
    for p,q in zip(states,states[1:]):
        if a<=p["ledger"]<b and p["st"]["free"]<.01*p["st"]["saved"]: dry+=(min(T(q["at"]),T(max(x["at"] for x in w)))-T(p["at"])).total_seconds()
    R=[];W=[]
    outs=[e for e in s if e["kind"].startswith("withdraw")]
    for e in w:
        if e["kind"]=="repay":
            nx=next((o for o in outs if (o["ledger"],o["x"]["i"])>(e["ledger"],e["x"]["i"])),None)
            pos=e["x"]["pos"].get(e["who"]); 
            R.append(dict(ledger=e["ledger"],at=e["at"],tx=e["tx"],who=e["who"],usd=round(e["amt"],2),liquidator=fills.get(e["who"],9e9)<=e["ledger"],next_withdraw=nx and dict(who=nx["who"],usd=round(nx["amt"],2),secs=(T(nx["at"])-T(e["at"])).total_seconds(),ledger=nx["ledger"],same_account=nx["who"]==e["who"])))
        if e["kind"].startswith("withdraw"):
            W.append(dict(ledger=e["ledger"],at=e["at"],tx=e["tx"],who=e["who"],usd=round(e["amt"],2),still_saved_after=None if left(e) is None else round(left(e),2),free_after=round(e["st"]["free"],2)))
    sup=[(e["who"],e["amt"]) for e in w if e["kind"].startswith("supply")]
    net=collections.defaultdict(lambda:[0,0,0])
    for e in w:
        j={"r":0,"w":1,"s":2}.get(e["kind"][0]); 
        if j is not None and "amt" in e: net[e["who"]][j]+=e["amt"]
    if not w: return None
    return dict(pool=P[n],from_ledger=a,to_ledger=b,start=w[0]["at"],end=w[-1]["at"],seconds_under_1pct=dry,least_free=round(min(e["st"]["free"] for e in w if e["st"]),2),
      repaid=round(sum(r["usd"] for r in R),2),repay_events=len(R),repayers=len({r["who"] for r in R}),repaid_by_liquidators=round(sum(r["usd"] for r in R if r["liquidator"]),2),
      withdrawn=round(sum(r["usd"] for r in W),2),withdraw_events=len(W),withdrawers=len({r["who"] for r in W}),new_savings=round(sum(a for _,a in sup),2),
      per_account={k:dict(repaid=round(v[0],2),withdrew=round(v[1],2),supplied=round(v[2],2)) for k,v in net.items()},repays=R,withdraws=W)
def failed(n):
    o=[]
    for x in load(n):
        if x["ok"]: continue
        reqs=[]
        def walk(v):
            if isinstance(v,dict):
                if "request_type" in v and "address" in v: reqs.append((v["request_type"],v["address"][:8],int(v["amount"])/1e7))
                for y in v.values(): walk(y)
            elif isinstance(v,list): [walk(y) for y in v]
        def raw(v):
            if isinstance(v,dict):
                if len(v)==1 and next(iter(v)) in("vec","map"): 
                    try: walk(val(v)); return
                    except Exception: pass
                for y in v.values(): raw(y)
            elif isinstance(v,list): [raw(y) for y in v]
        for b in x["body"]: raw(json.loads(b))
        for _,_,t,d in x["diag"]:
            for q in(t,d):
                try: raw(json.loads(q)) 
                except Exception: pass
        o.append(dict(ledger=x["ledger"],at=x["at"],tx=x["tx"],src=x["src"],code1207='"contract":1207' in json.dumps(x["diag"]).replace("\\",""),usdc_withdraw=sorted({r for r in reqs if r[0] in(1,3) and r[1]==U[:8]}),usdc_repay=sorted({r for r in reqs if r[0]==5 and r[1]==U[:8]})))
    return o
if __name__=="__main__":
    S={"yieldblox_2026-02-22_dry_run":("yb",61341200,61341665),"yieldblox_after":("yb",61341666,61343500)}
    for i,(a,b) in enumerate([(65263838,65267114),(65267470,65267754),(65407688,65408007),(65412432,65413486),(65752570,65752579),(65798913,65801121),(65802082,65802177),(65825779,65825782),(65854575,65854589),(65854681,65855301)],1): S[f"fixed_v2.1_spell{i}"]=("v21",a,b)
    out={k:window(*v) for k,v in S.items()}
    for n in("yb","v21"): out["failed_"+n]=failed(n)
    out["source"]="AWS Open Data aws-public-blockchain v1.1/stellar pubnet parquet; one file per ledger"
    json.dump(out,open("results.json","w"),indent=1)
    for k,v in out.items():
        if isinstance(v,dict): print(k,{a:b for a,b in v.items() if a not in("repays","withdraws","per_account","pool")})
        elif isinstance(v,list): print(k,len(v),"1207:",sum(q["code1207"] for q in v),"with usdc withdraw:",[(q["ledger"],q["src"][:6],q["usdc_withdraw"][:2]) for q in v if q["usdc_withdraw"]][:15])
    y=out["yieldblox_2026-02-22_dry_run"]
    for r in y["repays"]: print("REPAY",r["at"][11:],r["who"][:6],r["usd"],"liq" if r["liquidator"] else "",r["next_withdraw"] and (r["next_withdraw"]["who"][:6],r["next_withdraw"]["usd"],r["next_withdraw"]["secs"]))
    for r in y["withdraws"]: print("OUT",r["at"][11:],r["who"][:6],r["usd"],"left",r["still_saved_after"],"free",r["free_after"])
    for k,v in y["per_account"].items(): print(k[:6],v)
    for i in range(1,11):
        for r in out[f"fixed_v2.1_spell{i}"]["withdraws"]: print("v21 OUT",i,r["at"],r["who"][:6],r["usd"],"left",r["still_saved_after"])
