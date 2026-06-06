import { useState, useEffect, useCallback } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";

// ─── Constants ────────────────────────────────────────────────────────────────
const TARGETS = { calories: 1740, protein: 101.5, fat: 60, hydration: 128, fiber: 25 };
const TODAY = () => new Date().toISOString().split("T")[0];
const fmtDate = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const fmtShort = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
const netCal = (cal, prot) => Math.round(cal - prot * 4);
const NET_TARGET = netCal(TARGETS.calories, TARGETS.protein);

const MEAL_TYPES = ["Breakfast", "Lunch", "Dinner", "Snack"];
const MEAL_COLORS = { Breakfast: "#f6c47e", Lunch: "#81b29a", Dinner: "#c4845a", Snack: "#b8a0d0" };

// ─── Storage helpers ──────────────────────────────────────────────────────────
const load = (key, fallback) => { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
const save = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch {} };

// ─── Subcomponents ────────────────────────────────────────────────────────────

function Ring({ value, max, color, size = 80, stroke = 8, children }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.min(value / max, 1);
  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: "rotate(-90deg)", position: "absolute" }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#f0ebe3" strokeWidth={stroke} />
        <circle cx={size/2} cy={size/2} r={r} fill="none"
          stroke={pct >= 1 ? "#e07a5f" : color} strokeWidth={stroke}
          strokeDasharray={`${pct * circ} ${circ}`} strokeLinecap="round"
          style={{ transition: "stroke-dasharray 0.5s ease" }} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        {children}
      </div>
    </div>
  );
}

function StatCard({ label, value, max, unit, color }) {
  const pct = Math.round((value / max) * 100);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
      <Ring value={value} max={max} color={color} size={82} stroke={8}>
        <span style={{ fontSize: 12, fontWeight: 800, color: "#3d2b1f", fontFamily: "'Playfair Display', serif" }}>{pct}%</span>
      </Ring>
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 10, color: "#9b8276", fontFamily: "Nunito, sans-serif", letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 700 }}>{label}</div>
        <div style={{ fontSize: 11, color: "#3d2b1f", fontFamily: "Nunito, sans-serif", fontWeight: 700 }}>
          {Math.round(value)}<span style={{ color: "#b8a095", fontWeight: 400 }}>/{max}{unit}</span>
        </div>
      </div>
    </div>
  );
}

function HydrationTracker({ oz, onChange }) {
  const cups = Math.round(oz / 8);
  const totalCups = 16; // 128 oz = 16 cups
  return (
    <div style={{ background: "white", borderRadius: 18, padding: "18px 16px", boxShadow: "0 2px 12px rgba(61,43,31,0.06)", border: "1px solid #f0ebe3", marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div>
          <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 16, color: "#3d2b1f" }}>💧 Hydration</div>
          <div style={{ fontSize: 11, color: "#9b8276", fontFamily: "Nunito, sans-serif" }}>Goal: 128 oz/day (NIH nursing recommendation)</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <span style={{ fontFamily: "'Playfair Display', serif", fontSize: 22, color: oz >= 128 ? "#81b29a" : "#3d2b1f" }}>{oz}</span>
          <span style={{ fontSize: 11, color: "#9b8276", fontFamily: "Nunito, sans-serif" }}>/128 oz</span>
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
        {Array.from({ length: totalCups }).map((_, i) => (
          <button key={i} onClick={() => onChange(i < cups ? (i) * 8 : (i + 1) * 8)}
            style={{
              width: 28, height: 28, borderRadius: 8, border: "none", cursor: "pointer",
              background: i < cups ? "linear-gradient(135deg,#7ec8d8,#5bb3c4)" : "#f0ebe3",
              fontSize: 14, transition: "all 0.15s", transform: i < cups ? "scale(1.05)" : "scale(1)"
            }}>
            {i < cups ? "💧" : "○"}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        {[8, 16, 32].map(amt => (
          <button key={amt} onClick={() => onChange(Math.min(128, oz + amt))} style={{
            flex: 1, padding: "8px", borderRadius: 10, border: "1.5px solid #e8ddd5",
            background: "#fdf8f4", color: "#9b8276", fontFamily: "Nunito, sans-serif",
            fontSize: 12, fontWeight: 700, cursor: "pointer"
          }}>+{amt} oz</button>
        ))}
        <button onClick={() => onChange(0)} style={{
          padding: "8px 10px", borderRadius: 10, border: "1.5px solid #f0d0c8",
          background: "#fff5f3", color: "#e07a5f", fontFamily: "Nunito, sans-serif",
          fontSize: 12, fontWeight: 700, cursor: "pointer"
        }}>Reset</button>
      </div>
    </div>
  );
}

function NursingLog({ sessions, onAdd, onDelete }) {
  const [time, setTime] = useState(() => new Date().toTimeString().slice(0, 5));
  const [duration, setDuration] = useState("10");
  const [side, setSide] = useState("Left");

  const add = () => {
    onAdd({ id: Date.now(), time, duration: parseInt(duration) || 10, side });
    setTime(new Date().toTimeString().slice(0, 5));
  };

  const gaps = sessions.length > 1
    ? sessions.slice(1).map((s, i) => {
        const a = sessions[i].time.split(":").map(Number);
        const b = s.time.split(":").map(Number);
        return Math.round(Math.abs((b[0]*60+b[1]) - (a[0]*60+a[1])));
      })
    : [];
  const avgGap = gaps.length ? Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) : null;

  return (
    <div style={{ background: "white", borderRadius: 18, padding: "18px 16px", boxShadow: "0 2px 12px rgba(61,43,31,0.06)", border: "1px solid #f0ebe3", marginBottom: 14 }}>
      <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 16, color: "#3d2b1f", marginBottom: 4 }}>🤱 Nursing Sessions</div>
      <div style={{ fontSize: 11, color: "#9b8276", fontFamily: "Nunito, sans-serif", marginBottom: 12 }}>
        Frequent nursing (every 2–3h) maintains supply via prolactin response
        {avgGap && <span style={{ color: "#c4845a", fontWeight: 700 }}> · Avg gap today: {avgGap}m</span>}
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
        <input type="time" value={time} onChange={e => setTime(e.target.value)} style={{
          flex: 1, minWidth: 100, background: "#fdf8f4", border: "1.5px solid #e8ddd5",
          borderRadius: 10, padding: "9px 10px", fontFamily: "Nunito, sans-serif", fontSize: 13, color: "#3d2b1f"
        }} />
        <input type="number" value={duration} onChange={e => setDuration(e.target.value)} placeholder="Min"
          style={{ width: 60, background: "#fdf8f4", border: "1.5px solid #e8ddd5", borderRadius: 10, padding: "9px 10px", fontFamily: "Nunito, sans-serif", fontSize: 13, color: "#3d2b1f" }} />
        {["Left","Right","Both"].map(s => (
          <button key={s} onClick={() => setSide(s)} style={{
            padding: "9px 10px", borderRadius: 10,
            border: `1.5px solid ${side===s?"#c4845a":"#e8ddd5"}`,
            background: side===s ? "#fdf0e8" : "white",
            color: side===s ? "#c4845a" : "#9b8276",
            fontFamily: "Nunito, sans-serif", fontSize: 12, fontWeight: 700, cursor: "pointer"
          }}>{s}</button>
        ))}
        <button onClick={add} style={{
          background: "linear-gradient(135deg,#c4845a,#e07a5f)", color: "white",
          border: "none", borderRadius: 10, padding: "9px 16px",
          fontFamily: "Nunito, sans-serif", fontWeight: 700, fontSize: 12, cursor: "pointer"
        }}>Log</button>
      </div>

      {sessions.length === 0 && <div style={{ fontSize: 12, color: "#b8a095", textAlign: "center", padding: "10px 0" }}>No sessions logged yet today</div>}
      {sessions.sort((a,b) => a.time.localeCompare(b.time)).map((s, i) => (
        <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: i===0?"none":"1px solid #f5f0ec" }}>
          <span style={{ fontSize: 16 }}>🕐</span>
          <div style={{ flex: 1, fontFamily: "Nunito, sans-serif", fontSize: 13, color: "#3d2b1f" }}>
            <strong>{s.time}</strong> · {s.duration} min · {s.side} side
          </div>
          <button onClick={() => onDelete(s.id)} style={{ background: "none", border: "none", color: "#d4b8ad", cursor: "pointer", fontSize: 14 }}>✕</button>
        </div>
      ))}
    </div>
  );
}

function AIRecommendations({ todayTotals, remaining, oz }) {
  const [recs, setRecs] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState("meals");

  const fetchRecs = useCallback(async () => {
    setLoading(true); setError(null); setRecs(null);
    const prompt = `You are a registered dietitian specializing in postpartum nutrition and lactation. A nursing mother (6-month-old baby, feeding every ~2 hours) is tracking her nutrition today.

Her REMAINING targets for today:
- Calories left: ${Math.round(remaining.calories)} kcal
- Protein left: ${Math.round(remaining.protein)}g (critical for milk supply)
- Fat left: ${Math.round(remaining.fat)}g
- Hydration: ${oz}/128 oz consumed

Her full daily targets: 1740 cal, 101.5g protein, 60g fat, 128oz water.
Already consumed today: ${Math.round(todayTotals.calories)} cal, ${Math.round(todayTotals.protein)}g protein, ${Math.round(todayTotals.fat)}g fat.

Respond ONLY with a JSON object (no markdown, no backticks) with this exact shape:
{
  "meals": [
    { "name": "Meal name", "cal": 000, "protein": 00, "fat": 00, "why": "one sentence science-based reason", "galactagogue": true/false }
  ],
  "snacks": [
    { "name": "Snack name", "cal": 000, "protein": 00, "fat": 00, "why": "one sentence science-based reason", "galactagogue": true/false }
  ],
  "grocery": ["item1","item2","item3","item4","item5","item6","item7","item8"],
  "tip": "One evidence-based tip for nursing moms about today's nutrition pattern"
}

Provide 4 meals and 4 snacks. Each fits her remaining macros. Flag galactagogue=true for foods with evidence-based lactation support (oats, flaxseed, fenugreek, fennel, brewer's yeast, garlic, legumes, nuts, salmon, leafy greens). Grocery list should be the top 8 staples for a nursing mom optimizing protein and supply. Be specific and practical.`;

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          messages: [{ role: "user", content: prompt }]
        })
      });
      const data = await res.json();
      const text = data.content?.find(b => b.type === "text")?.text || "";
      const parsed = JSON.parse(text.replace(/```json|```/g, "").trim());
      setRecs(parsed);
    } catch (e) {
      setError("Couldn't load recommendations. Please try again.");
    }
    setLoading(false);
  }, [todayTotals, remaining, oz]);

  const tabBtn = (t, label) => (
    <button onClick={() => setTab(t)} style={{
      flex: 1, padding: "9px 4px", background: "none", border: "none",
      borderBottom: `2px solid ${tab===t?"#c4845a":"transparent"}`,
      color: tab===t?"#c4845a":"#9b8276", fontFamily: "Nunito, sans-serif",
      fontWeight: 700, fontSize: 12, letterSpacing: "0.06em", textTransform: "uppercase", cursor: "pointer"
    }}>{label}</button>
  );

  return (
    <div style={{ background: "white", borderRadius: 18, boxShadow: "0 2px 12px rgba(61,43,31,0.06)", border: "1px solid #f0ebe3", marginBottom: 14, overflow: "hidden" }}>
      <div style={{ padding: "18px 16px 0" }}>
        <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 16, color: "#3d2b1f", marginBottom: 2 }}>✨ AI Recommendations</div>
        <div style={{ fontSize: 11, color: "#9b8276", fontFamily: "Nunito, sans-serif", marginBottom: 14 }}>
          Science-based suggestions tailored to your remaining macros right now
        </div>
        {!recs && !loading && (
          <button onClick={fetchRecs} style={{
            width: "100%", background: "linear-gradient(135deg,#3d2b1f,#6b3d2e)",
            color: "white", border: "none", borderRadius: 12, padding: "13px",
            fontFamily: "Nunito, sans-serif", fontWeight: 800, fontSize: 13,
            letterSpacing: "0.08em", cursor: "pointer", marginBottom: 16
          }}>Get Personalized Recommendations →</button>
        )}
        {loading && (
          <div style={{ textAlign: "center", padding: "24px 0 16px", color: "#9b8276", fontFamily: "Nunito, sans-serif", fontSize: 13 }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>🌿</div>
            Analyzing your macros and nursing needs…
          </div>
        )}
        {error && <div style={{ color: "#e07a5f", fontSize: 13, fontFamily: "Nunito, sans-serif", marginBottom: 12 }}>{error}</div>}
      </div>

      {recs && (
        <>
          <div style={{ display: "flex", borderBottom: "1px solid #f0ebe3", padding: "0 16px" }}>
            {tabBtn("meals","Meals")}
            {tabBtn("snacks","Snacks")}
            {tabBtn("grocery","Grocery")}
            {tabBtn("tip","Tip")}
          </div>
          <div style={{ padding: "14px 16px 18px" }}>
            {(tab === "meals" || tab === "snacks") && (recs[tab] || []).map((item, i) => (
              <div key={i} style={{ padding: "12px", background: "#fdf8f4", borderRadius: 12, marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 4 }}>
                  <div style={{ fontFamily: "Nunito, sans-serif", fontWeight: 800, fontSize: 14, color: "#3d2b1f", flex: 1 }}>
                    {item.galactagogue && <span title="Supports milk supply" style={{ marginRight: 4 }}>🌿</span>}
                    {item.name}
                  </div>
                  <div style={{ fontSize: 11, color: "#9b8276", fontFamily: "Nunito, sans-serif", textAlign: "right", marginLeft: 8 }}>
                    {item.cal} cal · {item.protein}g P · {item.fat}g F
                  </div>
                </div>
                <div style={{ fontSize: 12, color: "#7a6258", fontFamily: "Nunito, sans-serif", lineHeight: 1.5 }}>{item.why}</div>
              </div>
            ))}
            {tab === "grocery" && (
              <div>
                <div style={{ fontSize: 12, color: "#9b8276", fontFamily: "Nunito, sans-serif", marginBottom: 10 }}>Top staples for nursing moms optimizing protein & supply:</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  {(recs.grocery || []).map((item, i) => (
                    <div key={i} style={{ background: "#fdf8f4", borderRadius: 10, padding: "10px 12px", fontFamily: "Nunito, sans-serif", fontSize: 13, color: "#3d2b1f", fontWeight: 600 }}>
                      🛒 {item}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {tab === "tip" && (
              <div style={{ background: "linear-gradient(135deg,#e8f4ee,#f0f8f4)", borderRadius: 12, padding: "16px", border: "1px solid #b8ddc8" }}>
                <div style={{ fontSize: 20, marginBottom: 8 }}>💡</div>
                <div style={{ fontFamily: "Nunito, sans-serif", fontSize: 14, color: "#4a7c62", lineHeight: 1.6 }}>{recs.tip}</div>
              </div>
            )}
            <button onClick={fetchRecs} style={{
              marginTop: 12, width: "100%", padding: "10px", borderRadius: 10,
              border: "1.5px solid #e8ddd5", background: "white", color: "#9b8276",
              fontFamily: "Nunito, sans-serif", fontWeight: 700, fontSize: 12, cursor: "pointer"
            }}>↻ Refresh Recommendations</button>
          </div>
        </>
      )}
    </div>
  );
}

function WeeklyTrends({ logs }) {
  const days = Object.keys(logs).sort().slice(-7);
  const data = days.map(d => {
    const entries = logs[d] || [];
    const cal = entries.reduce((s, e) => s + e.calories, 0);
    const prot = entries.reduce((s, e) => s + e.protein, 0);
    const fat = entries.reduce((s, e) => s + e.fat, 0);
    const oz = logs[d + "_hydration"] || 0;
    return { date: fmtShort(d), cal: Math.round(cal), prot: Math.round(prot), fat: Math.round(fat), net: netCal(cal, prot), oz };
  });

  const [metric, setMetric] = useState("cal");
  const metricConfig = {
    cal:  { label: "Calories",    color: "#e07a5f", target: TARGETS.calories, unit: "cal" },
    prot: { label: "Protein",     color: "#81b29a", target: TARGETS.protein,  unit: "g" },
    fat:  { label: "Fat",         color: "#c4845a", target: TARGETS.fat,      unit: "g" },
    net:  { label: "Net Calories",color: "#b8a0d0", target: NET_TARGET,       unit: "cal" },
    oz:   { label: "Hydration",   color: "#7ec8d8", target: TARGETS.hydration, unit: "oz" },
  };
  const cfg = metricConfig[metric];

  return (
    <div style={{ background: "white", borderRadius: 18, padding: "18px 16px", boxShadow: "0 2px 12px rgba(61,43,31,0.06)", border: "1px solid #f0ebe3", marginBottom: 14 }}>
      <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 16, color: "#3d2b1f", marginBottom: 4 }}>📈 Weekly Trends</div>
      <div style={{ fontSize: 11, color: "#9b8276", fontFamily: "Nunito, sans-serif", marginBottom: 12 }}>Last 7 days · Dashed line = your daily target</div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
        {Object.entries(metricConfig).map(([k, v]) => (
          <button key={k} onClick={() => setMetric(k)} style={{
            padding: "6px 10px", borderRadius: 8,
            border: `1.5px solid ${metric===k ? v.color : "#e8ddd5"}`,
            background: metric===k ? "#fdf8f4" : "white",
            color: metric===k ? v.color : "#9b8276",
            fontFamily: "Nunito, sans-serif", fontWeight: 700, fontSize: 11, cursor: "pointer"
          }}>{v.label}</button>
        ))}
      </div>

      {data.length < 2 ? (
        <div style={{ textAlign: "center", padding: "24px 0", color: "#b8a095", fontFamily: "Nunito, sans-serif", fontSize: 13 }}>
          Log at least 2 days to see trends 🌱
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={180}>
          <LineChart data={data} margin={{ top: 5, right: 10, bottom: 0, left: -20 }}>
            <XAxis dataKey="date" tick={{ fontFamily: "Nunito, sans-serif", fontSize: 10, fill: "#9b8276" }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontFamily: "Nunito, sans-serif", fontSize: 10, fill: "#9b8276" }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={{ fontFamily: "Nunito, sans-serif", fontSize: 12, borderRadius: 10, border: "1px solid #f0ebe3" }}
              formatter={(v) => [`${v} ${cfg.unit}`, cfg.label]} />
            <ReferenceLine y={cfg.target} stroke={cfg.color} strokeDasharray="4 3" strokeOpacity={0.5} />
            <Line type="monotone" dataKey={metric} stroke={cfg.color} strokeWidth={2.5}
              dot={{ fill: cfg.color, r: 4 }} activeDot={{ r: 6 }} />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

function MealForm({ onAdd }) {
  const [name, setName] = useState("");
  const [cal, setCal] = useState("");
  const [protein, setProtein] = useState("");
  const [fat, setFat] = useState("");
  const [mealType, setMealType] = useState("Snack");

  const inp = { background: "#fdf8f4", border: "1.5px solid #e8ddd5", borderRadius: 10, padding: "10px 12px", fontFamily: "Nunito, sans-serif", fontSize: 13, color: "#3d2b1f", outline: "none", width: "100%", boxSizing: "border-box" };

  return (
    <div style={{ background: "white", borderRadius: 18, padding: "18px 16px", boxShadow: "0 2px 12px rgba(61,43,31,0.06)", border: "1px solid #f0ebe3", marginBottom: 14 }}>
      <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 16, color: "#3d2b1f", marginBottom: 12 }}>Add Food</div>
      <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
        {MEAL_TYPES.map(m => (
          <button key={m} onClick={() => setMealType(m)} style={{
            flex: 1, padding: "7px 2px", borderRadius: 8, border: "1.5px solid",
            borderColor: mealType===m ? "#c4845a" : "#e8ddd5",
            background: mealType===m ? "#fdf0e8" : "white",
            color: mealType===m ? "#c4845a" : "#9b8276",
            fontSize: 10, fontFamily: "Nunito, sans-serif", fontWeight: 700,
            letterSpacing: "0.03em", cursor: "pointer"
          }}>{m}</button>
        ))}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <input placeholder="Food name" value={name} onChange={e => setName(e.target.value)} style={inp} />
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
          {[["Cal*", cal, setCal], ["Protein g", protein, setProtein], ["Fat g", fat, setFat]].map(([lbl, val, setter]) => (
            <div key={lbl}>
              <div style={{ fontSize: 10, color: "#9b8276", fontFamily: "Nunito, sans-serif", marginBottom: 3, letterSpacing: "0.06em", textTransform: "uppercase", fontWeight: 700 }}>{lbl}</div>
              <input type="number" placeholder="0" value={val} onChange={e => setter(e.target.value)} style={inp} />
            </div>
          ))}
        </div>
        <button onClick={() => {
          if (!name || !cal) return;
          onAdd({ id: Date.now(), name, mealType, calories: parseFloat(cal)||0, protein: parseFloat(protein)||0, fat: parseFloat(fat)||0 });
          setName(""); setCal(""); setProtein(""); setFat("");
        }} style={{
          background: "linear-gradient(135deg,#c4845a,#e07a5f)", color: "white", border: "none",
          borderRadius: 12, padding: "12px", fontFamily: "Nunito, sans-serif", fontWeight: 800,
          fontSize: 13, letterSpacing: "0.08em", cursor: "pointer"
        }}>+ ADD FOOD</button>
      </div>
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function JillTracker() {
  const [tab, setTab] = useState("today");
  const [logs, setLogs] = useState(() => load("jill_logs_v2", {}));
  const today = TODAY();

  // hydration stored separately in logs as date_hydration key
  const oz = logs[today + "_hydration"] || 0;
  const setOz = (v) => setLogs(prev => ({ ...prev, [today + "_hydration"]: v }));

  const nursing = logs[today + "_nursing"] || [];
  const addNursing = (s) => setLogs(prev => ({ ...prev, [today + "_nursing"]: [...(prev[today + "_nursing"] || []), s] }));
  const delNursing = (id) => setLogs(prev => ({ ...prev, [today + "_nursing"]: (prev[today + "_nursing"] || []).filter(s => s.id !== id) }));

  const todayEntries = logs[today] || [];
  const addEntry = (e) => setLogs(prev => ({ ...prev, [today]: [...(prev[today] || []), e] }));
  const delEntry = (id) => setLogs(prev => ({ ...prev, [today]: (prev[today] || []).filter(e => e.id !== id) }));

  useEffect(() => { save("jill_logs_v2", logs); }, [logs]);

  const totals = todayEntries.reduce((a, e) => ({ calories: a.calories+e.calories, protein: a.protein+e.protein, fat: a.fat+e.fat }), { calories:0, protein:0, fat:0 });
  const remaining = { calories: TARGETS.calories - totals.calories, protein: TARGETS.protein - totals.protein, fat: TARGETS.fat - totals.fat };
  const net = netCal(totals.calories, totals.protein);

  const historyDays = Object.keys(logs).filter(k => !k.includes("_") && k !== today && (logs[k]||[]).length > 0).sort((a,b)=>b.localeCompare(a)).slice(0,14);

  const navBtn = (t, icon, label) => (
    <button onClick={() => setTab(t)} style={{
      flex: 1, padding: "10px 4px 12px", background: "none", border: "none",
      borderTop: `2.5px solid ${tab===t?"#c4845a":"transparent"}`,
      color: tab===t?"#c4845a":"#9b8276", fontFamily: "Nunito, sans-serif",
      fontWeight: 700, fontSize: 10, letterSpacing: "0.06em", cursor: "pointer",
      display: "flex", flexDirection: "column", alignItems: "center", gap: 3
    }}><span style={{ fontSize: 18 }}>{icon}</span>{label}</button>
  );

  return (
    <div style={{ minHeight: "100vh", background: "#fdf8f4", paddingBottom: 80 }}>
      <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;700&family=Nunito:wght@400;600;700;800&display=swap" rel="stylesheet" />

      {/* Header */}
      <div style={{ background: "linear-gradient(150deg,#3d2b1f 0%,#6b3d2e 100%)", padding: "26px 20px 22px", color: "white" }}>
        <div style={{ maxWidth: 480, margin: "0 auto" }}>
          <div style={{ fontSize: 10, letterSpacing: "0.18em", color: "#d4b8ad", textTransform: "uppercase", marginBottom: 3 }}>Nursing Mama · Science-Based</div>
          <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, marginBottom: 2 }}>Hey, Jill 🌿</div>
          <div style={{ fontSize: 12, color: "#d4b8ad", fontFamily: "Nunito, sans-serif" }}>{fmtDate(today)} · Goal: 145 lbs</div>
        </div>
      </div>

      <div style={{ maxWidth: 480, margin: "0 auto", padding: "18px 14px 0" }}>

        {/* ── TODAY TAB ── */}
        {tab === "today" && (
          <>
            {/* Macro rings */}
            <div style={{ background: "white", borderRadius: 18, padding: "18px 12px 16px", boxShadow: "0 2px 12px rgba(61,43,31,0.06)", border: "1px solid #f0ebe3", marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-around", marginBottom: 14 }}>
                <StatCard label="Calories" value={totals.calories} max={TARGETS.calories} unit="" color="#e07a5f" />
                <StatCard label="Protein" value={totals.protein} max={TARGETS.protein} unit="g" color="#81b29a" />
                <StatCard label="Fat" value={totals.fat} max={TARGETS.fat} unit="g" color="#c4845a" />
              </div>
              {/* Net cal bar */}
              <div style={{ background: "#fdf0e8", borderRadius: 12, padding: "12px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <div>
                  <div style={{ fontSize: 10, color: "#9b8276", letterSpacing: "0.08em", textTransform: "uppercase", fontFamily: "Nunito, sans-serif", fontWeight: 700 }}>Net Calories</div>
                  <div style={{ fontSize: 10, color: "#b8a095", fontFamily: "Nunito, sans-serif" }}>Total cal − (protein × 4)</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 22, color: net > NET_TARGET ? "#e07a5f" : "#3d2b1f" }}>{net}</div>
                  <div style={{ fontSize: 10, color: "#9b8276", fontFamily: "Nunito, sans-serif" }}>goal: {NET_TARGET}</div>
                </div>
              </div>
              {/* Remaining row */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
                {[
                  { label: "Cal left", val: Math.round(remaining.calories) },
                  { label: "Protein left", val: Math.round(remaining.protein) + "g" },
                  { label: "Fat left", val: Math.round(remaining.fat) + "g" },
                ].map(({ label, val }) => {
                  const over = parseFloat(val) < 0;
                  return (
                    <div key={label} style={{ background: "#fdf8f4", borderRadius: 10, padding: "9px 6px", textAlign: "center" }}>
                      <div style={{ fontSize: 13, fontWeight: 800, color: over ? "#e07a5f" : "#3d2b1f", fontFamily: "Nunito, sans-serif" }}>{over ? "Over!" : val}</div>
                      <div style={{ fontSize: 9, color: "#9b8276", letterSpacing: "0.05em", textTransform: "uppercase", fontFamily: "Nunito, sans-serif", marginTop: 2 }}>{label}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <HydrationTracker oz={oz} onChange={setOz} />
            <AIRecommendations todayTotals={totals} remaining={remaining} oz={oz} />
            <MealForm onAdd={addEntry} />

            {/* Food log */}
            {todayEntries.length > 0 && (
              <div style={{ background: "white", borderRadius: 18, padding: "18px 16px", boxShadow: "0 2px 12px rgba(61,43,31,0.06)", border: "1px solid #f0ebe3" }}>
                <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 16, color: "#3d2b1f", marginBottom: 12 }}>Today's Log</div>
                {MEAL_TYPES.map(meal => {
                  const entries = todayEntries.filter(e => e.mealType === meal);
                  if (!entries.length) return null;
                  return (
                    <div key={meal} style={{ marginBottom: 14 }}>
                      <div style={{ fontSize: 10, color: "#9b8276", letterSpacing: "0.1em", textTransform: "uppercase", fontFamily: "Nunito, sans-serif", fontWeight: 700, marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{ width: 8, height: 8, borderRadius: "50%", background: MEAL_COLORS[meal], display: "inline-block" }} />{meal}
                      </div>
                      {entries.map((e, i) => (
                        <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 10px", background: "#fdf8f4", borderRadius: 10, marginBottom: 6 }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ fontFamily: "Nunito, sans-serif", fontWeight: 700, fontSize: 13, color: "#3d2b1f" }}>{e.name}</div>
                            <div style={{ fontFamily: "Nunito, sans-serif", fontSize: 11, color: "#9b8276" }}>{e.calories} cal · {e.protein}g P · {e.fat}g F</div>
                          </div>
                          <button onClick={() => delEntry(e.id)} style={{ background: "none", border: "none", color: "#d4b8ad", cursor: "pointer", fontSize: 14 }}>✕</button>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
            {todayEntries.length === 0 && (
              <div style={{ textAlign: "center", padding: "20px 0", color: "#b8a095", fontFamily: "Nunito, sans-serif", fontSize: 13 }}>Nothing logged yet — add your first meal above! 🌸</div>
            )}
          </>
        )}

        {/* ── NURSING TAB ── */}
        {tab === "nursing" && (
          <>
            <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 22, color: "#3d2b1f", marginBottom: 4 }}>Nursing Sessions</div>
            <div style={{ fontSize: 12, color: "#9b8276", fontFamily: "Nunito, sans-serif", marginBottom: 16, lineHeight: 1.6 }}>
              Research shows feeding frequency directly drives prolactin levels and milk production. Logging sessions helps you spot if nutrition dips correlate with supply changes.
            </div>
            <NursingLog sessions={nursing} onAdd={addNursing} onDelete={delNursing} />
          </>
        )}

        {/* ── TRENDS TAB ── */}
        {tab === "trends" && (
          <>
            <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 22, color: "#3d2b1f", marginBottom: 4 }}>Weekly Trends</div>
            <div style={{ fontSize: 12, color: "#9b8276", fontFamily: "Nunito, sans-serif", marginBottom: 16 }}>
              Track how consistently you're hitting your targets over time.
            </div>
            <WeeklyTrends logs={logs} />
          </>
        )}

        {/* ── HISTORY TAB ── */}
        {tab === "history" && (
          <>
            <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 22, color: "#3d2b1f", marginBottom: 16 }}>Past Days</div>
            {historyDays.length === 0 && (
              <div style={{ textAlign: "center", padding: "40px 0", color: "#b8a095", fontSize: 14, fontFamily: "Nunito, sans-serif" }}>No history yet — keep logging! 🌿</div>
            )}
            {historyDays.map(day => {
              const entries = logs[day] || [];
              const t = entries.reduce((a, e) => ({ calories: a.calories+e.calories, protein: a.protein+e.protein, fat: a.fat+e.fat }), { calories:0, protein:0, fat:0 });
              const dayOz = logs[day + "_hydration"] || 0;
              const dayNet = netCal(t.calories, t.protein);
              return (
                <div key={day} style={{ background: "white", borderRadius: 14, padding: "16px", marginBottom: 10, border: "1px solid #f0ebe3", boxShadow: "0 1px 8px rgba(61,43,31,0.04)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                    <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, color: "#3d2b1f" }}>{fmtDate(day)}</div>
                    <div style={{ fontSize: 11, color: "#9b8276", fontFamily: "Nunito, sans-serif" }}>{entries.length} items</div>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr 1fr", gap: 6 }}>
                    {[
                      { label: "Cal", val: Math.round(t.calories), target: TARGETS.calories },
                      { label: "Prot", val: Math.round(t.protein) + "g", target: TARGETS.protein },
                      { label: "Fat", val: Math.round(t.fat) + "g", target: TARGETS.fat },
                      { label: "Net", val: dayNet, target: NET_TARGET },
                      { label: "H₂O", val: dayOz + "oz", target: TARGETS.hydration },
                    ].map(({ label, val, target }) => {
                      const over = parseFloat(val) > target;
                      return (
                        <div key={label} style={{ background: "#fdf8f4", borderRadius: 8, padding: "8px 4px", textAlign: "center" }}>
                          <div style={{ fontSize: 11, fontWeight: 800, color: over ? "#e07a5f" : "#3d2b1f", fontFamily: "Nunito, sans-serif" }}>{val}</div>
                          <div style={{ fontSize: 9, color: "#9b8276", textTransform: "uppercase", fontFamily: "Nunito, sans-serif", marginTop: 2 }}>{label}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>

      {/* Bottom Nav */}
      <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: "white", borderTop: "1px solid #f0ebe3", display: "flex", zIndex: 100, boxShadow: "0 -2px 12px rgba(61,43,31,0.06)" }}>
        <div style={{ maxWidth: 480, margin: "0 auto", display: "flex", width: "100%" }}>
          {navBtn("today","🍽️","Today")}
          {navBtn("nursing","🤱","Nursing")}
          {navBtn("trends","📈","Trends")}
          {navBtn("history","📅","History")}
        </div>
      </div>
    </div>
  );
}
