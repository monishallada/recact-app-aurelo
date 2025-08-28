import React, { useEffect, useMemo, useRef, useState } from "react";
import Papa from "papaparse";
import {
  Chart as ChartJS,
  LineController, LineElement, PointElement, LinearScale, CategoryScale,
  BarController, BarElement, DoughnutController, ArcElement, Tooltip, Legend
} from "chart.js";

ChartJS.register(
  LineController, LineElement, PointElement, LinearScale, CategoryScale,
  BarController, BarElement, DoughnutController, ArcElement, Tooltip, Legend
);

// ===== Utils
const fmt = new Intl.NumberFormat("en-US");
const money = (v) => "$" + fmt.format(Math.round(v));
const todayISO = () => new Date().toISOString().slice(0, 10);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// Demo constants
const DEMO_SKUS = ["APPLE","BREAD","MILK","EGGS","RICE","SODA","BANANA","CHIPS","PASTA","COFFEE"];
const UNIT_PRICE = {APPLE:1.49,BREAD:2.99,MILK:3.59,EGGS:2.79,RICE:6.49,SODA:1.29,BANANA:0.59,CHIPS:2.49,PASTA:1.99,COFFEE:9.99};
const KB_PER_TX = 3.0, USD_PER_MB = 50, STORE_SHARE = 0.36;

// ===== Chart wrapper
function ChartBox({ type="line", data, options, height=110 }) {
  const ref = useRef(null);
  const inst = useRef(null);
  useEffect(() => {
    if (!ref.current) return;
    inst.current?.destroy();
    inst.current = new ChartJS(ref.current, { type, data, options });
    return () => inst.current?.destroy();
  }, [type, data, options]);
  return <canvas ref={ref} height={height} />;
}

// ===== Widgets
function Card({ title, subtitle, children }) {
  return (
    <div className="kpi p-3">
      {title && <div className="fw-bold">{title}</div>}
      {subtitle && <div className="text-secondary small">{subtitle}</div>}
      <div className="mt-2">{children}</div>
    </div>
  );
}
function KPI({ title, main, sub, small }) {
  return (
    <div className={`kpi ${small?'p-2 text-center':'p-3'}`}>
      <div className="text-secondary small">{title}</div>
      <div className={small ? "h6 m-0" : "h3 fw-bold"}>{main}</div>
      {!small && sub && <div className="small text-secondary">{sub}</div>}
    </div>
  );
}
function Header({ title, subtitle, children }) {
  return (
    <div className="d-flex justify-content-between align-items-center mb-2">
      <div>
        <div className="h5 fw-bold m-0">{title}</div>
        <div className="text-secondary">{subtitle}</div>
      </div>
      <div className="d-flex gap-2 no-print">{children}</div>
    </div>
  );
}
function Table({ rows, limit=5000 }) {
  if (!rows.length) return <div className="table-wrap mt-3"><div className="p-3 text-secondary">No data.</div></div>;
  const cols = Object.keys(rows[0]);
  return (
    <div className="table-wrap mt-3">
      <table className="table table-sm table-striped table-hover mb-0">
        <thead><tr>{cols.map(c => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {rows.slice(0,limit).map((r,i)=>(
            <tr key={i}>{cols.map(c=> <td key={c}>{r[c]}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ===== Demo data
function genDemoData(days = 30, avgTxPerDay = 220) {
  const transactions = [], lineItems = [], inventory = {};
  DEMO_SKUS.forEach(s => inventory[s] = { sku:s, stock: Math.floor(rand(120,260)), reorder_threshold: 40 });
  const customers = [], basketsByDay = []; let custId = 1000;
  const start = new Date(); start.setDate(start.getDate()-days+1);

  for (let d=0; d<days; d++){
    const date = new Date(start.getTime() + d*86400000);
    const ymd = date.toISOString().slice(0,10);
    const dayCount = Math.round(rand(avgTxPerDay*0.85, avgTxPerDay*1.15));
    const dayBaskets = [];
    for(let t=0;t<dayCount;t++){
      const id = `${ymd}-${t+1}`;
      const nItems = Math.max(1, Math.round(rand(2,5)));
      const items=[];
      for(let k=0;k<nItems;k++){
        const sku=pick(DEMO_SKUS), qty=Math.max(1,Math.round(rand(1,3)));
        items.push({sku, qty, price: UNIT_PRICE[sku]});
        inventory[sku].stock = Math.max(0, inventory[sku].stock - qty);
      }
      const subtotal = items.reduce((s,i)=> s + i.qty*i.price, 0);
      const tax = subtotal*0.07, total=subtotal+tax;
      const existing = Math.random()<0.6 ? pick(customers) : null;
      const cust = existing || (customers.push({id:custId++, visits:0, seg:pick(['Family','Student','Professional','Senior'])}), customers.at(-1));
      cust.visits++;
      const tx = { id, date:ymd, time:`${String(Math.floor(rand(8,21))).padStart(2,'0')}:${String(Math.floor(rand(0,60))).padStart(2,'0')}`,
        items, subtotal:+subtotal.toFixed(2), tax:+tax.toFixed(2), total:+total.toFixed(2),
        tender: pick(['CASH','CARD','WALLET']), basket_id:id, customer_id:cust.id };
      transactions.push(tx); dayBaskets.push(tx);
      items.forEach(it=>{
        lineItems.push({
          transaction_id:id, basket_id:id, date:ymd, time:tx.time, sku:it.sku, qty:it.qty,
          price:it.price.toFixed(2), line_total:(it.qty*it.price).toFixed(2), tender:tx.tender, store_id:'RDU-001'
        });
      });
    }
    basketsByDay.push({date: ymd, baskets: dayBaskets});
  }
  return { transactions, lineItems, inventory, customers, basketsByDay };
}

// ===== Pages
function Overview({ state }) {
  const today = useMemo(() => {
    const d = todayISO();
    const todays = state.transactions.filter(t=> t.date===d);
    const tx=todays.length;
    const sales=todays.reduce((s,t)=> s+t.total, 0);
    const items = todays.flatMap(t=>t.items);
    const bySku={}; items.forEach(i=> bySku[i.sku]=(bySku[i.sku]||0)+i.qty);
    const top = Object.entries(bySku).sort((a,b)=>b[1]-a[1])[0] || ['—',0];
    const basketAvg = tx? sales/tx : 0;
    const mb = (tx*KB_PER_TX/1024);
    const estPayout = mb*USD_PER_MB*STORE_SHARE;
    return { tx, sales, basketAvg, topSku:top[0], topUnits:top[1], mb:+mb.toFixed(1), payout:Math.round(estPayout) };
  }, [state.transactions]);

  const last7 = useMemo(()=> state.basketsByDay.slice(-7), [state.basketsByDay]);
  const series = useMemo(()=>{
    const labels=last7.map(d=>d.date.slice(5));
    const sales=last7.map(d=> Math.round(d.baskets.reduce((s,t)=>s+t.total,0)));
    const txs=last7.map(d=> d.baskets.length);
    return {labels, sales, txs};
  }, [last7]);
  const avg7d = useMemo(()=>{
    const s = series.sales.reduce((a,b)=>a+b,0)/(series.sales.length||1);
    const t = series.txs.reduce((a,b)=>a+b,0)/(series.txs.length||1);
    return {sales:Math.round(s), tx:Math.round(t)};
  }, [series]);

  const topSkus = useMemo(()=>{
    const d=todayISO();
    const rows = state.transactions.filter(t=>t.date===d).flatMap(t=>t.items);
    const agg={}; rows.forEach(r=> agg[r.sku]=(agg[r.sku]||0)+r.qty);
    const pairs = Object.entries(agg).sort((a,b)=>b[1]-a[1]).slice(0,5);
    return {labels:pairs.map(p=>p[0]), units:pairs.map(p=>p[1])};
  }, [state.transactions]);

  return (
    <section>
      <div className="d-flex justify-content-between align-items-center mb-2">
        <div>
          <div className="h5 fw-bold m-0">Store Command Center</div>
          <div className="text-secondary">Today’s performance, AI insights, and monetization at a glance.</div>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-6 col-lg-3"><KPI title="Sales Today" main={money(today.sales)} sub={`vs avg ${money(avg7d.sales)}`} /></div>
        <div className="col-6 col-lg-3"><KPI title="Transactions" main={fmt.format(today.tx)} sub={`Avg basket ${money(today.basketAvg)}`} /></div>
        <div className="col-6 col-lg-3"><KPI title="Top SKU (units)" main={today.topSku} sub={`${fmt.format(today.topUnits)} units`} /></div>
        <div className="col-6 col-lg-3"><KPI title="Data Contributed" main={`${today.mb} MB`} sub={`Est. payout ${money(today.payout)}`} /></div>
      </div>

      <div className="row g-3 mt-1">
        <div className="col-12 col-lg-8">
          <Card title="7-day Sales & Transactions" subtitle="Rolling window">
            <ChartBox type="line"
              data={{ labels:series.labels, datasets:[
                {label:'Sales ($)', data:series.sales, tension:.35},
                {label:'Transactions', data:series.txs, tension:.35}
              ]}}
              options={{ plugins:{legend:{position:'bottom'}}, scales:{y:{beginAtZero:true}} }}
            />
          </Card>
        </div>
        <div className="col-12 col-lg-4">
          <Card title="Top SKUs Today" subtitle="Units sold">
            <ChartBox type="bar"
              data={{ labels:topSkus.labels, datasets:[{label:'Units', data:topSkus.units}] }}
              options={{ plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true}} }}
            />
          </Card>
        </div>
      </div>

      <div className="row g-3 mt-1">
        <div className="col-12 col-xl-6">
          <Card title="AI Highlights">
            <ul className="mt-2">
              <li>Peak today: {pick(["12:00–13:00","17:00–18:00","18:00–19:00"])}</li>
              <li>Restock soon: {pick(DEMO_SKUS)} & {pick(DEMO_SKUS)} (below threshold)</li>
              <li>Bundle idea: {pick(["BREAD + BUTTER","COFFEE + PASTRY","MILK + CEREAL"])}</li>
            </ul>
          </Card>
        </div>
        <div className="col-12 col-xl-6">
          <Card title="Monetization Snapshot" subtitle="Your data → MB → $ share">
            <ChartBox type="doughnut"
              data={{ labels:['Store Share','Aurelo Share'],
                datasets:[{ data:[Math.round(today.payout), Math.round(today.payout/STORE_SHARE - today.payout)] }] }}
              options={{ plugins:{legend:{position:'bottom'}} }}
            />
          </Card>
        </div>
      </div>
    </section>
  );
}

function Transactions({ state, setState }) {
  const [q,setQ]=useState(""), [from,setFrom]=useState(""), [to,setTo]=useState(""), [sku,setSku]=useState("");
  const rows = useMemo(()=>{
    let r=state.lineItems;
    if(from) r=r.filter(x=>x.date>=from);
    if(to) r=r.filter(x=>x.date<=to);
    if(sku) r=r.filter(x=>x.sku===sku);
    if(q) r=r.filter(x=> Object.values(x).some(v=> String(v).toLowerCase().includes(q.toLowerCase())));
    return r;
  },[state.lineItems,q,from,to,sku]);

  const exportCSV = () => {
    if(!rows.length) return;
    const cols = Object.keys(rows[0]);
    const esc = (v)=>`"${String(v??"").replaceAll('"','""')}"`;
    const csv = [cols.join(","), ...rows.map(r=> cols.map(c=>esc(r[c])).join(","))].join("\n");
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"})); a.download="store_transactions.csv"; a.click(); URL.revokeObjectURL(a.href);
  };

  const onImport = (file)=>{
    if(!file) return;
    Papa.parse(file, { header:true, skipEmptyLines:true,
      complete:(res)=>{
        const merged = res.data.concat(state.lineItems);
        const next = {...state, lineItems: merged};
        setState(next);
        localStorage.setItem("aurelo_store_demo", JSON.stringify(next));
      }
    });
  };

  return (
    <section>
      <Header title="Transactions" subtitle="Search, filter, and export line items.">
        <label className="btn btn-ghost btn-sm">
          <input type="file" accept=".csv,text/csv" hidden onChange={(e)=> onImport(e.target.files?.[0])}/>
          <i className="bi bi-cloud-upload"></i> Import CSV
        </label>
        <button className="btn btn-brand btn-sm" onClick={exportCSV}><i className="bi bi-download"></i> Export CSV</button>
      </Header>

      <div className="row g-2 align-items-end">
        <div className="col-12 col-md-3">
          <label className="form-label">Search</label>
          <input className="form-control" value={q} onChange={(e)=>setQ(e.target.value)} placeholder="SKU, tender…" />
        </div>
        <div className="col-6 col-md-2">
          <label className="form-label">From</label>
          <input type="date" className="form-control" value={from} onChange={(e)=>setFrom(e.target.value)} />
        </div>
        <div className="col-6 col-md-2">
          <label className="form-label">To</label>
          <input type="date" className="form-control" value={to} onChange={(e)=>setTo(e.target.value)} />
        </div>
        <div className="col-6 col-md-2">
          <label className="form-label">SKU</label>
          <select className="form-select" value={sku} onChange={(e)=>setSku(e.target.value)}>
            <option value="">All</option>
            {DEMO_SKUS.map(s=> <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>

      <Table rows={rows} />
    </section>
  );
}

function Inventory({ state, setState }) {
  const perf = useMemo(()=>{
    const map={}; DEMO_SKUS.forEach(s=>map[s]=0);
    state.transactions.forEach(t=> t.items.forEach(i=> map[i.sku]+=i.qty));
    const pairs = Object.entries(map).sort((a,b)=>b[1]-a[1]);
    return { labels:pairs.map(p=>p[0]), units:pairs.map(p=>p[1]) };
  },[state.transactions]);

  const last7Sold = useMemo(()=>{
    const recent = state.transactions.slice(-Math.min(7*200, state.transactions.length));
    const m={}; DEMO_SKUS.forEach(s=>m[s]=0);
    recent.forEach(t=> t.items.forEach(i=> m[i.sku]+=i.qty));
    return m;
  },[state.transactions]);

  const restockRows = useMemo(()=>{
    return DEMO_SKUS.map(sku=>{
      const s=state.inventory[sku];
      const suggest = Math.max(0, last7Sold[sku]*2 - s.stock, s.reorder_threshold*2 - s.stock);
      return { sku, stock:s.stock, sold7d:last7Sold[sku], suggest:Math.max(0, Math.round(suggest)) };
    });
  },[state.inventory,last7Sold]);

  return (
    <section>
      <Header title="Inventory & Restock" subtitle="Top sellers, slow movers, alerts, and reorder plan.">
        <button className="btn btn-ghost btn-sm" onClick={()=>{
          const rows = restockRows.map(r=>({sku:r.sku, reorder_qty:r.suggest}));
          if(!rows.length) return;
          const cols = Object.keys(rows[0]); const esc=v=>`"${String(v??"").replaceAll('"','"')}"`;
          const csv = [cols.join(","), ...rows.map(r=> cols.map(c=>`"${r[c]}"`).join(","))].join("\n");
          const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
          a.download="reorder_plan.csv"; a.click(); URL.revokeObjectURL(a.href);
        }}><i className="bi bi-download"></i> Export Reorder CSV</button>

        <button className="btn btn-ghost btn-sm" onClick={()=>{
          const next = {...state, inventory:{...state.inventory}};
          DEMO_SKUS.forEach(s=>{
            next.inventory[s] = {...next.inventory[s], stock: Math.max(0, next.inventory[s].stock - Math.round(rand(10,70)))};
          });
          setState(next); localStorage.setItem("aurelo_store_demo", JSON.stringify(next));
        }}><i className="bi bi-magic"></i> Simulate Week</button>
      </Header>

      <div className="row g-3">
        <div className="col-12 col-xl-7">
          <Card title="SKU Performance (30 days)">
            <ChartBox type="bar"
              data={{ labels:perf.labels, datasets:[{label:'Units (30d)', data:perf.units}] }}
              options={{ plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true}} }}
            />
          </Card>
        </div>
        <div className="col-12 col-xl-5">
          <Card title="Restock Suggestions" subtitle="Based on sell-through & thresholds">
            <div className="table-wrap" style={{maxHeight:260}}>
              <table className="table table-sm align-middle mb-0">
                <thead className="table-light"><tr><th>SKU</th><th>Stock</th><th>7d Sold</th><th>Suggest</th><th></th></tr></thead>
                <tbody>
                  {restockRows.map(r=>(
                    <tr key={r.sku}>
                      <td>{r.sku}</td><td>{r.stock}</td><td>{r.sold7d}</td>
                      <td><input className="form-control form-control-sm" type="number" min={0} defaultValue={r.suggest}/></td>
                      <td className="text-end">
                        <button className="btn btn-sm btn-outline-primary" onClick={(e)=>{
                          const qty = Number(e.currentTarget.closest("tr").querySelector("input").value)||0;
                          if(qty<=0) return;
                          const next = {...state, inventory:{...state.inventory, [r.sku]:{...state.inventory[r.sku], stock: state.inventory[r.sku].stock + qty}}};
                          setState(next); localStorage.setItem("aurelo_store_demo", JSON.stringify(next));
                          alert(`Reorder placed for ${qty} units of ${r.sku}.`);
                        }}>Order</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}

function Customers({ state }) {
  const segments = useMemo(()=>{
    const segs = state.customers.reduce((m,c)=> (m[c.seg]=(m[c.seg]||0)+1, m), {});
    return Object.entries(segs);
  },[state.customers]);

  const retention = useMemo(()=>{
    const b={"1–2":0,"3–5":0,"6–10":0,"11+":0};
    state.customers.forEach(c=>{
      const v=c.visits;
      if(v<=2) b["1–2"]++; else if(v<=5) b["3–5"]++; else if(v<=10) b["6–10"]++; else b["11+"]++;
    });
    return b;
  },[state.customers]);

  const pairs = ["BREAD + BUTTER","MILK + CEREAL","COFFEE + PASTRY","CHIPS + SODA","PASTA + SAUCE"];

  return (
    <section>
      <Header title="Customers & Loyalty" subtitle="Segments, retention, and basket patterns." />
      <div className="row g-3">
        <div className="col-12 col-xl-4">
          <Card title="Segments">
            <ul className="mt-2">{segments.map(([k,v])=> <li key={k}><span className="badge badge-soft me-2">{k}</span> {v} customers</li>)}</ul>
          </Card>
        </div>
        <div className="col-12 col-xl-4">
          <Card title="Retention & Visit Frequency">
            <ChartBox type="bar"
              data={{ labels:Object.keys(retention), datasets:[{label:'Customers', data:Object.values(retention)}] }}
              options={{ plugins:{legend:{display:false}}, scales:{y:{beginAtZero:true}} }}
            />
          </Card>
        </div>
        <div className="col-12 col-xl-4">
          <Card title="Basket Pairings" subtitle="Frequently bought together">
            <ul className="mt-2">{pairs.map(p=> <li key={p}>{p}</li>)}</ul>
          </Card>
        </div>
      </div>
    </section>
  );
}

function Promotions() {
  const [promos,setPromos]=useState(()=> JSON.parse(localStorage.getItem("store_promos")||"[]"));
  const [sim,setSim]=useState(null);
  useEffect(()=> localStorage.setItem("store_promos", JSON.stringify(promos)), [promos]);
  const simulate=()=>{
    const base=Math.round(rand(8000,10000));
    const uplift=Math.round(base*rand(0.05,0.18));
    setSim({base,uplift});
  };
  return (
    <section>
      <Header title="Promotions" subtitle="Create, simulate, and schedule store promos.">
        <button className="btn btn-ghost btn-sm" onClick={simulate}><i className="bi bi-graph-up-arrow"></i> Simulate Uplift</button>
        <button className="btn btn-brand btn-sm" onClick={()=> setPromos([{title:'Weekend Bundle',skus:'COFFEE,PASTRY',discount:'-10%',dates:'Fri–Sun',status:'Scheduled'}, ...promos])}>
          <i className="bi bi-plus"></i> New Promo
        </button>
      </Header>
      <div className="row g-3">
        <div className="col-12 col-xl-6">
          <Card title="Active & Scheduled">
            <div className="table-wrap mt-2">
              <table className="table table-sm align-middle mb-0">
                <thead className="table-light"><tr><th>Title</th><th>SKU(s)</th><th>Discount</th><th>Dates</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {promos.map((p,i)=>(
                    <tr key={i}>
                      <td><input className="form-control form-control-sm" defaultValue={p.title} onChange={e=> (p.title=e.target.value, setPromos([...promos]))}/></td>
                      <td><input className="form-control form-control-sm" defaultValue={p.skus} onChange={e=> (p.skus=e.target.value, setPromos([...promos]))}/></td>
                      <td><input className="form-control form-control-sm" defaultValue={p.discount} onChange={e=> (p.discount=e.target.value, setPromos([...promos]))}/></td>
                      <td><input className="form-control form-control-sm" defaultValue={p.dates} onChange={e=> (p.dates=e.target.value, setPromos([...promos]))}/></td>
                      <td>
                        <select className="form-select form-select-sm" defaultValue={p.status} onChange={e=> (p.status=e.target.value, setPromos([...promos]))}>
                          {["Scheduled","Active","Paused","Ended"].map(s=> <option key={s}>{s}</option>)}
                        </select>
                      </td>
                      <td className="text-end"><button className="btn btn-sm btn-outline-danger" onClick={()=> (promos.splice(i,1), setPromos([...promos]))}><i className="bi bi-trash"></i></button></td>
                    </tr>
                  ))}
                  {promos.length===0 && <tr><td colSpan={6} className="text-secondary">No promos yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
        <div className="col-12 col-xl-6">
          <Card title="Uplift Projection" subtitle="Estimated sales impact from promotions">
            {sim ? (
              <ChartBox type="bar" data={{ labels:["Base","With Promo"], datasets:[{label:"Projected Sales ($)", data:[sim.base, sim.base+sim.uplift]}] }}
                options={{ plugins:{legend:{position:'bottom'}}, scales:{y:{beginAtZero:true}} }} />
            ) : <div className="text-secondary">Run a simulation to see the chart.</div>}
          </Card>
        </div>
      </div>
    </section>
  );
}

function Payouts({ state }) {
  const mbMonth = useMemo(()=>{
    const month=new Date().toISOString().slice(0,7);
    const monthTx = state.transactions.filter(t=> t.date.slice(0,7)===month);
    return ((monthTx.length*KB_PER_TX)/1024).toFixed(1);
  },[state.transactions]);
  const est = useMemo(()=> Math.round(mbMonth*USD_PER_MB*STORE_SHARE), [mbMonth]);
  const ledger = useMemo(()=>{
    const rows=[]; for(let m=5;m>=0;m--){
      const dt=new Date(); dt.setMonth(dt.getMonth()-m, 28);
      const label=dt.toLocaleString("en-US",{month:"short",year:"numeric"});
      const mb=Math.round(rand(280,520)*10)/10;
      const val=Math.round(mb*USD_PER_MB*STORE_SHARE);
      rows.push({date:dt.toISOString().slice(0,10), period:label, mb, usd:val, status:m?'Paid':'Pending'});
    } return rows;
  },[]);
  const exportCsv=()=>{
    const cols=["date","period","mb","usd","status"];
    const esc=v=>`"${String(v??"").replaceAll('"','""')}"`;
    const csv=[cols.join(","), ...ledger.map(r=> cols.map(c=>esc(r[c])).join(","))].join("\n");
    const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
    a.download="payout_ledger.csv"; a.click(); URL.revokeObjectURL(a.href);
  };
  return (
    <section>
      <Header title="Payouts & Data Monetization" subtitle="See MB contributions and revenue share.">
        <button className="btn btn-ghost btn-sm" onClick={exportCsv}><i className="bi bi-download"></i> Export Ledger</button>
      </Header>
      <div className="row g-3">
        <div className="col-12 col-xl-5">
          <Card title="Summary">
            <ul className="mt-2">
              <li>MB this month: <strong>{mbMonth}</strong></li>
              <li>Est. payout: <strong>{money(est)}</strong></li>
              <li>Next payout date: <strong>{new Date(new Date().setDate(28)).toISOString().slice(0,10)}</strong></li>
            </ul>
            <div className="small text-secondary">Pricing assumes $/MB contract rate and store share.</div>
          </Card>
        </div>
        <div className="col-12 col-xl-7">
          <Card title="Payout Ledger">
            <div className="table-wrap" style={{maxHeight:260}}>
              <table className="table table-sm mb-0">
                <thead className="table-light"><tr><th>Date</th><th>Period</th><th>MB</th><th>$</th><th>Status</th></tr></thead>
                <tbody>{ledger.map((r,i)=>(<tr key={i}><td>{r.date}</td><td>{r.period}</td><td>{r.mb}</td><td>{money(r.usd)}</td><td>{r.status}</td></tr>))}</tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}

function DataQuality() {
  const rows = Array.from({length:5}).map((_,i)=>{
    const dt=new Date(Date.now()-i*6*3600*1000);
    return { time:dt.toISOString().replace("T"," ").slice(0,19), source:pick(["POS","S3","Ecom","Partner API"]),
      r:Math.round(rand(400,900)), mb:(Math.round(rand(1.2,3.2)*10)/10).toFixed(1), status: i===1?'Warning':'OK' };
  });
  const issues=[
    "Schema: transaction_id, basket_id, date, time, sku, qty, price, tender ✔",
    "No duplicate keys detected ✔",
    'Warning: 1 file missing optional column "cashier_id"',
  ];
  return (
    <section>
      <Header title="Data Quality" subtitle="File freshness, schema checks, and alerts." />
      <div className="row g-3">
        <div className="col-12 col-xl-6">
          <Card title="Ingestion Status">
            <div className="table-wrap">
              <table className="table table-sm mb-0">
                <thead className="table-light"><tr><th>Time</th><th>Source</th><th>Rows</th><th>MB</th><th>Status</th></tr></thead>
                <tbody>{rows.map((r,i)=>(
                  <tr key={i}><td>{r.time}</td><td>{r.source}</td><td>{r.r}</td><td>{r.mb}</td>
                    <td><span className={`badge ${r.status==='OK'?'text-bg-success':'text-bg-warning'}`}>{r.status}</span></td></tr>
                ))}</tbody>
              </table>
            </div>
            <div className="small text-secondary mt-2">Alert if no data received in 24h.</div>
          </Card>
        </div>
        <div className="col-12 col-xl-6">
          <Card title="Schema & Validation"><ul className="mt-2">{issues.map((t,i)=> <li key={i}>{t}</li>)}</ul></Card>
        </div>
      </div>
    </section>
  );
}

function MagentaAI({ state }) {
  const [q,setQ]=useState(""), [ans,setAns]=useState("—"), [lat,setLat]=useState("—"), [tok,setTok]=useState("—"), [route,setRoute]=useState("—");
  const series7 = useMemo(()=>{
    const last7 = state.basketsByDay.slice(-7);
    const labels = last7.map(d=>d.date.slice(5));
    const last = last7.at(-1)?.baskets.reduce((s,t)=> s+t.total, 0) || 8000;
    const base = last/1.1;
    const forecast = labels.map((_,i)=> Math.round(base*(1 + 0.02*i + (Math.random()-0.5)*0.04)));
    return {labels, forecast};
  },[state.basketsByDay]);
  const recs=[
    "Reorder EGGS (stock < threshold; 7d velocity up 12%).",
    "Bundle COFFEE + PASTRY 7–10 AM; expected +10% uplift.",
    "Schedule extra cashier 17:00–19:00 (peak).",
  ];
  const answer = (s)=>{
    s=s.toLowerCase();
    if(/top.*sku|best.*seller/.test(s)){
      const map={}; DEMO_SKUS.forEach(x=>map[x]=0);
      state.transactions.forEach(t=> t.items.forEach(i=> map[i.sku]+=i.qty));
      const top = Object.entries(map).sort((a,b)=>b[1]-a[1])[0]?.[0] || "—";
      return `Top SKU (30d): ${top}.`;
    }
    if(/stock.*out|restock|re.?order/.test(s)){
      const risky = DEMO_SKUS.filter(x=> state.inventory[x].stock < state.inventory[x].reorder_threshold).slice(0,3);
      return `Likely to stock out soon: ${risky.join(", ") || "none"} (consider reorder).`;
    }
    if(/payout|mb|moneti/.test(s)){
      const d=todayISO(); const todays = state.transactions.filter(t=>t.date===d).length;
      const mb=(todays*KB_PER_TX)/1024; const est=Math.round(mb*USD_PER_MB*STORE_SHARE);
      return `Estimated daily MB: ${mb.toFixed(1)} MB; Estimated payout today: ${money(est)}.`;
    }
    if(/forecast|sell|next/.test(s)) return "Sales expected to peak between 5–7 PM; weekend uplift +8–12% vs weekdays.";
    return "Try: top SKUs, restock suggestions, payout estimate, or sales forecast.";
  };
  const ask=()=>{
    if(!q.trim()) return;
    setLat(Math.round(rand(120,280))); setTok(Math.round(rand(80,220))); setRoute(pick(["US-East","US-West"]));
    setTimeout(()=> setAns(answer(q)), 280);
  };
  return (
    <section>
      <Header title="Magenta AI — Your Store Model" subtitle="Ask natural questions. See forecasts & recommendations." />
      <div className="row g-3">
        <div className="col-12 col-xl-6">
          <Card>
            <label className="form-label">Ask a question</label>
            <textarea className="form-control" rows={4} placeholder="Which SKUs will stock out by Friday?" value={q} onChange={(e)=>setQ(e.target.value)} />
            <div className="d-flex gap-2 mt-2">
              <button className="btn btn-brand" onClick={ask}><i className="bi bi-stars"></i> Ask</button>
              <button className="btn btn-ghost" onClick={()=>{setQ(""); setAns("—"); setLat("—"); setTok("—"); setRoute("—");}}>Clear</button>
            </div>
            <div className="mt-3">
              <div className="fw-bold">Answer</div>
              <pre className="code" style={{minHeight:140}}>{ans}</pre>
              <div className="row g-2 mt-1">
                <div className="col"><KPI small title="Latency (ms)" main={lat}/></div>
                <div className="col"><KPI small title="Token Est." main={tok}/></div>
                <div className="col"><KPI small title="Route" main={route}/></div>
              </div>
            </div>
          </Card>
        </div>
        <div className="col-12 col-xl-6">
          <Card title="7-day Forecast">
            <ChartBox type="line"
              data={{ labels:series7.labels, datasets:[{label:'Projected Sales ($)', data:series7.forecast, tension:.35}] }}
              options={{ plugins:{legend:{position:'bottom'}}, scales:{y:{beginAtZero:false}} }}
            />
            <div className="fw-bold mt-3">Recommendations</div>
            <ul className="mt-2">{recs.map(r=> <li key={r}>{r}</li>)}</ul>
          </Card>
        </div>
      </div>
    </section>
  );
}

function Staff() {
  const days=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
  const [rows,setRows]=useState(()=> days.map(d=>({day:d, open:"08:00", close:"21:00", peak:Math.round(rand(3,6)), notes:""})));
  const suggest=()=> setRows(prev=> prev.map(r=> ({...r, peak: ["Fri","Sat"].includes(r.day)? Math.max(r.peak, r.peak+1): r.peak})));
  const exportCsv=()=>{
    const cols=["day","open","close","staff_peak","notes"];
    const csv=[cols.join(","), ...rows.map(r=> [r.day,r.open,r.close,r.peak,r.notes].map(v=>`"${v}"`).join(","))].join("\n");
    const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
    a.download="staff_schedule.csv"; a.click(); URL.revokeObjectURL(a.href);
  };
  return (
    <section>
      <Header title="Staff Scheduling" subtitle="Plan shifts based on sales patterns.">
        <button className="btn btn-ghost btn-sm" onClick={suggest}><i className="bi bi-lightning"></i> Suggest Staffing</button>
        <button className="btn btn-ghost btn-sm" onClick={exportCsv}><i className="bi bi-download"></i> Export</button>
      </Header>
      <Card>
        <div className="table-wrap">
          <table className="table table-sm align-middle mb-0">
            <thead className="table-light"><tr><th>Day</th><th>Open</th><th>Close</th><th>Staff Needed (peak)</th><th>Notes</th></tr></thead>
            <tbody>
              {rows.map((r,i)=>(
                <tr key={r.day}>
                  <td>{r.day}</td>
                  <td><input className="form-control form-control-sm" value={r.open} onChange={e=> (r.open=e.target.value, setRows([...rows]))}/></td>
                  <td><input className="form-control form-control-sm" value={r.close} onChange={e=> (r.close=e.target.value, setRows([...rows]))}/></td>
                  <td><input type="number" className="form-control form-control-sm" min={1} value={r.peak} onChange={e=> (r.peak=Number(e.target.value||1), setRows([...rows]))}/></td>
                  <td><input className="form-control form-control-sm" value={r.notes} onChange={e=> (r.notes=e.target.value, setRows([...rows]))}/></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </section>
  );
}

function Tasks() {
  const [tasks,setTasks]=useState(()=> JSON.parse(localStorage.getItem("store_tasks")||"[]"));
  useEffect(()=> localStorage.setItem("store_tasks", JSON.stringify(tasks)),[tasks]);
  return (
    <section>
      <Header title="Tasks" subtitle="Daily operations and reminders.">
        <button className="btn btn-brand btn-sm" onClick={()=> setTasks([{title:'Front shelf reset', priority:'Medium', due:todayISO(), status:'Open'}, ...tasks])}><i className="bi bi-plus"></i> Add Task</button>
      </Header>
      <Card>
        <div className="table-wrap">
          <table className="table table-sm mb-0">
            <thead className="table-light"><tr><th>Task</th><th>Priority</th><th>Due</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {tasks.map((t,i)=>(
                <tr key={i}>
                  <td><input className="form-control form-control-sm" defaultValue={t.title} onChange={e=> (t.title=e.target.value, setTasks([...tasks]))}/></td>
                  <td><select className="form-select form-select-sm" defaultValue={t.priority} onChange={e=> (t.priority=e.target.value, setTasks([...tasks]))}>{["Low","Medium","High"].map(p=> <option key={p}>{p}</option>)}</select></td>
                  <td><input className="form-control form-control-sm" type="date" defaultValue={t.due||""} onChange={e=> (t.due=e.target.value, setTasks([...tasks]))}/></td>
                  <td><select className="form-select form-select-sm" defaultValue={t.status} onChange={e=> (t.status=e.target.value, setTasks([...tasks]))}>{["Open","In Progress","Done"].map(s=> <option key={s}>{s}</option>)}</select></td>
                  <td className="text-end"><button className="btn btn-sm btn-outline-danger" onClick={()=> (tasks.splice(i,1), setTasks([...tasks]))}><i className="bi bi-trash"></i></button></td>
                </tr>
              ))}
              {tasks.length===0 && <tr><td colSpan={5} className="text-secondary">No tasks yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </section>
  );
}

function Reports({ state }) {
  const last7 = useMemo(()=> state.basketsByDay.slice(-7), [state.basketsByDay]);
  const sales7 = last7.map(d=> Math.round(d.baskets.reduce((s,t)=> s+t.total,0)));
  const avgSales = Math.round(sales7.reduce((a,b)=>a+b,0)/(sales7.length||1));
  const tx7 = last7.map(d=> d.baskets.length);
  const avgTx = Math.round(tx7.reduce((a,b)=>a+b,0)/(tx7.length||1));

  const d=todayISO(); const todays=state.transactions.filter(t=>t.date===d);
  const items=todays.flatMap(t=>t.items); const bySku={}; items.forEach(i=> bySku[i.sku]=(bySku[i.sku]||0)+i.qty);
  const top=Object.entries(bySku).sort((a,b)=>b[1]-a[1])[0]?.[0] || "—";
  const payout = (()=>{ const tx=todays.length; const mb=(tx*KB_PER_TX)/1024; return Math.round(mb*USD_PER_MB*STORE_SHARE); })();

  const exportJSON=()=>{
    const json={ generated_at:new Date().toISOString(), store:"RDU-001", avg7d:{sales:avgSales, tx:avgTx}, today:{top_sku:top, payout} };
    const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([JSON.stringify(json,null,2)],{type:"application/json"}));
    a.download="store_kpis.json"; a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <section>
      <Header title="Reports" subtitle="Print-ready weekly digest & KPI export.">
        <button className="btn btn-brand btn-sm" onClick={()=> window.print()}><i className="bi bi-printer"></i> Print / Save PDF</button>
        <button className="btn btn-ghost btn-sm" onClick={exportJSON}><i className="bi bi-download"></i> Export KPIs JSON</button>
      </Header>
      <Card>
        <h5 className="fw-bold">Aurelo Store — Weekly Summary</h5>
        <p>Snapshot of sales, transactions, top SKUs, and data monetization.</p>
        <hr/>
        <div className="row g-3">
          <div className="col-md"><KPI title="7d Sales Avg" main={money(avgSales)}/></div>
          <div className="col-md"><KPI title="7d Tx Avg" main={fmt.format(avgTx)}/></div>
          <div className="col-md"><KPI title="Top SKU" main={top}/></div>
          <div className="col-md"><KPI title="MB → $ (est.)" main={money(payout)}/></div>
        </div>
        <div className="mt-3">
          <div className="fw-bold">Notes</div>
          <ul>
            <li>Data derived from local demo; connect POS for live metrics.</li>
            <li>Magenta AI provides store-specific forecasts & actions.</li>
            <li>Promotions can be scheduled ahead of peak periods.</li>
          </ul>
        </div>
      </Card>
    </section>
  );
}

function Settings({ setTheme, resetDemo, user, setUser }) {
  const [themeVal, setThemeVal] = useState(localStorage.getItem("theme") || "light");
  const [posKey, setPosKey] = useState(localStorage.getItem("pos_key") || "");

  return (
    <section>
      <Header title="Settings" subtitle="Store profile, POS, theme, and session." />
      <Card>
        <div className="row g-3">
          <div className="col-md-4">
            <label className="form-label">Theme</label>
            <select className="form-select" value={themeVal} onChange={(e)=>{ setThemeVal(e.target.value); localStorage.setItem("theme", e.target.value); setTheme(e.target.value); }}>
              <option value="light">Light</option><option value="dark">Dark</option>
            </select>
          </div>
          <div className="col-md-4">
            <label className="form-label">POS Integration Key</label>
            <input className="form-control" value={posKey} onChange={(e)=> setPosKey(e.target.value)} placeholder="•••••••••• (demo)"/>
          </div>
          <div className="col-md-4 d-grid align-items-end">
            <button className="btn btn-brand mt-md-4" onClick={()=>{ localStorage.setItem("pos_key", posKey); alert("Settings applied."); }}>Apply</button>
          </div>
        </div>
        <hr/>
        <div className="d-flex gap-2">
          <button className="btn btn-ghost" onClick={resetDemo}>Reset Local Demo</button>
          <button className="btn btn-danger" onClick={()=> setUser(null)}>Logout</button>
        </div>
      </Card>
    </section>
  );
}

// ===== Login
function Login({ onLogin }) {
  const [storeId, setStoreId] = useState("RDU-001");
  const [user, setUser] = useState("manager@store.com");
  const [pass, setPass] = useState("");

  return (
    <section className="auth">
      <div className="card card-soft shadow-sm" style={{maxWidth:520, width:"100%"}}>
        <div className="card-body p-4 p-md-5">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <div className="brand"><span className="brand-dot"></span><span>Aurelo Data</span></div>
            <span className="pill">Store Portal</span>
          </div>
          <h1 className="h4 fw-bold mb-1">Sign in to your store</h1>
          <p className="text-secondary">Self-service analytics, AI, payouts, and operations.</p>

          <div className="row g-2">
            <div className="col-12">
              <label className="form-label">Store ID</label>
              <input className="form-control" value={storeId} onChange={e=>setStoreId(e.target.value)} placeholder="e.g., RDU-001"/>
            </div>
            <div className="col-12">
              <label className="form-label">Manager Username</label>
              <input className="form-control" value={user} onChange={e=>setUser(e.target.value)} placeholder="you@store.com"/>
            </div>
            <div className="col-12">
              <label className="form-label">Password</label>
              <input type="password" className="form-control" value={pass} onChange={e=>setPass(e.target.value)} placeholder="••••••••"/>
            </div>
            <div className="col-12 d-grid mt-2">
              <button className="btn btn-brand" onClick={()=> onLogin({ storeId, user })}>Sign in</button>
            </div>
          </div>

          <div className="mt-3 small text-secondary">
            Demo tip: any credentials sign in locally. Example: Store <code>RDU-001</code> • User <code>monish</code>
          </div>
        </div>
      </div>
    </section>
  );
}

// ===== App shell
export default function App(){
  const [user,setUser]=useState(()=> {
    const keep = localStorage.getItem("authed")==="1";
    if(!keep) return null;
    return { storeId: localStorage.getItem("store_id")||"RDU-001", user: localStorage.getItem("user_name")||"user" };
  });

  const [state,setState]=useState(()=> JSON.parse(localStorage.getItem("aurelo_store_demo")||"null") || genDemoData(30,220));
  useEffect(()=> localStorage.setItem("aurelo_store_demo", JSON.stringify(state)), [state]);

  const [page,setPage]=useState("overview");
  const [theme,setTheme]=useState(localStorage.getItem("theme")||"light");
  useEffect(()=>{
    if(theme==="dark"){
      document.body.style.background="#0f0f12";
      document.body.style.color="#f1f3f5";
      document.querySelectorAll(".kpi").forEach(c=>{ c.style.background="#141418"; c.style.borderColor="#2a2a30"; });
      document.querySelectorAll(".sidebar,.topbar").forEach(c=>{ c.style.background="#101016"; c.style.borderColor="#2a2a30"; });
    } else {
      document.body.style.background="#fff";
      document.body.style.color="#0f0f12";
      document.querySelectorAll(".kpi").forEach(c=>{ c.style.background="#fff"; c.style.borderColor="#e9ecef"; });
      document.querySelectorAll(".sidebar,.topbar").forEach(c=>{ c.style.background="#fff"; c.style.borderColor="#e9ecef"; });
    }
  },[theme]);

  const resetDemo=()=>{
    if(!window.confirm("Reset local demo data?")) return;
    localStorage.removeItem("aurelo_store_demo"); localStorage.removeItem("store_promos"); localStorage.removeItem("store_tasks");
    setState(genDemoData(30,220));
  };

  if(!user){
    return <Login onLogin={(u)=>{ setUser(u); localStorage.setItem("authed","1"); localStorage.setItem("store_id",u.storeId); localStorage.setItem("user_name",u.user); }} />;
  }

  const NavLink = ({id, icon, label})=> (
    <a href="#/" className={`nav-link ${page===id?'active':''}`} onClick={(e)=> (e.preventDefault(), setPage(id))}>
      <i className={`bi ${icon}`}></i> {label}
    </a>
  );

  return (
    <section className="shell">
      <aside className="sidebar p-3">
        <div className="brand fs-5 mb-3"><span className="brand-dot"></span><span>Aurelo Store</span></div>
        <nav className="nav flex-column gap-1">
          <NavLink id="overview" icon="bi-speedometer2" label="Overview"/>
          <NavLink id="transactions" icon="bi-table" label="Transactions"/>
          <NavLink id="inventory" icon="bi-box-seam" label="Inventory & Restock"/>
          <NavLink id="customers" icon="bi-people" label="Customers & Loyalty"/>
          <NavLink id="promos" icon="bi-megaphone" label="Promotions"/>
          <NavLink id="payouts" icon="bi-cash-stack" label="Payouts & Monetization"/>
          <NavLink id="dataq" icon="bi-shield-check" label="Data Quality"/>
          <NavLink id="magenta" icon="bi-stars" label="Magenta AI"/>
          <NavLink id="staff" icon="bi-calendar2-week" label="Staff Scheduling"/>
          <NavLink id="tasks" icon="bi-check2-square" label="Tasks"/>
          <NavLink id="reports" icon="bi-file-earmark-bar-graph" label="Reports"/>
          <NavLink id="settings" icon="bi-gear" label="Settings"/>
        </nav>
        <div className="mt-4">
          <div className="small text-secondary">Shortcuts</div>
          <div className="d-flex flex-wrap gap-2 mt-2">
            <button className="btn btn-ghost btn-sm" onClick={()=>setPage("inventory")}>Reorder</button>
            <button className="btn btn-ghost btn-sm" onClick={()=>setPage("promos")}>New Promo</button>
            <button className="btn btn-ghost btn-sm" onClick={()=>setPage("payouts")}>Payouts</button>
          </div>
        </div>
        <div className="mt-4 border-top pt-3 small text-secondary">© Aurelo Data — Store Portal</div>
      </aside>

      <main className="content">
        <div className="topbar px-3 py-2">
          <div className="d-flex align-items-center justify-content-between">
            <div className="d-flex gap-2">
              <span className="pill">Store: <strong>{localStorage.getItem("store_id")||"RDU-001"}</strong></span>
              <span className="pill">User: <strong>{localStorage.getItem("user_name")||"user"}</strong></span>
            </div>
            <div>
              <button className="btn btn-ghost btn-sm" onClick={()=> setPage("settings")}><i className="bi bi-gear me-1"></i>Settings</button>
            </div>
          </div>
        </div>

        <div className="p-3 p-md-4">
          {page==="overview"     && <Overview state={state} />}
          {page==="transactions" && <Transactions state={state} setState={setState} />}
          {page==="inventory"    && <Inventory state={state} setState={setState} />}
          {page==="customers"    && <Customers state={state} />}
          {page==="promos"       && <Promotions />}
          {page==="payouts"      && <Payouts state={state} />}
          {page==="dataq"        && <DataQuality />}
          {page==="magenta"      && <MagentaAI state={state} />}
          {page==="staff"        && <Staff />}
          {page==="tasks"        && <Tasks />}
          {page==="reports"      && <Reports state={state} />}
          {page==="settings"     && <Settings setTheme={setTheme} resetDemo={resetDemo} user={user} setUser={setUser} />}
        </div>
      </main>
    </section>
  );
}

