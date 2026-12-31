import json,sys
U="CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75"
P={"yb":"CCCCIQSDILITHMM7PBSLVDT5MISSY7R26MNZXCX4H7J5JQ5FPIYOGYFS","v21":"CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO"}
def val(v):
    if not isinstance(v,dict): return v
    k,x=next(iter(v.items()))
    if k=="map": return {(json.dumps(val(e["key"])) if isinstance(val(e["key"]),(dict,list)) else val(e["key"])):val(e["val"]) for e in x}
    if k=="vec": return [val(y) for y in x]
    if k[0] in "iu" and k[1:].isdigit(): return int(x)
    return x
def load(n):
    out=[]
    for l in open(f"raw-{n}.jsonl"):
        x=json.loads(l); x["events"]=[]; x["res"]={}; x["cash"]={}; x["pos"]={}
        for c,t,d in x["ev"]: x["events"].append((c,[val(q) for q in json.loads(t)],val(json.loads(d))))
        for ct,e in x["ch"]:
            if ct=="removed": continue
            d=json.loads(e)["contract_data"]; k=val(d["key"]); v=val(d["val"]); phase=0 if ct=="state" else 1
            if d["contract"]==P[n] and k[0]=="ResData": x["res"].setdefault(k[1],[None,None])[phase]=v
            if d["contract"]==P[n] and k[0]=="Positions": x["pos"].setdefault(k[1],[None,None])[phase]=v
            if k[0]=="Balance" and k[1]==P[n]: x["cash"].setdefault(d["contract"],[None,None])[phase]=v["amount"] if isinstance(v,dict) else v
        out.append(x)
    return out
if __name__=="__main__":
    n=sys.argv[1]; lo=int(sys.argv[2]); hi=int(sys.argv[3]); last=None
    for x in load(n):
        if not lo<=x["ledger"]<=hi: continue
        r=x["res"].get(U); c=x["cash"].get(U)
        es=[(t[0],[str(q)[:6] for q in t[2:]],[y/1e7 if isinstance(y,int) else str(y)[:60] for y in (d if isinstance(d,list) else [d])]) for cc,t,d in x["events"] if cc==P[n] and len(t)>1 and (t[1]==U or "auction" in t[0] or t[0]=="bad_debt")]
        if not x["ok"]: 
            print(x["ledger"],x["at"][11:],x["tx"][:8],x["src"][:6],"FAILED",x["code"]); continue
        if r and r[1]:
            q=r[1]; s=q["b_supply"]*q["b_rate"]/1e19; b=q["d_supply"]*q["d_rate"]/1e19; last=(s,b)
            print(x["ledger"],x["at"][11:],x["tx"][:8],x["src"][:6],f"sup {s:,.0f} util {b/s:.4%} free {s-b:,.2f} cash",c and f"{c[1]/1e7:,.2f}",es)
        elif es: print(x["ledger"],x["at"][11:],x["tx"][:8],x["src"][:6],"other",es)
