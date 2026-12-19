import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis,
  CartesianGrid, Tooltip, LineChart, Line, Legend,
} from "recharts";
import {
  Home, Wallet, PlusCircle, BarChart2, Target, CreditCard, Calendar,
  TrendingUp, TrendingDown, AlertTriangle, Search, Edit2, Trash2, X, Check,
  PiggyBank, Sparkles, ChevronLeft, ChevronRight, Download, Flower2,
  ArrowUpRight, ArrowDownRight, Filter, Upload, Menu, Settings2, Plus,
} from "lucide-react";

/* ---------------------------------------------------------------------- */
/* Constantes                                                              */
/* ---------------------------------------------------------------------- */

const DEFAULT_CATEGORIES = [
  { id: "alimentacao", name: "Alimentação", emoji: "🍔", color: "#E39FB8" },
  { id: "mercado", name: "Mercado", emoji: "🛒", color: "#C6A6DA" },
  { id: "casa", name: "Casa", emoji: "🏠", color: "#D9B896" },
  { id: "transporte", name: "Transporte", emoji: "🚗", color: "#9FB8D9" },
  { id: "beleza", name: "Beleza", emoji: "💄", color: "#E87FA0" },
  { id: "roupas", name: "Roupas", emoji: "👗", color: "#D9A0C6" },
  { id: "lazer", name: "Lazer", emoji: "🎮", color: "#B39BDB" },
  { id: "saude", name: "Saúde", emoji: "❤️", color: "#D97878" },
  { id: "educacao", name: "Educação", emoji: "📚", color: "#8FAAD9" },
  { id: "cartao", name: "Cartão", emoji: "💳", color: "#7A2E42" },
  { id: "assinaturas", name: "Assinaturas", emoji: "📱", color: "#A88FD9" },
  { id: "pets", name: "Pets", emoji: "🐾", color: "#D9BE8F" },
  { id: "presentes", name: "Presentes", emoji: "🎁", color: "#E8AFC6" },
  { id: "viagens", name: "Viagens", emoji: "✈️", color: "#82C4B3" },
  { id: "investimentos", name: "Investimentos", emoji: "💰", color: "#6FA88F" },
  { id: "outros", name: "Outros", emoji: "📦", color: "#B8A89C" },
];

const INCOME_CATEGORIES = ["Salário", "Freelance", "Rendimentos", "Reembolsos", "Outros"];
const PAYMENT_METHODS = ["Pix", "Débito", "Dinheiro", "Cartão de Crédito", "Transferência"];
const PERIODICITIES = ["Mensal", "Bimestral", "Trimestral", "Semestral", "Anual"];
const GOAL_ICONS = ["✈️", "🎀", "🏦", "🌷", "🏡", "💻", "🚗", "🎓"];

const MONTH_NAMES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const MONTH_SHORT = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

const STORAGE_KEY = "jardim-financeiro:v1";
const BACKUP_KEY = "jardim-financeiro:v1:backup";

/* ---------------------------------------------------------------------- */
/* Utilitários                                                             */
/* ---------------------------------------------------------------------- */

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

const formatBRL = (n) => {
  const v = Number(n) || 0;
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
};

const monthKey = (dateStr) => (dateStr || "").slice(0, 7); // "YYYY-MM"

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const currentMonthKey = () => todayISO().slice(0, 7);

const addMonthsToKey = (key, n) => {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const monthLabel = (key) => {
  if (!key) return "";
  const [y, m] = key.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} de ${y}`;
};

const daysInMonth = (y, m) => new Date(y, m, 0).getDate(); // m 1-indexed

const addDaysToDate = (dateStr, n) => {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

const daysUntil = (dateStr) => {
  const today = new Date(todayISO() + "T00:00:00");
  const target = new Date(dateStr + "T00:00:00");
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
};

const catInfo = (categories, name) =>
  categories.find((c) => c.name === name) || { name, emoji: "📦", color: "#B8A89C" };

const downloadFile = (filename, content, mime) => {
  try {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return true;
  } catch (e) {
    return false;
  }
};

const toCSV = (rows, headers) => {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [headers.map(esc).join(";")];
  rows.forEach((r) => lines.push(headers.map((h) => esc(r[h])).join(";")));
  return "\uFEFF" + lines.join("\r\n");
};

/* TESTABLE-START (funções puras: cálculo de limite, parcelas e migração) */

const CREDIT = "Cartão de Crédito";

const toCents = (v) => Math.round((Number(v) || 0) * 100);

/* Saldo utilizado = soma das despesas no crédito vinculadas ao cartão.
   É sempre DERIVADO da lista de despesas: nunca há contagem em duplicidade,
   e editar/excluir/trocar de cartão recalcula sozinho. */
function computeCardUsage(card, expenses) {
  const linked = (expenses || []).filter((e) => e.paymentMethod === CREDIT && e.cardId === card.id);
  const usedCents = linked.reduce((s, e) => s + toCents(e.value), 0);
  const limitCents = toCents(card.limitTotal);
  const used = usedCents / 100;
  const available = (limitCents - usedCents) / 100;
  const pct = limitCents > 0 ? (usedCents / limitCents) * 100 : 0;
  return { used, available, pct, exceeded: available < 0, linkedCount: linked.length };
}

/* Garante a regra: só despesa no crédito tem cartão; remove campos antigos. */
function normalizeExpense(e) {
  const { account, status, recurring, ...rest } = e;
  const isCredit = rest.paymentMethod === CREDIT;
  return { ...rest, cardId: isCredit ? (rest.cardId || "") : "" };
}

/* Cria os registros de uma nova despesa (1, ou N parcelas no cartão). */
function buildNewExpenses(payload, makeId) {
  const base = normalizeExpense(payload);
  const n = Math.max(1, parseInt(payload.installments) || 1);
  if (n > 1 && base.paymentMethod === CREDIT) {
    const parentId = makeId();
    const totalCents = toCents(base.value);
    const perCents = Math.floor(totalCents / n);
    const [y, m, dd] = base.date.split("-").map(Number);
    const out = [];
    let running = 0;
    for (let i = 0; i < n; i++) {
      const cents = i === n - 1 ? totalCents - running : perCents;
      running += cents;
      const last = new Date(y, m - 1 + i + 1, 0).getDate();
      const d = new Date(y, m - 1 + i, Math.min(dd, last));
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      out.push({
        ...base, id: makeId(), parentId, value: cents / 100, installments: n, installmentIndex: i + 1,
        date: iso, description: `${base.description} (parcela ${i + 1}/${n})`,
      });
    }
    return out;
  }
  return [{ ...base, id: makeId(), installments: 1 }];
}

const applyExpenseEdit = (expenses, record) =>
  expenses.map((e) => (e.id === record.id ? normalizeExpense({ ...e, ...record }) : e));
const applyExpenseDelete = (expenses, id) => expenses.filter((e) => e.id !== id);

/* Migra dados salvos por versões anteriores sem perder nada:
   - despesa no crédito passa a apontar para o cartão por "cardId"
   - remove os campos conta/status/recorrente das despesas */
function migrateData(raw, defaults) {
  const d = { ...defaults, ...(raw || {}) };
  const cardIds = new Set((d.cards || []).map((c) => c.id));
  d.expenses = (d.expenses || []).map((e) => {
    const cardId = e.cardId || (e.paymentMethod === CREDIT && cardIds.has(e.account) ? e.account : "");
    return normalizeExpense({ ...e, cardId });
  });
  return d;
}

/* TESTABLE-END */

/* ---------------------------------------------------------------------- */
/* Dados de exemplo (claramente demonstrativos)                            */
/* ---------------------------------------------------------------------- */

function buildDemoData() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const mk = `${y}-${String(m).padStart(2, "0")}`;
  const pad = (d) => String(d).padStart(2, "0");
  const dateIn = (day) => `${mk}-${pad(Math.min(day, daysInMonth(y, m)))}`;
  const prevMk = addMonthsToKey(mk, -1);
  const [py, pm] = prevMk.split("-").map(Number);
  const dateInPrev = (day) => `${prevMk}-${pad(Math.min(day, daysInMonth(py, pm)))}`;

  const cardId = "card-demo-nubank";

  const expenses = [
    { id: uid(), date: dateIn(3), description: "Feira da semana (exemplo)", value: 187.4, category: "Mercado", subcategory: "Hortifruti", paymentMethod: "Débito", cardId: "", installments: 1, notes: "" },
    { id: uid(), date: dateIn(5), description: "Jantar com amigas (exemplo)", value: 96.5, category: "Alimentação", subcategory: "Restaurante", paymentMethod: "Cartão de Crédito", cardId: cardId, installments: 1, notes: "" },
    { id: uid(), date: dateIn(6), description: "Skincare (exemplo)", value: 145, category: "Beleza", subcategory: "Cosméticos", paymentMethod: "Cartão de Crédito", cardId: cardId, installments: 1, notes: "" },
    { id: uid(), date: dateIn(8), description: "Uber (exemplo)", value: 32.9, category: "Transporte", subcategory: "App de transporte", paymentMethod: "Pix", cardId: "", installments: 1, notes: "" },
    { id: uid(), date: dateIn(10), description: "Academia (exemplo)", value: 99.9, category: "Saúde", subcategory: "Mensalidade", paymentMethod: "Débito", cardId: "", installments: 1, notes: "" },
    { id: uid(), date: dateIn(12), description: "Vestido novo (exemplo)", value: 259, category: "Roupas", subcategory: "", paymentMethod: "Cartão de Crédito", cardId: cardId, installments: 1, notes: "" },
    { id: uid(), date: dateInPrev(4), description: "Mercado do mês passado (exemplo)", value: 420, category: "Mercado", subcategory: "", paymentMethod: "Débito", cardId: "", installments: 1, notes: "" },
    { id: uid(), date: dateInPrev(9), description: "Cinema (exemplo)", value: 68, category: "Lazer", subcategory: "", paymentMethod: "Cartão de Crédito", cardId: cardId, installments: 1, notes: "" },
    { id: uid(), date: dateInPrev(15), description: "Consulta dermato (exemplo)", value: 250, category: "Saúde", subcategory: "", paymentMethod: "Pix", cardId: "", installments: 1, notes: "" },
  ];

  const incomes = [
    { id: uid(), date: dateIn(1), description: "Salário (exemplo)", value: 4200, category: "Salário", account: "Conta corrente", recurring: true },
    { id: uid(), date: dateIn(15), description: "Freela design (exemplo)", value: 350, category: "Freelance", account: "Conta corrente", recurring: false },
    { id: uid(), date: dateInPrev(1), description: "Salário (exemplo)", value: 4200, category: "Salário", account: "Conta corrente", recurring: true },
  ];

  const cards = [
    { id: cardId, name: "Cartão Rosa", bank: "Nubank", limitTotal: 3000, closingDay: 25, dueDay: 5 },
  ];

  const fixedBills = [
    { id: uid(), name: "Internet", value: 99.9, dueDay: 10, periodicity: "Mensal", category: "Casa", paymentMethod: "Débito", paidMonths: [prevMk] },
    { id: uid(), name: "Streaming", value: 44.9, dueDay: 20, periodicity: "Mensal", category: "Assinaturas", paymentMethod: "Cartão de Crédito", paidMonths: [] },
    { id: uid(), name: "Aluguel", value: 1200, dueDay: 5, periodicity: "Mensal", category: "Casa", paymentMethod: "Transferência", paidMonths: [prevMk] },
  ];

  const goals = [
    { id: uid(), name: "Viagem dos sonhos", icon: "✈️", target: 3000, saved: 1500, deadline: `${y + 1}-06-30` },
    { id: uid(), name: "Reserva de emergência", icon: "🏦", target: 6000, saved: 2100, deadline: `${y + 1}-12-31` },
  ];

  const budgets = { Alimentação: 500, Beleza: 200, Lazer: 300, Transporte: 250, Mercado: 450 };

  const savingsEntries = [
    { id: uid(), date: dateInPrev(28), description: "Aporte mensal (exemplo)", value: 300, type: "deposit" },
    { id: uid(), date: dateIn(2), description: "Aporte mensal (exemplo)", value: 300, type: "deposit" },
  ];

  return { expenses, incomes, cards, fixedBills, goals, budgets, savingsEntries, categories: DEFAULT_CATEGORIES };
}

const emptyData = () => ({
  expenses: [], incomes: [], cards: [], fixedBills: [], goals: [],
  budgets: {}, savingsEntries: [], categories: DEFAULT_CATEGORIES,
});

/* ---------------------------------------------------------------------- */
/* Estilo global                                                           */
/* ---------------------------------------------------------------------- */

function GlobalStyle() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Jost:wght@300;400;500;600;700&display=swap');

      .jardim-root {
        --rose: #D88AA8;
        --rose-deep: #C46E8E;
        --rose-light: #F9E4EC;
        --lilac: #B39BDB;
        --lilac-light: #EFE6F7;
        --nude: #EFDCC9;
        --nude-light: #FBF3E9;
        --wine: #7A2E42;
        --wine-dark: #5C2233;
        --cream: #FFF9FB;
        --ink: #4A2E3A;
        --ink-soft: #8C6B78;
        --line: #F0DCE4;
        --success: #7FAE85;
        --success-bg: #EAF3EA;
        --warn: #D99A4E;
        --warn-bg: #FBF0DE;
        --danger: #C96464;
        --danger-bg: #FBEAEA;
        --white: #FFFFFF;
        --shadow: 0 8px 24px rgba(122, 46, 66, 0.08);
        --shadow-sm: 0 3px 10px rgba(122, 46, 66, 0.06);
        font-family: 'Jost', sans-serif;
        color: var(--ink);
        background: var(--cream);
        min-height: 100vh;
        position: relative;
      }
      .jardim-root h1, .jardim-root h2, .jardim-root h3, .font-display {
        font-family: 'Cormorant Garamond', serif;
      }
      .jd-card {
        background: var(--white);
        border-radius: 22px;
        box-shadow: var(--shadow-sm);
        border: 1px solid var(--line);
      }
      .jd-btn-primary {
        background: linear-gradient(135deg, var(--rose) 0%, var(--rose-deep) 100%);
        color: white;
        border-radius: 14px;
        font-weight: 500;
        transition: transform .15s ease, box-shadow .15s ease;
        box-shadow: 0 4px 14px rgba(196, 110, 142, 0.35);
      }
      .jd-btn-primary:hover { transform: translateY(-1px); box-shadow: 0 6px 18px rgba(196, 110, 142, 0.45); }
      .jd-btn-primary:active { transform: translateY(0); }
      .jd-btn-secondary {
        background: var(--rose-light);
        color: var(--wine);
        border-radius: 14px;
        font-weight: 500;
        transition: background .15s ease;
      }
      .jd-btn-secondary:hover { background: #f3d3e0; }
      .jd-btn-ghost {
        background: transparent;
        color: var(--ink-soft);
        border-radius: 14px;
      }
      .jd-btn-ghost:hover { background: var(--rose-light); color: var(--wine); }
      .jd-input {
        border: 1.5px solid var(--line);
        border-radius: 12px;
        background: var(--white);
        padding: 10px 14px;
        font-family: 'Jost', sans-serif;
        color: var(--ink);
        transition: border-color .15s ease;
        width: 100%;
      }
      .jd-input:focus { outline: none; border-color: var(--rose); }
      .jd-label {
        font-size: 12.5px;
        color: var(--ink-soft);
        margin-bottom: 4px;
        display: block;
        font-weight: 500;
      }
      .jd-chip {
        border-radius: 999px;
        padding: 6px 14px;
        font-size: 13px;
        font-weight: 500;
        border: 1.5px solid var(--line);
        background: var(--white);
        color: var(--ink-soft);
        transition: all .15s ease;
        cursor: pointer;
      }
      .jd-chip.active {
        background: var(--rose-light);
        border-color: var(--rose);
        color: var(--wine);
      }
      .jd-nav-item {
        color: var(--ink-soft);
        border-radius: 14px;
        transition: all .15s ease;
      }
      .jd-nav-item.active {
        background: var(--rose-light);
        color: var(--wine);
      }
      .jd-nav-item:hover:not(.active) { background: #FBF0F4; }
      .jd-progress-track {
        background: var(--rose-light);
        border-radius: 999px;
        overflow: hidden;
        height: 10px;
      }
      .jd-progress-fill {
        background: linear-gradient(90deg, var(--rose), var(--lilac));
        height: 100%;
        border-radius: 999px;
        transition: width .4s ease;
      }
      .jd-badge-success { background: var(--success-bg); color: var(--success); }
      .jd-badge-warn { background: var(--warn-bg); color: var(--warn); }
      .jd-badge-danger { background: var(--danger-bg); color: var(--danger); }
      .jd-badge {
        border-radius: 999px;
        padding: 3px 10px;
        font-size: 11.5px;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .jd-fade-in { animation: jdFadeIn .35s ease; }
      @keyframes jdFadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
      .jd-modal-backdrop { animation: jdFadeIn .2s ease; }
      .jd-scrollbar::-webkit-scrollbar { width: 6px; height: 6px; }
      .jd-scrollbar::-webkit-scrollbar-thumb { background: var(--line); border-radius: 999px; }
      .jd-bottom-nav {
        box-shadow: 0 -6px 20px rgba(122,46,66,0.08);
      }
      .jd-fab {
        background: linear-gradient(135deg, var(--rose) 0%, var(--wine) 100%);
        box-shadow: 0 8px 20px rgba(122,46,66,0.35);
      }
      .jd-table-row:hover { background: var(--nude-light); }
      @media (max-width: 767px) {
        .jd-desktop-only { display: none !important; }
      }
      @media (min-width: 768px) {
        .jd-mobile-only { display: none !important; }
      }
    `}</style>
  );
}

/* Pequeno ornamento botânico em SVG, usado com moderação */
function BotanicalFlourish({ style, size = 64, opacity = 0.5 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" style={{ opacity, ...style }} fill="none">
      <path d="M32 8 C36 16, 44 18, 48 12 C46 20, 38 24, 32 22 C26 24, 18 20, 16 12 C20 18, 28 16, 32 8Z" fill="#D88AA8" opacity="0.5"/>
      <circle cx="32" cy="22" r="4" fill="#7A2E42" opacity="0.6"/>
      <path d="M32 26 C30 36, 26 44, 20 52" stroke="#7FAE85" strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.6"/>
      <path d="M32 34 C36 36, 40 34, 42 30" stroke="#7FAE85" strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.6"/>
    </svg>
  );
}

/* ---------------------------------------------------------------------- */
/* Componentes pequenos reutilizáveis                                      */
/* ---------------------------------------------------------------------- */

function StatCard({ icon, label, value, sub, subColor, accent }) {
  return (
    <div className="jd-card p-4 sm:p-5 jd-fade-in" style={{ minWidth: 0 }}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium" style={{ color: "var(--ink-soft)" }}>{label}</span>
        <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: accent || "var(--rose-light)" }}>
          {icon}
        </div>
      </div>
      <div className="font-display font-semibold" style={{ fontSize: 26, color: "var(--wine-dark)", lineHeight: 1.1 }}>{value}</div>
      {sub && <div className="text-xs mt-1.5" style={{ color: subColor || "var(--ink-soft)" }}>{sub}</div>}
    </div>
  );
}

function Modal({ title, onClose, children, wide }) {
  return (
    <div className="jd-modal-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" style={{ background: "rgba(74,46,58,0.35)", backdropFilter: "blur(2px)" }} onClick={onClose}>
      <div
        className="jd-card jd-scrollbar w-full sm:rounded-3xl rounded-t-3xl overflow-y-auto"
        style={{ maxWidth: wide ? 640 : 480, maxHeight: "90vh" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 sticky top-0 z-10" style={{ background: "var(--white)", borderBottom: "1px solid var(--line)" }}>
          <h3 className="font-display font-semibold" style={{ fontSize: 21, color: "var(--wine-dark)" }}>{title}</h3>
          <button onClick={onClose} className="jd-btn-ghost p-2"><X size={18} /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

function ConfirmDialog({ text, onConfirm, onCancel }) {
  return (
    <div className="jd-modal-backdrop fixed inset-0 z-[60] flex items-center justify-center p-4" style={{ background: "rgba(74,46,58,0.35)" }} onClick={onCancel}>
      <div className="jd-card p-6 w-full" style={{ maxWidth: 360 }} onClick={(e) => e.stopPropagation()}>
        <p className="mb-5" style={{ color: "var(--ink)" }}>{text}</p>
        <div className="flex gap-3 justify-end">
          <button className="jd-btn-ghost px-4 py-2 text-sm" onClick={onCancel}>Cancelar</button>
          <button className="px-4 py-2 text-sm rounded-xl text-white font-medium" style={{ background: "var(--danger)" }} onClick={onConfirm}>Excluir</button>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ emoji, text, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-4">
      <div style={{ fontSize: 40 }} className="mb-3">{emoji}</div>
      <p style={{ color: "var(--ink-soft)" }} className="mb-4 max-w-xs">{text}</p>
      {action}
    </div>
  );
}

function SaveIndicator({ status, onRetry }) {
  const map = {
    saved: { text: "Salvo automaticamente", color: "var(--success)", bg: "var(--success-bg)" },
    saving: { text: "Salvando…", color: "var(--ink-soft)", bg: "var(--nude-light)" },
    error: { text: "Erro ao salvar · tentar de novo", color: "var(--danger)", bg: "var(--danger-bg)" },
    paused: { text: "Salvamento pausado", color: "var(--warn)", bg: "var(--warn-bg)" },
  };
  const m = map[status] || map.saved;
  return (
    <button
      type="button"
      onClick={status === "error" ? onRetry : undefined}
      className="jd-badge"
      style={{ background: m.bg, color: m.color, cursor: status === "error" ? "pointer" : "default", whiteSpace: "nowrap" }}
      title="Suas alterações são salvas sozinhas"
    >
      {status === "saved" && <Check size={12} />} {m.text}
    </button>
  );
}

function MonthSelector({ selectedMonth, setSelectedMonth }) {
  return (
    <div className="flex items-center gap-2 jd-card px-2 py-1.5">
      <button className="jd-btn-ghost p-1.5" onClick={() => setSelectedMonth(addMonthsToKey(selectedMonth, -1))}><ChevronLeft size={18} /></button>
      <span className="font-display font-medium text-sm sm:text-base px-1 whitespace-nowrap" style={{ color: "var(--wine-dark)", minWidth: 130, textAlign: "center" }}>
        {monthLabel(selectedMonth)}
      </span>
      <button className="jd-btn-ghost p-1.5" onClick={() => setSelectedMonth(addMonthsToKey(selectedMonth, 1))}><ChevronRight size={18} /></button>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* App principal                                                           */
/* ---------------------------------------------------------------------- */

export default function App() {
  const [data, setData] = useState(emptyData());
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("dashboard");
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey());
  const [toast, setToast] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [saveStatus, setSaveStatus] = useState("saved");
  const [loadFailed, setLoadFailed] = useState(false);

  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [showIncomeForm, setShowIncomeForm] = useState(false);
  const [editingIncome, setEditingIncome] = useState(null);
  const [showCardForm, setShowCardForm] = useState(false);
  const [editingCard, setEditingCard] = useState(null);
  const [showBillForm, setShowBillForm] = useState(false);
  const [editingBill, setEditingBill] = useState(null);
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [showSavingsForm, setShowSavingsForm] = useState(false);
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [showGoalDeposit, setShowGoalDeposit] = useState(null);
  const [showMobileMenu, setShowMobileMenu] = useState(false);

  const fileInputRef = useRef(null);

  /* ------------------------------ persistência ------------------------------ */
  /* Salvamento automático: toda alteração em `data` (qualquer aba) é gravada
     sozinha, com pequeno atraso para agrupar mudanças rápidas, e na hora
     quando a página é fechada/escondida. Nunca grava antes de ler com sucesso. */
  const canSaveRef = useRef(false);
  const dirtyRef = useRef(false);
  const timerRef = useRef(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  const loadData = async () => {
    setLoading(true);
    let res = null;
    let readFailed = false;
    try {
      res = await window.storage.get(STORAGE_KEY, false);
    } catch (e) {
      if (e && e.code === "read_failed") readFailed = true; // senão: primeira visita (sem dados ainda)
    }

    if (readFailed) {
      canSaveRef.current = false;
      setLoadFailed(true);
      setSaveStatus("paused");
      setLoading(false);
      return;
    }

    if (res && res.value) {
      let parsed = null;
      try { parsed = JSON.parse(res.value); } catch (e) { parsed = null; }
      if (!parsed) {
        try {
          const b = await window.storage.get(BACKUP_KEY, false);
          parsed = JSON.parse(b.value);
        } catch (e) { parsed = null; }
      }
      if (!parsed) {
        canSaveRef.current = false;
        setLoadFailed(true);
        setSaveStatus("paused");
        setLoading(false);
        return;
      }
      canSaveRef.current = true;
      setLoadFailed(false);
      setData(migrateData(parsed, emptyData()));
      try { await window.storage.set(BACKUP_KEY, res.value, false); } catch (e) { /* cópia de segurança é opcional */ }
    } else {
      canSaveRef.current = true;
      setLoadFailed(false);
      setData(buildDemoData());
    }
    setSaveStatus("saved");
    setLoading(false);
  };

  const doSave = async () => {
    if (!canSaveRef.current) return;
    timerRef.current = null;
    dirtyRef.current = false;
    setSaveStatus("saving");
    try {
      const r = await window.storage.set(STORAGE_KEY, JSON.stringify(dataRef.current), false);
      if (!r) throw new Error("save failed");
      if (!dirtyRef.current) setSaveStatus("saved");
    } catch (e) {
      dirtyRef.current = true;
      setSaveStatus("error");
      timerRef.current = setTimeout(() => doSaveRef.current(), 5000); // tenta de novo sozinho
    }
  };
  const doSaveRef = useRef(doSave);
  doSaveRef.current = doSave;

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    if (!canSaveRef.current) return;
    dirtyRef.current = true;
    setSaveStatus("saving");
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => doSaveRef.current(), 350);
  }, [data]);

  useEffect(() => {
    const flush = () => {
      if (dirtyRef.current && timerRef.current) {
        clearTimeout(timerRef.current);
        doSaveRef.current();
      }
    };
    const onVis = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  const showToast = (text, kind = "success") => {
    setToast({ text, kind });
    setTimeout(() => setToast((t) => (t && t.text === text ? null : t)), 3200);
  };

  const categories = data.categories && data.categories.length ? data.categories : DEFAULT_CATEGORIES;

  /* ------------------------------ CRUD genérico -------------------------- */
  const upsert = (key, item) => {
    setData((d) => {
      const list = d[key];
      const exists = list.some((x) => x.id === item.id);
      const next = exists ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
      return { ...d, [key]: next };
    });
  };
  const remove = (key, id) => {
    setData((d) => ({ ...d, [key]: d[key].filter((x) => x.id !== id) }));
  };

  /* Lançar despesa — parcelamento gera N registros ligados; o limite do cartão
     é sempre recalculado a partir das despesas (ver computeCardUsage). */
  const saveExpense = (payload) => {
    if (editingExpense) {
      setData((d) => ({ ...d, expenses: applyExpenseEdit(d.expenses, { ...payload, id: editingExpense.id }) }));
      showToast("Despesa atualizada 🌷");
    } else {
      const created = buildNewExpenses(payload, uid);
      setData((d) => ({ ...d, expenses: [...d.expenses, ...created] }));
      showToast(created.length > 1 ? `Despesa parcelada em ${created.length}x criada 🌷` : "Despesa adicionada 🌷");
    }
    setShowExpenseForm(false);
    setEditingExpense(null);
  };

  const deleteExpense = (id) => {
    setConfirmDialog({
      text: "Tem certeza que deseja excluir este lançamento?",
      onConfirm: () => {
        setData((d) => ({ ...d, expenses: applyExpenseDelete(d.expenses, id) }));
        setConfirmDialog(null);
        showToast("Despesa excluída");
      },
    });
  };

  const saveIncome = (payload) => {
    upsert("incomes", { ...payload, id: editingIncome ? editingIncome.id : uid() });
    showToast(editingIncome ? "Receita atualizada 🌷" : "Receita adicionada 🌷");
    setShowIncomeForm(false);
    setEditingIncome(null);
  };
  const deleteIncome = (id) => {
    setConfirmDialog({
      text: "Excluir esta receita?",
      onConfirm: () => { remove("incomes", id); setConfirmDialog(null); showToast("Receita excluída"); },
    });
  };

  const saveCard = (payload) => {
    upsert("cards", { ...payload, id: editingCard ? editingCard.id : uid() });
    showToast(editingCard ? "Cartão atualizado 🌷" : "Cartão adicionado 🌷");
    setShowCardForm(false);
    setEditingCard(null);
  };
  const deleteCard = (id) => {
    setConfirmDialog({
      text: "Excluir este cartão? As despesas lançadas nele continuam salvas, mas ficam sem cartão vinculado.",
      onConfirm: () => { remove("cards", id); setConfirmDialog(null); showToast("Cartão excluído"); },
    });
  };

  const updateCardLimit = (id, value) => {
    const card = data.cards.find((c) => c.id === id);
    if (!card) return;
    upsert("cards", { ...card, limitTotal: value });
    showToast("Limite atualizado 🌷");
  };

  const saveBill = (payload) => {
    upsert("fixedBills", { ...payload, id: editingBill ? editingBill.id : uid(), paidMonths: editingBill ? payload.paidMonths || [] : [] });
    showToast(editingBill ? "Conta atualizada 🌷" : "Conta fixa adicionada 🌷");
    setShowBillForm(false);
    setEditingBill(null);
  };
  const deleteBill = (id) => {
    setConfirmDialog({
      text: "Excluir esta conta fixa?",
      onConfirm: () => { remove("fixedBills", id); setConfirmDialog(null); showToast("Conta excluída"); },
    });
  };
  const toggleBillPaid = (bill) => {
    const mk = selectedMonth;
    const paid = bill.paidMonths || [];
    const next = paid.includes(mk) ? paid.filter((x) => x !== mk) : [...paid, mk];
    upsert("fixedBills", { ...bill, paidMonths: next });
  };

  const saveGoal = (payload) => {
    upsert("goals", { ...payload, id: editingGoal ? editingGoal.id : uid() });
    showToast(editingGoal ? "Meta atualizada 🌷" : "Meta criada 🌷");
    setShowGoalForm(false);
    setEditingGoal(null);
  };
  const deleteGoal = (id) => {
    setConfirmDialog({
      text: "Excluir esta meta?",
      onConfirm: () => { remove("goals", id); setConfirmDialog(null); showToast("Meta excluída"); },
    });
  };
  const depositToGoal = (goal, amount) => {
    upsert("goals", { ...goal, saved: Math.round((goal.saved + amount) * 100) / 100 });
    showToast(`R$ ${amount} adicionados à meta 🌷`);
    setShowGoalDeposit(null);
  };

  const saveSavingsEntry = (payload) => {
    upsert("savingsEntries", { ...payload, id: uid() });
    showToast("Movimentação registrada 🌷");
    setShowSavingsForm(false);
  };
  const deleteSavingsEntry = (id) => {
    setConfirmDialog({
      text: "Excluir esta movimentação?",
      onConfirm: () => { remove("savingsEntries", id); setConfirmDialog(null); showToast("Movimentação excluída"); },
    });
  };

  const setBudget = (category, value) => {
    setData((d) => ({ ...d, budgets: { ...d.budgets, [category]: value } }));
  };

  const addCategory = (cat) => {
    setData((d) => ({ ...d, categories: [...(d.categories || DEFAULT_CATEGORIES), cat] }));
  };
  const removeCategory = (id) => {
    setData((d) => ({ ...d, categories: (d.categories || DEFAULT_CATEGORIES).filter((c) => c.id !== id) }));
  };

  const resetToBlank = () => {
    setConfirmDialog({
      text: "Isso vai apagar todos os dados (inclusive os de exemplo) e começar do zero. Deseja continuar?",
      onConfirm: () => { setData(emptyData()); setConfirmDialog(null); showToast("Tudo limpo. Bem-vinda ao seu novo jardim 🌱"); },
    });
  };

  const exportBackup = () => {
    downloadFile(`meu-jardim-financeiro-backup-${todayISO()}.json`, JSON.stringify(data, null, 2), "application/json");
    showToast("Backup exportado 🌷");
  };

  const importBackup = (file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        setData(migrateData(parsed, emptyData()));
        showToast("Backup importado com sucesso 🌷");
      } catch (err) {
        showToast("Não foi possível ler este arquivo.", "danger");
      }
    };
    reader.readAsText(file);
  };

  const exportExpensesCSV = () => {
    const rows = data.expenses.map((e) => ({
      ...e,
      cardName: e.paymentMethod === CREDIT ? (data.cards.find((c) => c.id === e.cardId)?.name || "") : "",
    }));
    const csv = toCSV(rows, ["date", "description", "value", "category", "subcategory", "paymentMethod", "cardName", "installments", "notes"]);
    downloadFile(`despesas-${selectedMonth}.csv`, csv, "text/csv;charset=utf-8");
    showToast("CSV exportado 🌷");
  };

  /* ------------------------------ cálculos -------------------------------- */

  const computed = useMemo(() => {
    const monthExpenses = data.expenses.filter((e) => monthKey(e.date) === selectedMonth);
    const monthIncomes = data.incomes.filter((i) => monthKey(i.date) === selectedMonth);
    const prevMonthKey = addMonthsToKey(selectedMonth, -1);
    const prevMonthExpenses = data.expenses.filter((e) => monthKey(e.date) === prevMonthKey);
    const prevMonthIncomes = data.incomes.filter((i) => monthKey(i.date) === prevMonthKey);

    const totalExpenses = monthExpenses.reduce((s, e) => s + Number(e.value), 0);
    const totalIncomes = monthIncomes.reduce((s, e) => s + Number(e.value), 0);
    const prevTotalExpenses = prevMonthExpenses.reduce((s, e) => s + Number(e.value), 0);
    const prevTotalIncomes = prevMonthIncomes.reduce((s, e) => s + Number(e.value), 0);

    const saldo = totalIncomes - totalExpenses;
    const prevSaldo = prevTotalIncomes - prevTotalExpenses;
    const pctRenda = totalIncomes > 0 ? (totalExpenses / totalIncomes) * 100 : 0;
    const podeGastar = totalIncomes - totalExpenses;
    const expensesChangePct = prevTotalExpenses > 0 ? ((totalExpenses - prevTotalExpenses) / prevTotalExpenses) * 100 : (totalExpenses > 0 ? 100 : 0);

    const cardTotalMonth = monthExpenses.filter((e) => e.paymentMethod === "Cartão de Crédito").reduce((s, e) => s + Number(e.value), 0);

    // saldo geral acumulado (todas as receitas - todas as despesas até o fim do mês selecionado)
    const allUntil = (list) => list.filter((x) => monthKey(x.date) <= selectedMonth);
    const cumIncomes = allUntil(data.incomes).reduce((s, e) => s + Number(e.value), 0);
    const cumExpenses = allUntil(data.expenses).reduce((s, e) => s + Number(e.value), 0);
    const saldoDisponivel = cumIncomes - cumExpenses;

    // categoria totals
    const byCategory = {};
    monthExpenses.forEach((e) => { byCategory[e.category] = (byCategory[e.category] || 0) + Number(e.value); });
    const categoryTotals = Object.entries(byCategory).map(([name, value]) => ({ name, value, ...catInfo(categories, name) })).sort((a, b) => b.value - a.value);

    const prevByCategory = {};
    prevMonthExpenses.forEach((e) => { prevByCategory[e.category] = (prevByCategory[e.category] || 0) + Number(e.value); });

    // próximas contas (baseado na data real de hoje, não no mês selecionado)
    const upcomingBills = data.fixedBills
      .map((b) => {
        const paidThisMonth = (b.paidMonths || []).includes(currentMonthKey());
        const due = daysUntil(`${currentMonthKey()}-${String(Math.min(b.dueDay, daysInMonth(...currentMonthKey().split("-").map(Number)))).padStart(2, "0")}`);
        return { ...b, daysUntilDue: due, paidThisMonth };
      })
      .filter((b) => !b.paidThisMonth)
      .sort((a, b) => a.daysUntilDue - b.daysUntilDue);

    // cartões: uso = despesas pendentes vinculadas ao cartão
    const cardsWithUsage = data.cards.map((c) => {
      const usage = computeCardUsage(c, data.expenses);
      const cardExpenses = data.expenses.filter((e) => e.paymentMethod === CREDIT && e.cardId === c.id);
      const thisMonthTotal = cardExpenses.filter((e) => monthKey(e.date) === selectedMonth).reduce((sum, e) => sum + Number(e.value), 0);
      const nextMonthTotal = cardExpenses.filter((e) => monthKey(e.date) === addMonthsToKey(selectedMonth, 1)).reduce((sum, e) => sum + Number(e.value), 0);
      const installmentPurchases = {};
      cardExpenses.filter((e) => e.installments > 1).forEach((e) => {
        const key = e.parentId || e.id;
        if (!installmentPurchases[key]) installmentPurchases[key] = [];
        installmentPurchases[key].push(e);
      });
      return { ...c, ...usage, thisMonthTotal, nextMonthTotal, installmentPurchases: Object.values(installmentPurchases) };
    });

    // orçamento
    const budgetUsage = Object.entries(data.budgets || {}).map(([cat, limit]) => {
      const spent = byCategory[cat] || 0;
      const pct = limit > 0 ? (spent / limit) * 100 : 0;
      return { category: cat, limit, spent, pct, remaining: limit - spent, ...catInfo(categories, cat) };
    });

    // metas
    const goalsWithProgress = data.goals.map((g) => ({ ...g, pct: g.target > 0 ? Math.min(100, (g.saved / g.target) * 100) : 0 }));

    // poupança
    const totalSaved = data.savingsEntries.reduce((s, e) => s + (e.type === "deposit" ? Number(e.value) : -Number(e.value)), 0);
    const monthSavings = data.savingsEntries.filter((e) => monthKey(e.date) === selectedMonth);
    const monthDeposits = monthSavings.filter((e) => e.type === "deposit").reduce((s, e) => s + Number(e.value), 0);
    const monthWithdrawals = monthSavings.filter((e) => e.type === "withdraw").reduce((s, e) => s + Number(e.value), 0);
    const totalInvested = data.categoryInvested || 0;

    // últimos 6 meses (para gráficos)
    const last6 = [];
    for (let i = 5; i >= 0; i--) {
      const mk = addMonthsToKey(selectedMonth, -i);
      const inc = data.incomes.filter((e) => monthKey(e.date) === mk).reduce((s, e) => s + Number(e.value), 0);
      const exp = data.expenses.filter((e) => monthKey(e.date) === mk).reduce((s, e) => s + Number(e.value), 0);
      last6.push({ month: MONTH_SHORT[Number(mk.split("-")[1]) - 1], mk, receitas: inc, despesas: exp, saldo: inc - exp });
    }

    // saldo acumulado evolução (6 meses)
    let running = 0;
    const balanceEvolution = last6.map((m) => { running += m.saldo; return { month: m.month, saldo: Math.round(running * 100) / 100 }; });

    // alertas
    const alerts = [];
    upcomingBills.forEach((b) => {
      if (b.daysUntilDue < 0) alerts.push({ type: "danger", icon: "⏰", text: `Conta "${b.name}" está atrasada.` });
      else if (b.daysUntilDue <= 5) alerts.push({ type: "warn", icon: "📅", text: `Conta "${b.name}" vence em ${b.daysUntilDue === 0 ? "hoje" : b.daysUntilDue + " dia(s)"}.` });
    });
    cardsWithUsage.forEach((c) => {
      if (c.pct >= 80) alerts.push({ type: c.pct >= 100 ? "danger" : "warn", icon: "💳", text: `Cartão "${c.name}" está com ${c.pct.toFixed(0)}% do limite utilizado.` });
    });
    budgetUsage.forEach((b) => {
      if (b.pct >= 100) alerts.push({ type: "danger", icon: b.emoji, text: `Você ultrapassou o orçamento de ${b.category} (${formatBRL(b.spent)} de ${formatBRL(b.limit)}).` });
      else if (b.pct >= 85) alerts.push({ type: "warn", icon: b.emoji, text: `Orçamento de ${b.category} quase no limite (${b.pct.toFixed(0)}%).` });
    });
    categoryTotals.forEach((c) => {
      const prev = prevByCategory[c.name] || 0;
      if (prev > 0 && c.value > prev * 1.3) alerts.push({ type: "warn", icon: c.emoji, text: `${c.name} está ${Math.round(((c.value - prev) / prev) * 100)}% acima da média do mês anterior.` });
    });
    goalsWithProgress.forEach((g) => {
      if (g.pct >= 90 && g.pct < 100) alerts.push({ type: "success", icon: g.icon, text: `Meta "${g.name}" quase concluída (${g.pct.toFixed(0)}%)!` });
    });

    // insights
    const insights = [];
    categoryTotals.forEach((c) => {
      const prev = prevByCategory[c.name] || 0;
      if (prev > 0) {
        const diff = ((c.value - prev) / prev) * 100;
        if (diff <= -10) insights.push(`🌷 Você gastou ${Math.abs(diff).toFixed(0)}% menos com ${c.name.toLowerCase()} este mês.`);
      }
    });
    const increases = categoryTotals
      .map((c) => ({ ...c, diff: prevByCategory[c.name] ? ((c.value - prevByCategory[c.name]) / prevByCategory[c.name]) * 100 : (c.value > 0 ? 100 : 0) }))
      .filter((c) => c.diff > 0)
      .sort((a, b) => b.diff - a.diff)[0];
    if (increases) insights.push(`${increases.emoji} ${increases.name} foi sua categoria com maior aumento em relação ao mês passado (+${increases.diff.toFixed(0)}%).`);
    if (totalIncomes > 0) insights.push(`✨ Você ainda pode gastar ${formatBRL(Math.max(0, totalIncomes - totalExpenses))} este mês mantendo sua renda em dia.`);
    if (data.goals.length > 0) {
      const avgMonthlyDeposit = data.savingsEntries.filter((e) => e.type === "deposit").length > 0
        ? data.savingsEntries.filter((e) => e.type === "deposit").reduce((s, e) => s + Number(e.value), 0) / Math.max(1, new Set(data.savingsEntries.filter((e) => e.type === "deposit").map((e) => monthKey(e.date))).size)
        : 0;
      const g = goalsWithProgress.find((g) => g.pct < 100);
      if (g && avgMonthlyDeposit > 0) {
        const remaining = g.target - g.saved;
        const months = Math.ceil(remaining / avgMonthlyDeposit);
        insights.push(`🐷 Mantendo sua média de aportes, você atingirá a meta "${g.name}" em aproximadamente ${months} ${months === 1 ? "mês" : "meses"}.`);
      }
    }

    return {
      monthExpenses, monthIncomes, totalExpenses, totalIncomes, saldo, prevSaldo, pctRenda, podeGastar,
      expensesChangePct, cardTotalMonth, saldoDisponivel, categoryTotals, upcomingBills, cardsWithUsage,
      budgetUsage, goalsWithProgress, totalSaved, monthDeposits, monthWithdrawals, last6, balanceEvolution,
      alerts, insights, prevByCategory,
    };
  }, [data, selectedMonth, categories]);

  if (loading) {
    return (
      <div className="jardim-root flex items-center justify-center" style={{ minHeight: 480 }}>
        <GlobalStyle />
        <div className="text-center">
          <Flower2 className="animate-pulse mx-auto mb-3" size={32} color="#D88AA8" />
          <p style={{ color: "var(--ink-soft)" }}>Regando seu jardim financeiro…</p>
        </div>
      </div>
    );
  }

  /* ------------------------------ navegação -------------------------------- */

  const NAV_ITEMS = [
    { id: "dashboard", label: "Início", icon: Home },
    { id: "expenses", label: "Gastos", icon: Wallet },
    { id: "income", label: "Receitas", icon: TrendingUp },
    { id: "cards", label: "Cartões", icon: CreditCard },
    { id: "bills", label: "Contas fixas", icon: Calendar },
    { id: "budget", label: "Orçamento", icon: Target },
    { id: "goals", label: "Metas", icon: Sparkles },
    { id: "savings", label: "Reserva", icon: PiggyBank },
    { id: "reports", label: "Relatórios", icon: BarChart2 },
  ];

  const MOBILE_NAV = [
    { id: "dashboard", label: "Início", icon: Home },
    { id: "expenses", label: "Gastos", icon: Wallet },
    { id: "__add__", label: "", icon: Plus },
    { id: "reports", label: "Relatórios", icon: BarChart2 },
    { id: "goals", label: "Metas", icon: Sparkles },
  ];

  return (
    <div className="jardim-root">
      <GlobalStyle />
      {/* --------------------------- topo / header --------------------------- */}
      <div className="flex" style={{ minHeight: "100vh" }}>
        {/* Sidebar desktop */}
        <aside className="jd-desktop-only" style={{ width: 232, borderRight: "1px solid var(--line)", background: "var(--white)" }}>
          <div className="p-6 flex items-center gap-2">
            <Flower2 size={24} color="var(--rose-deep)" />
            <span className="font-display font-semibold" style={{ fontSize: 19, color: "var(--wine-dark)" }}>Meu Jardim<br/>Financeiro</span>
          </div>
          <nav className="px-3 flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`jd-nav-item flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium text-left ${tab === item.id ? "active" : ""}`}
              >
                <item.icon size={17} />
                {item.label}
              </button>
            ))}
          </nav>
          <div className="px-3 mt-6">
            <button onClick={() => { setEditingExpense(null); setShowExpenseForm(true); }} className="jd-btn-primary w-full py-2.5 text-sm flex items-center justify-center gap-2">
              <Plus size={16} /> Nova despesa
            </button>
          </div>
          <div className="px-3 mt-8 flex flex-col gap-1">
            <button onClick={exportBackup} className="jd-btn-ghost flex items-center gap-2 px-3.5 py-2 text-xs"><Download size={14}/> Exportar backup</button>
            <button onClick={() => fileInputRef.current?.click()} className="jd-btn-ghost flex items-center gap-2 px-3.5 py-2 text-xs"><Upload size={14}/> Importar backup</button>
            <button onClick={resetToBlank} className="jd-btn-ghost flex items-center gap-2 px-3.5 py-2 text-xs" style={{ color: "var(--danger)" }}><Trash2 size={14}/> Limpar dados</button>
          </div>
        </aside>

        {/* Conteúdo */}
        <main className="flex-1 min-w-0" style={{ paddingBottom: 96 }}>
          <header className="jd-mobile-only flex items-center justify-between px-4 pt-5 pb-2">
            <div className="flex items-center gap-1.5">
              <Flower2 size={20} color="var(--rose-deep)" />
              <span className="font-display font-semibold" style={{ fontSize: 18, color: "var(--wine-dark)" }}>Meu Jardim Financeiro</span>
            </div>
            <div className="flex items-center gap-2">
              <SaveIndicator status={saveStatus} onRetry={() => doSaveRef.current()} />
              <button className="jd-btn-secondary p-2" title="Menu" onClick={() => setShowMobileMenu(true)}><Menu size={18} /></button>
            </div>
          </header>

          <div className="px-4 sm:px-8 pt-3 sm:pt-6 max-w-6xl mx-auto">
            <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
              <h2 className="font-display font-semibold hidden sm:block" style={{ fontSize: 26, color: "var(--wine-dark)" }}>
                {NAV_ITEMS.find((n) => n.id === tab)?.label || "Início"}
              </h2>
              <div className="flex items-center gap-3">
                <span className="jd-desktop-only"><SaveIndicator status={saveStatus} onRetry={() => doSaveRef.current()} /></span>
                <MonthSelector selectedMonth={selectedMonth} setSelectedMonth={setSelectedMonth} />
              </div>
            </div>

            {loadFailed && (
              <div className="jd-card p-4 mb-5 flex flex-wrap items-center justify-between gap-3" style={{ background: "var(--warn-bg)", border: "none" }}>
                <p className="text-sm" style={{ color: "var(--ink)" }}>
                  Não consegui ler seus dados salvos agora. Para não sobrescrever nada, o salvamento automático está pausado.
                </p>
                <button className="jd-btn-primary px-4 py-2 text-sm" onClick={loadData}>Tentar novamente</button>
              </div>
            )}

            {tab === "dashboard" && (
              <DashboardView computed={computed} data={data} categories={categories} selectedMonth={selectedMonth}
                onAddExpense={() => { setEditingExpense(null); setShowExpenseForm(true); }} />
            )}
            {tab === "expenses" && (
              <ExpensesView data={data} computed={computed} categories={categories}
                onAdd={() => { setEditingExpense(null); setShowExpenseForm(true); }}
                onEdit={(e) => { setEditingExpense(e); setShowExpenseForm(true); }}
                onDelete={deleteExpense} onExportCSV={exportExpensesCSV}
                onManageCategories={() => setShowCategoryManager(true)} />
            )}
            {tab === "income" && (
              <IncomeView data={data} computed={computed}
                onAdd={() => { setEditingIncome(null); setShowIncomeForm(true); }}
                onEdit={(i) => { setEditingIncome(i); setShowIncomeForm(true); }}
                onDelete={deleteIncome} />
            )}
            {tab === "cards" && (
              <CardsView computed={computed} data={data} categories={categories}
                onAdd={() => { setEditingCard(null); setShowCardForm(true); }}
                onEdit={(c) => { setEditingCard(c); setShowCardForm(true); }}
                onDelete={deleteCard} onUpdateLimit={updateCardLimit} selectedMonth={selectedMonth} />
            )}
            {tab === "bills" && (
              <BillsView data={data} computed={computed} categories={categories} selectedMonth={selectedMonth}
                onAdd={() => { setEditingBill(null); setShowBillForm(true); }}
                onEdit={(b) => { setEditingBill(b); setShowBillForm(true); }}
                onDelete={deleteBill} onTogglePaid={toggleBillPaid} />
            )}
            {tab === "budget" && (
              <BudgetView computed={computed} categories={categories} budgets={data.budgets} setBudget={setBudget} />
            )}
            {tab === "goals" && (
              <GoalsView computed={computed}
                onAdd={() => { setEditingGoal(null); setShowGoalForm(true); }}
                onEdit={(g) => { setEditingGoal(g); setShowGoalForm(true); }}
                onDelete={deleteGoal} onDeposit={(g) => setShowGoalDeposit(g)} />
            )}
            {tab === "savings" && (
              <SavingsView data={data} computed={computed}
                onAdd={() => setShowSavingsForm(true)} onDelete={deleteSavingsEntry} />
            )}
            {tab === "reports" && (
              <ReportsView data={data} computed={computed} categories={categories} selectedMonth={selectedMonth} />
            )}
          </div>
        </main>
      </div>

      {/* --------------------------- bottom nav mobile --------------------------- */}
      <nav className="jd-mobile-only jd-bottom-nav fixed bottom-0 left-0 right-0 z-40 bg-white flex items-center justify-around px-2" style={{ height: 68 }}>
        {MOBILE_NAV.map((item) =>
          item.id === "__add__" ? (
            <button key="add" onClick={() => { setEditingExpense(null); setShowExpenseForm(true); }} className="jd-fab rounded-full flex items-center justify-center text-white" style={{ width: 52, height: 52, marginTop: -22 }}>
              <Plus size={26} />
            </button>
          ) : (
            <button key={item.id} onClick={() => setTab(item.id)} className="flex flex-col items-center gap-0.5 py-1.5 px-2" style={{ color: tab === item.id ? "var(--wine)" : "var(--ink-soft)" }}>
              <item.icon size={20} strokeWidth={tab === item.id ? 2.4 : 1.8} />
              <span style={{ fontSize: 10.5, fontWeight: tab === item.id ? 600 : 400 }}>{item.label}</span>
            </button>
          )
        )}
      </nav>

      {/* --------------------------- toast --------------------------- */}
      {toast && (
        <div className="fixed z-[70] left-1/2 jd-fade-in" style={{ bottom: 84, transform: "translateX(-50%)" }}>
          <div className="jd-card px-5 py-3 flex items-center gap-2 text-sm font-medium" style={{
            color: toast.kind === "danger" ? "var(--danger)" : toast.kind === "warn" ? "var(--warn)" : "var(--wine-dark)",
            whiteSpace: "nowrap",
          }}>
            {toast.text}
          </div>
        </div>
      )}

      <input ref={fileInputRef} type="file" accept="application/json" className="hidden" onChange={(e) => { if (e.target.files[0]) importBackup(e.target.files[0]); e.target.value = ""; }} />

      {showMobileMenu && (
        <Modal title="Menu" onClose={() => setShowMobileMenu(false)}>
          <div className="grid grid-cols-2 gap-2 mb-4">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                onClick={() => { setTab(item.id); setShowMobileMenu(false); }}
                className={`jd-nav-item flex items-center gap-2.5 px-3.5 py-3 text-sm font-medium text-left ${tab === item.id ? "active" : ""}`}
                style={{ border: "1.5px solid var(--line)" }}
              >
                <item.icon size={17} /> {item.label}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-1" style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
            <button onClick={() => { exportBackup(); setShowMobileMenu(false); }} className="jd-btn-ghost flex items-center gap-2 px-3.5 py-2.5 text-sm"><Download size={15}/> Exportar backup</button>
            <button onClick={() => { setShowMobileMenu(false); fileInputRef.current?.click(); }} className="jd-btn-ghost flex items-center gap-2 px-3.5 py-2.5 text-sm"><Upload size={15}/> Importar backup</button>
            <button onClick={() => { setShowMobileMenu(false); resetToBlank(); }} className="jd-btn-ghost flex items-center gap-2 px-3.5 py-2.5 text-sm" style={{ color: "var(--danger)" }}><Trash2 size={15}/> Limpar dados</button>
          </div>
        </Modal>
      )}

      {confirmDialog && <ConfirmDialog text={confirmDialog.text} onConfirm={confirmDialog.onConfirm} onCancel={() => setConfirmDialog(null)} />}

      {/* --------------------------- modais --------------------------- */}
      {showExpenseForm && (
        <ExpenseFormModal
          initial={editingExpense}
          categories={categories}
          cards={computed.cardsWithUsage}
          onSave={saveExpense}
          onClose={() => { setShowExpenseForm(false); setEditingExpense(null); }}
        />
      )}
      {showIncomeForm && (
        <IncomeFormModal initial={editingIncome} onSave={saveIncome} onClose={() => { setShowIncomeForm(false); setEditingIncome(null); }} />
      )}
      {showCardForm && (
        <CardFormModal initial={editingCard} onSave={saveCard} onClose={() => { setShowCardForm(false); setEditingCard(null); }} />
      )}
      {showBillForm && (
        <BillFormModal initial={editingBill} categories={categories} onSave={saveBill} onClose={() => { setShowBillForm(false); setEditingBill(null); }} />
      )}
      {showGoalForm && (
        <GoalFormModal initial={editingGoal} onSave={saveGoal} onClose={() => { setShowGoalForm(false); setEditingGoal(null); }} />
      )}
      {showSavingsForm && (
        <SavingsFormModal onSave={saveSavingsEntry} onClose={() => setShowSavingsForm(false)} />
      )}
      {showCategoryManager && (
        <CategoryManagerModal categories={categories} onAdd={addCategory} onRemove={removeCategory} onClose={() => setShowCategoryManager(false)} />
      )}
      {showGoalDeposit && (
        <GoalDepositModal goal={showGoalDeposit} onSave={(amount) => depositToGoal(showGoalDeposit, amount)} onClose={() => setShowGoalDeposit(null)} />
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Dashboard                                                                */
/* ---------------------------------------------------------------------- */

function DashboardView({ computed, data, categories, selectedMonth, onAddExpense }) {
  const { totalIncomes, totalExpenses, saldo, pctRenda, podeGastar, upcomingBills, cardTotalMonth,
    saldoDisponivel, expensesChangePct, categoryTotals, alerts, insights, last6 } = computed;

  return (
    <div className="jd-fade-in flex flex-col gap-6">
      {/* Hero */}
      <div className="jd-card p-5 sm:p-7 relative overflow-hidden" style={{ background: "linear-gradient(135deg, var(--rose-light) 0%, var(--lilac-light) 100%)", border: "none" }}>
        <BotanicalFlourish style={{ position: "absolute", top: -6, right: 12 }} size={72} opacity={0.55} />
        <p className="text-sm font-medium mb-1" style={{ color: "var(--wine)" }}>Saldo do mês</p>
        <div className="font-display font-semibold" style={{ fontSize: 40, color: saldo >= 0 ? "var(--wine-dark)" : "var(--danger)" }}>
          {formatBRL(saldo)}
        </div>
        <p className="text-xs mt-2" style={{ color: "var(--ink-soft)" }}>
          Saldo geral acumulado até {monthLabel(selectedMonth)}: <strong style={{ color: "var(--wine)" }}>{formatBRL(saldoDisponivel)}</strong>
        </p>
        <button onClick={onAddExpense} className="jd-btn-primary mt-4 px-5 py-2.5 text-sm flex items-center gap-2 w-fit">
          <Plus size={16} /> Adicionar despesa
        </button>
      </div>

      {/* Stat grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard icon={<TrendingUp size={16} color="var(--success)" />} label="Receitas do mês" value={formatBRL(totalIncomes)} accent="var(--success-bg)" />
        <StatCard icon={<TrendingDown size={16} color="var(--danger)" />} label="Despesas do mês" value={formatBRL(totalExpenses)}
          sub={`${expensesChangePct >= 0 ? "+" : ""}${expensesChangePct.toFixed(0)}% vs mês anterior`}
          subColor={expensesChangePct > 0 ? "var(--danger)" : "var(--success)"} accent="var(--danger-bg)" />
        <StatCard icon={<Target size={16} color="var(--wine)" />} label="% da renda gasto" value={`${pctRenda.toFixed(0)}%`} />
        <StatCard icon={<Sparkles size={16} color="var(--lilac)" />} label="Ainda posso gastar" value={formatBRL(Math.max(0, podeGastar))} accent="var(--lilac-light)" />
        <StatCard icon={<CreditCard size={16} color="var(--wine)" />} label="Gasto no cartão" value={formatBRL(cardTotalMonth)} />
        <StatCard icon={<Wallet size={16} color="var(--wine)" />} label="Saldo disponível" value={formatBRL(saldoDisponivel)} />
        <StatCard icon={<Calendar size={16} color="var(--warn)" />} label="Próximas contas" value={upcomingBills.length} accent="var(--warn-bg)"
          sub={upcomingBills[0] ? `${upcomingBills[0].name} em ${upcomingBills[0].daysUntilDue}d` : "Tudo em dia"} />
        <StatCard icon={<BarChart2 size={16} color="var(--lilac)" />} label="Comparado ao mês anterior"
          value={`${computed.saldo - computed.prevSaldo >= 0 ? "+" : ""}${formatBRL(computed.saldo - computed.prevSaldo)}`} />
      </div>

      {/* Alertas */}
      {alerts.length > 0 && (
        <div className="jd-card p-4 sm:p-5">
          <h3 className="font-display font-semibold mb-3 flex items-center gap-2" style={{ fontSize: 18, color: "var(--wine-dark)" }}>
            <AlertTriangle size={17} color="var(--warn)" /> Alertas
          </h3>
          <div className="flex flex-col gap-2">
            {alerts.slice(0, 6).map((a, i) => (
              <div key={i} className={`jd-badge ${a.type === "danger" ? "jd-badge-danger" : a.type === "success" ? "jd-badge-success" : "jd-badge-warn"}`} style={{ width: "fit-content", padding: "8px 14px", fontSize: 13, fontWeight: 500, borderRadius: 12 }}>
                <span>{a.icon}</span> {a.text}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Insights */}
      {insights.length > 0 && (
        <div className="jd-card p-4 sm:p-5" style={{ background: "var(--nude-light)", border: "none" }}>
          <h3 className="font-display font-semibold mb-3 flex items-center gap-2" style={{ fontSize: 18, color: "var(--wine-dark)" }}>
            <Sparkles size={17} color="var(--rose-deep)" /> Insights do seu jardim
          </h3>
          <div className="flex flex-col gap-2.5">
            {insights.map((t, i) => <p key={i} className="text-sm" style={{ color: "var(--ink)" }}>{t}</p>)}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jd-card p-4 sm:p-5">
          <h3 className="font-display font-semibold mb-3" style={{ fontSize: 17, color: "var(--wine-dark)" }}>Gastos por categoria</h3>
          {categoryTotals.length === 0 ? (
            <EmptyState emoji="🌸" text="Nenhuma despesa registrada neste mês ainda." />
          ) : (
            <ResponsiveContainer width="100%" height={230}>
              <PieChart>
                <Pie data={categoryTotals} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={2}>
                  {categoryTotals.map((c, i) => <Cell key={i} fill={c.color} />)}
                </Pie>
                <Tooltip formatter={(v) => formatBRL(v)} />
              </PieChart>
            </ResponsiveContainer>
          )}
          <div className="flex flex-wrap gap-2 mt-2">
            {categoryTotals.slice(0, 6).map((c, i) => (
              <span key={i} className="text-xs flex items-center gap-1" style={{ color: "var(--ink-soft)" }}>
                <span style={{ width: 8, height: 8, borderRadius: 99, background: c.color, display: "inline-block" }} /> {c.emoji} {c.name}
              </span>
            ))}
          </div>
        </div>

        <div className="jd-card p-4 sm:p-5">
          <h3 className="font-display font-semibold mb-3" style={{ fontSize: 17, color: "var(--wine-dark)" }}>Receitas x Despesas (6 meses)</h3>
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={last6}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F0DCE4" />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#8C6B78" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#8C6B78" }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v) => formatBRL(v)} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="receitas" fill="#7FAE85" radius={[6, 6, 0, 0]} name="Receitas" />
              <Bar dataKey="despesas" fill="#D88AA8" radius={[6, 6, 0, 0]} name="Despesas" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {upcomingBills.length > 0 && (
        <div className="jd-card p-4 sm:p-5">
          <h3 className="font-display font-semibold mb-3" style={{ fontSize: 17, color: "var(--wine-dark)" }}>Próximas contas</h3>
          <div className="flex flex-col gap-2">
            {upcomingBills.slice(0, 5).map((b) => (
              <div key={b.id} className="flex items-center justify-between py-2" style={{ borderBottom: "1px solid var(--line)" }}>
                <div>
                  <p className="text-sm font-medium" style={{ color: "var(--ink)" }}>{b.name}</p>
                  <p className="text-xs" style={{ color: "var(--ink-soft)" }}>Vence dia {b.dueDay}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium" style={{ color: "var(--wine)" }}>{formatBRL(b.value)}</p>
                  <span className={`jd-badge ${b.daysUntilDue < 0 ? "jd-badge-danger" : b.daysUntilDue <= 5 ? "jd-badge-warn" : "jd-badge-success"}`}>
                    {b.daysUntilDue < 0 ? "Atrasada" : b.daysUntilDue === 0 ? "Vence hoje" : `${b.daysUntilDue}d`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Despesas                                                                 */
/* ---------------------------------------------------------------------- */

function ExpensesView({ data, computed, categories, onAdd, onEdit, onDelete, onExportCSV, onManageCategories }) {
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterPayment, setFilterPayment] = useState("");
  const [sortBy, setSortBy] = useState("date-desc");
  const [showFilters, setShowFilters] = useState(false);

  let list = computed.monthExpenses.filter((e) => {
    if (search && !e.description.toLowerCase().includes(search.toLowerCase())) return false;
    if (filterCategory && e.category !== filterCategory) return false;
    if (filterPayment && e.paymentMethod !== filterPayment) return false;
    return true;
  });

  list = [...list].sort((a, b) => {
    if (sortBy === "date-desc") return b.date.localeCompare(a.date);
    if (sortBy === "date-asc") return a.date.localeCompare(b.date);
    if (sortBy === "value-desc") return b.value - a.value;
    if (sortBy === "value-asc") return a.value - b.value;
    return 0;
  });

  return (
    <div className="jd-fade-in flex flex-col gap-4">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="relative flex-1" style={{ minWidth: 200 }}>
          <Search size={16} style={{ position: "absolute", left: 12, top: 12, color: "var(--ink-soft)" }} />
          <input className="jd-input" style={{ paddingLeft: 36 }} placeholder="Buscar despesa…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowFilters((s) => !s)} className="jd-btn-secondary px-4 py-2.5 text-sm flex items-center gap-2"><Filter size={15}/> Filtros</button>
          <button onClick={onExportCSV} className="jd-btn-secondary px-4 py-2.5 text-sm flex items-center gap-2"><Download size={15}/> CSV</button>
          <button onClick={onAdd} className="jd-btn-primary px-4 py-2.5 text-sm flex items-center gap-2"><Plus size={15}/> Nova</button>
        </div>
      </div>

      {showFilters && (
        <div className="jd-card p-4 flex flex-wrap gap-3">
          <select className="jd-input" style={{ width: "auto" }} value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
            <option value="">Todas categorias</option>
            {categories.map((c) => <option key={c.id} value={c.name}>{c.emoji} {c.name}</option>)}
          </select>
          <select className="jd-input" style={{ width: "auto" }} value={filterPayment} onChange={(e) => setFilterPayment(e.target.value)}>
            <option value="">Toda forma de pagamento</option>
            {PAYMENT_METHODS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <select className="jd-input" style={{ width: "auto" }} value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="date-desc">Data (recente)</option>
            <option value="date-asc">Data (antiga)</option>
            <option value="value-desc">Maior valor</option>
            <option value="value-asc">Menor valor</option>
          </select>
          <button onClick={onManageCategories} className="jd-btn-ghost px-3 py-2 text-xs ml-auto">Gerenciar categorias</button>
        </div>
      )}

      <div className="jd-card overflow-hidden">
        {list.length === 0 ? (
          <EmptyState emoji="🌷" text="Nenhuma despesa encontrada para este período." action={<button onClick={onAdd} className="jd-btn-primary px-4 py-2 text-sm">Adicionar despesa</button>} />
        ) : (
          <div className="jd-scrollbar" style={{ overflowX: "auto" }}>
            {list.map((e) => {
              const c = catInfo(categories, e.category);
              return (
                <div key={e.id} className="jd-table-row flex items-center gap-3 px-4 sm:px-5 py-3" style={{ borderBottom: "1px solid var(--line)" }}>
                  <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: c.color + "33" }}>
                    <span style={{ fontSize: 16 }}>{c.emoji}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate" style={{ color: "var(--ink)" }}>{e.description}</p>
                    <p className="text-xs" style={{ color: "var(--ink-soft)" }}>
                      {new Date(e.date + "T00:00:00").toLocaleDateString("pt-BR")} · {e.category}{e.subcategory ? ` · ${e.subcategory}` : ""} · {e.paymentMethod}{e.paymentMethod === CREDIT ? ` · ${data.cards.find((c) => c.id === e.cardId)?.name || "cartão removido"}` : ""}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-sm font-semibold" style={{ color: "var(--wine)" }}>{formatBRL(e.value)}</p>
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    <button onClick={() => onEdit(e)} className="jd-btn-ghost p-2"><Edit2 size={14} /></button>
                    <button onClick={() => onDelete(e.id)} className="jd-btn-ghost p-2" style={{ color: "var(--danger)" }}><Trash2 size={14} /></button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      <p className="text-xs text-center" style={{ color: "var(--ink-soft)" }}>{list.length} lançamento(s) · Total: {formatBRL(list.reduce((s, e) => s + Number(e.value), 0))}</p>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Receitas                                                                 */
/* ---------------------------------------------------------------------- */

function IncomeView({ data, computed, onAdd, onEdit, onDelete }) {
  const list = [...computed.monthIncomes].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className="jd-fade-in flex flex-col gap-4">
      <div className="flex justify-between items-center">
        <StatCard icon={<TrendingUp size={16} color="var(--success)" />} label="Total de receitas no mês" value={formatBRL(computed.totalIncomes)} accent="var(--success-bg)" />
        <div style={{ width: 12 }} />
        <button onClick={onAdd} className="jd-btn-primary px-4 py-2.5 text-sm flex items-center gap-2 h-fit"><Plus size={15}/> Nova receita</button>
      </div>
      <div className="jd-card overflow-hidden">
        {list.length === 0 ? (
          <EmptyState emoji="💐" text="Nenhuma receita registrada neste mês." action={<button onClick={onAdd} className="jd-btn-primary px-4 py-2 text-sm">Adicionar receita</button>} />
        ) : list.map((i) => (
          <div key={i.id} className="jd-table-row flex items-center gap-3 px-4 sm:px-5 py-3" style={{ borderBottom: "1px solid var(--line)" }}>
            <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: "var(--success-bg)" }}>
              <ArrowUpRight size={16} color="var(--success)" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate" style={{ color: "var(--ink)" }}>{i.description}</p>
              <p className="text-xs" style={{ color: "var(--ink-soft)" }}>{new Date(i.date + "T00:00:00").toLocaleDateString("pt-BR")} · {i.category} · {i.account}{i.recurring ? " · recorrente" : ""}</p>
            </div>
            <p className="text-sm font-semibold flex-shrink-0" style={{ color: "var(--success)" }}>+{formatBRL(i.value)}</p>
            <div className="flex gap-1 flex-shrink-0">
              <button onClick={() => onEdit(i)} className="jd-btn-ghost p-2"><Edit2 size={14} /></button>
              <button onClick={() => onDelete(i.id)} className="jd-btn-ghost p-2" style={{ color: "var(--danger)" }}><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Cartões                                                                   */
/* ---------------------------------------------------------------------- */

function CardsView({ computed, data, categories, onAdd, onEdit, onDelete, onUpdateLimit, selectedMonth }) {
  const [editingLimitId, setEditingLimitId] = useState(null);
  const [limitDraft, setLimitDraft] = useState("");
  const [limitError, setLimitError] = useState("");

  const startEditLimit = (c) => { setEditingLimitId(c.id); setLimitDraft(String(c.limitTotal)); setLimitError(""); };
  const confirmLimit = (c) => {
    const v = Number(limitDraft);
    if (!limitDraft || !(v > 0)) return setLimitError("Informe um limite maior que zero.");
    onUpdateLimit(c.id, Math.round(v * 100) / 100);
    setEditingLimitId(null);
  };

  // despesas no crédito que não apontam para um cartão existente (não entram em nenhum limite)
  const cardIds = new Set(data.cards.map((c) => c.id));
  const unlinked = data.expenses.filter((e) => e.paymentMethod === CREDIT && !cardIds.has(e.cardId));

  return (
    <div className="jd-fade-in flex flex-col gap-4">
      <div className="flex justify-end">
        <button onClick={onAdd} className="jd-btn-primary px-4 py-2.5 text-sm flex items-center gap-2"><Plus size={15}/> Novo cartão</button>
      </div>

      {unlinked.length > 0 && (
        <div className="jd-card p-4 text-sm" style={{ background: "var(--warn-bg)", border: "none", color: "var(--ink)" }}>
          {unlinked.length} despesa(s) no crédito estão sem cartão vinculado e por isso não entram em nenhum limite. Abra a aba Gastos, edite-as e escolha o cartão.
        </div>
      )}

      {computed.cardsWithUsage.length === 0 ? (
        <div className="jd-card"><EmptyState emoji="💳" text="Nenhum cartão cadastrado ainda." action={<button onClick={onAdd} className="jd-btn-primary px-4 py-2 text-sm">Cadastrar cartão</button>} /></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {computed.cardsWithUsage.map((c) => {
            const barColor = c.pct >= 90 ? "var(--danger)" : c.pct >= 70 ? "var(--warn)" : "linear-gradient(90deg, var(--rose), var(--lilac))";
            return (
              <div key={c.id} className="jd-card p-5">
                <div className="flex justify-between items-start mb-4">
                  <div className="p-4 rounded-2xl text-white flex-1 mr-3" style={{ background: "linear-gradient(135deg, var(--wine) 0%, var(--rose-deep) 100%)" }}>
                    <p className="text-xs opacity-80 mb-3">{c.bank}</p>
                    <p className="font-display font-semibold" style={{ fontSize: 20 }}>{c.name}</p>
                    <p className="text-xs opacity-80 mt-3">Fecha dia {c.closingDay} · Vence dia {c.dueDay}</p>
                  </div>
                  <div className="flex flex-col gap-1">
                    <button onClick={() => onEdit(c)} className="jd-btn-ghost p-2" title="Editar cartão"><Edit2 size={14} /></button>
                    <button onClick={() => onDelete(c.id)} className="jd-btn-ghost p-2" style={{ color: "var(--danger)" }} title="Excluir cartão"><Trash2 size={14} /></button>
                  </div>
                </div>

                {/* Os três valores principais */}
                <div className="flex flex-col gap-2 mb-3">
                  <div className="rounded-2xl px-4 py-3" style={{ background: "var(--nude-light)" }}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium" style={{ color: "var(--ink-soft)" }}>Limite total</span>
                      {editingLimitId === c.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number" step="0.01" min="0" autoFocus className="jd-input"
                            style={{ width: 110, padding: "6px 10px" }}
                            value={limitDraft}
                            onChange={(e) => { setLimitDraft(e.target.value); setLimitError(""); }}
                            onKeyDown={(e) => { if (e.key === "Enter") confirmLimit(c); if (e.key === "Escape") setEditingLimitId(null); }}
                          />
                          <button onClick={() => confirmLimit(c)} className="jd-btn-secondary p-2" title="Salvar limite"><Check size={14} /></button>
                          <button onClick={() => setEditingLimitId(null)} className="jd-btn-ghost p-2" title="Cancelar"><X size={14} /></button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1">
                          <span className="font-display font-semibold" style={{ fontSize: 20, color: "var(--ink)" }}>{formatBRL(c.limitTotal)}</span>
                          <button onClick={() => startEditLimit(c)} className="jd-btn-ghost p-1.5" title="Editar limite total"><Edit2 size={13} /></button>
                        </div>
                      )}
                    </div>
                    {editingLimitId === c.id && limitError && <p className="text-xs mt-1" style={{ color: "var(--danger)" }}>{limitError}</p>}
                  </div>

                  <div className="rounded-2xl px-4 py-3 flex items-center justify-between gap-2" style={{ background: "var(--rose-light)" }}>
                    <span className="text-xs font-medium" style={{ color: "var(--wine)" }}>Saldo utilizado</span>
                    <span className="font-display font-semibold" style={{ fontSize: 20, color: "var(--wine)" }}>{formatBRL(c.used)}</span>
                  </div>

                  <div className="rounded-2xl px-4 py-3 flex items-center justify-between gap-2" style={{ background: c.exceeded ? "var(--danger-bg)" : "var(--success-bg)" }}>
                    <span className="text-xs font-medium" style={{ color: c.exceeded ? "var(--danger)" : "var(--success)" }}>Limite disponível</span>
                    <span className="font-display font-semibold" style={{ fontSize: 22, color: c.exceeded ? "var(--danger)" : "var(--success)" }}>{formatBRL(Math.max(0, c.available))}</span>
                  </div>
                </div>

                <div className="jd-progress-track mb-1">
                  <div className="jd-progress-fill" style={{ width: `${Math.min(100, c.pct)}%`, background: barColor }} />
                </div>
                <p className="text-xs mb-3" style={{ color: c.exceeded ? "var(--danger)" : "var(--ink-soft)" }}>
                  {c.pct.toFixed(0)}% do limite utilizado
                  {c.exceeded && ` · limite excedido em ${formatBRL(-c.available)}`}
                </p>

                <div className="grid grid-cols-2 gap-3 pt-3" style={{ borderTop: "1px solid var(--line)" }}>
                  <div>
                    <p className="jd-label">Fatura atual (mês)</p>
                    <p className="text-sm font-semibold" style={{ color: "var(--wine)" }}>{formatBRL(c.thisMonthTotal)}</p>
                  </div>
                  <div>
                    <p className="jd-label">Próxima fatura</p>
                    <p className="text-sm font-semibold" style={{ color: "var(--ink)" }}>{formatBRL(c.nextMonthTotal)}</p>
                  </div>
                </div>

                {c.installmentPurchases.length > 0 && (
                  <div className="mt-3 pt-3" style={{ borderTop: "1px solid var(--line)" }}>
                    <p className="jd-label mb-2">Compras parceladas</p>
                    <div className="flex flex-col gap-1.5">
                      {c.installmentPurchases.slice(0, 4).map((group, gi) => {
                        const first = group[0];
                        const total = group.reduce((sum, g) => sum + Number(g.value), 0);
                        return (
                          <div key={gi} className="flex justify-between text-xs gap-2">
                            <span style={{ color: "var(--ink-soft)" }}>{first.description.split(" (parcela")[0]}</span>
                            <span style={{ color: "var(--wine)", whiteSpace: "nowrap" }}>{group.length}x · {formatBRL(total)}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Contas fixas                                                             */
/* ---------------------------------------------------------------------- */

function BillsView({ data, computed, categories, selectedMonth, onAdd, onEdit, onDelete, onTogglePaid }) {
  return (
    <div className="jd-fade-in flex flex-col gap-4">
      <div className="flex justify-end">
        <button onClick={onAdd} className="jd-btn-primary px-4 py-2.5 text-sm flex items-center gap-2"><Plus size={15}/> Nova conta fixa</button>
      </div>
      <div className="jd-card overflow-hidden">
        {data.fixedBills.length === 0 ? (
          <EmptyState emoji="📅" text="Nenhuma conta fixa cadastrada." action={<button onClick={onAdd} className="jd-btn-primary px-4 py-2 text-sm">Adicionar conta</button>} />
        ) : data.fixedBills.map((b) => {
          const paid = (b.paidMonths || []).includes(selectedMonth);
          const c = catInfo(categories, b.category);
          const dueThisMonth = daysUntil(`${selectedMonth}-${String(Math.min(b.dueDay, daysInMonth(...selectedMonth.split("-").map(Number)))).padStart(2, "0")}`);
          return (
            <div key={b.id} className="jd-table-row flex items-center gap-3 px-4 sm:px-5 py-3" style={{ borderBottom: "1px solid var(--line)" }}>
              <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: c.color + "33" }}>
                <span style={{ fontSize: 16 }}>{c.emoji}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium" style={{ color: "var(--ink)" }}>{b.name}</p>
                <p className="text-xs" style={{ color: "var(--ink-soft)" }}>Vence dia {b.dueDay} · {b.periodicity} · {b.paymentMethod}
                  {!paid && (dueThisMonth < 0 ? <span style={{ color: "var(--danger)" }}> · atrasada</span> : dueThisMonth <= 5 ? <span style={{ color: "var(--warn)" }}> · vence em breve</span> : null)}
                </p>
              </div>
              <p className="text-sm font-semibold flex-shrink-0" style={{ color: "var(--wine)" }}>{formatBRL(b.value)}</p>
              <button onClick={() => onTogglePaid(b)} className={`jd-badge flex-shrink-0`} style={{ cursor: "pointer", background: paid ? "var(--success-bg)" : "var(--nude-light)", color: paid ? "var(--success)" : "var(--ink-soft)" }}>
                {paid ? <><Check size={12}/> Paga</> : "Marcar paga"}
              </button>
              <div className="flex gap-1 flex-shrink-0">
                <button onClick={() => onEdit(b)} className="jd-btn-ghost p-2"><Edit2 size={14} /></button>
                <button onClick={() => onDelete(b.id)} className="jd-btn-ghost p-2" style={{ color: "var(--danger)" }}><Trash2 size={14} /></button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Orçamento                                                                */
/* ---------------------------------------------------------------------- */

function BudgetView({ computed, categories, budgets, setBudget }) {
  const [newCat, setNewCat] = useState(categories[0]?.name || "");
  const [newLimit, setNewLimit] = useState("");

  const usage = computed.budgetUsage;

  return (
    <div className="jd-fade-in flex flex-col gap-4">
      <div className="jd-card p-4 sm:p-5">
        <h3 className="font-display font-semibold mb-3" style={{ fontSize: 17, color: "var(--wine-dark)" }}>Definir limite por categoria</h3>
        <div className="flex flex-wrap gap-2">
          <select className="jd-input" style={{ width: "auto", flex: 1, minWidth: 160 }} value={newCat} onChange={(e) => setNewCat(e.target.value)}>
            {categories.map((c) => <option key={c.id} value={c.name}>{c.emoji} {c.name}</option>)}
          </select>
          <input className="jd-input" style={{ width: 130 }} type="number" step="0.01" placeholder="R$ limite" value={newLimit} onChange={(e) => setNewLimit(e.target.value)} />
          <button
            className="jd-btn-primary px-4 py-2.5 text-sm"
            onClick={() => { if (newCat && newLimit) { setBudget(newCat, Number(newLimit)); setNewLimit(""); } }}
          >Salvar</button>
        </div>
      </div>

      {usage.length === 0 ? (
        <div className="jd-card"><EmptyState emoji="🎯" text="Defina limites de orçamento para acompanhar seus gastos por categoria." /></div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {usage.map((b) => (
            <div key={b.category} className="jd-card p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium flex items-center gap-1.5" style={{ color: "var(--ink)" }}>{b.emoji} {b.category}</span>
                <button onClick={() => setBudget(b.category, undefined)} className="jd-btn-ghost p-1" style={{ color: "var(--danger)" }}><X size={13} /></button>
              </div>
              <div className="jd-progress-track mb-1.5">
                <div className="jd-progress-fill" style={{ width: `${Math.min(100, b.pct)}%`, background: b.pct >= 100 ? "var(--danger)" : b.pct >= 85 ? "var(--warn)" : "linear-gradient(90deg, var(--rose), var(--lilac))" }} />
              </div>
              <div className="flex justify-between text-xs" style={{ color: "var(--ink-soft)" }}>
                <span>{formatBRL(b.spent)} de {formatBRL(b.limit)}</span>
                <span style={{ color: b.remaining < 0 ? "var(--danger)" : "var(--success)" }}>{b.remaining < 0 ? `Excedeu ${formatBRL(-b.remaining)}` : `Restam ${formatBRL(b.remaining)}`}</span>
              </div>
              {b.pct >= 100 && (
                <p className="jd-badge jd-badge-danger mt-2" style={{ width: "fit-content" }}>Orçamento ultrapassado</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Metas                                                                     */
/* ---------------------------------------------------------------------- */

function GoalsView({ computed, onAdd, onEdit, onDelete, onDeposit }) {
  return (
    <div className="jd-fade-in flex flex-col gap-4">
      <div className="flex justify-end">
        <button onClick={onAdd} className="jd-btn-primary px-4 py-2.5 text-sm flex items-center gap-2"><Plus size={15}/> Nova meta</button>
      </div>
      {computed.goalsWithProgress.length === 0 ? (
        <div className="jd-card"><EmptyState emoji="🌷" text="Crie sua primeira meta financeira e acompanhe seu progresso." action={<button onClick={onAdd} className="jd-btn-primary px-4 py-2 text-sm">Criar meta</button>} /></div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {computed.goalsWithProgress.map((g) => (
            <div key={g.id} className="jd-card p-5">
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span style={{ fontSize: 24 }}>{g.icon}</span>
                  <div>
                    <p className="font-display font-semibold" style={{ fontSize: 18, color: "var(--wine-dark)" }}>{g.name}</p>
                    {g.deadline && <p className="text-xs" style={{ color: "var(--ink-soft)" }}>Prazo: {new Date(g.deadline + "T00:00:00").toLocaleDateString("pt-BR")}</p>}
                  </div>
                </div>
                <div className="flex gap-1">
                  <button onClick={() => onEdit(g)} className="jd-btn-ghost p-2"><Edit2 size={14} /></button>
                  <button onClick={() => onDelete(g.id)} className="jd-btn-ghost p-2" style={{ color: "var(--danger)" }}><Trash2 size={14} /></button>
                </div>
              </div>
              <div className="jd-progress-track mb-2 mt-3">
                <div className="jd-progress-fill" style={{ width: `${g.pct}%` }} />
              </div>
              <div className="flex justify-between items-center">
                <p className="text-sm" style={{ color: "var(--ink)" }}>{formatBRL(g.saved)} <span style={{ color: "var(--ink-soft)" }}>/ {formatBRL(g.target)}</span></p>
                <span className="font-display font-semibold" style={{ color: "var(--wine)" }}>{g.pct.toFixed(0)}%</span>
              </div>
              <button onClick={() => onDeposit(g)} className="jd-btn-secondary w-full py-2 text-sm mt-3">Guardar dinheiro</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Reserva e investimentos                                                  */
/* ---------------------------------------------------------------------- */

function SavingsView({ data, computed, onAdd, onDelete }) {
  const list = [...data.savingsEntries].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className="jd-fade-in flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-3">
        <StatCard icon={<PiggyBank size={16} color="var(--wine)" />} label="Total guardado" value={formatBRL(computed.totalSaved)} />
        <StatCard icon={<ArrowUpRight size={16} color="var(--success)" />} label="Adicionado no mês" value={formatBRL(computed.monthDeposits)} accent="var(--success-bg)" />
        <StatCard icon={<ArrowDownRight size={16} color="var(--danger)" />} label="Retirado no mês" value={formatBRL(computed.monthWithdrawals)} accent="var(--danger-bg)" />
      </div>
      <div className="flex justify-end">
        <button onClick={onAdd} className="jd-btn-primary px-4 py-2.5 text-sm flex items-center gap-2"><Plus size={15}/> Nova movimentação</button>
      </div>
      <div className="jd-card p-4 sm:p-5">
        <h3 className="font-display font-semibold mb-3" style={{ fontSize: 17, color: "var(--wine-dark)" }}>Evolução da reserva</h3>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={computed.last6}>
            <CartesianGrid strokeDasharray="3 3" stroke="#F0DCE4" />
            <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#8C6B78" }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: "#8C6B78" }} axisLine={false} tickLine={false} />
            <Tooltip formatter={(v) => formatBRL(v)} />
            <Line type="monotone" dataKey="saldo" stroke="#B39BDB" strokeWidth={2.5} dot={{ r: 3 }} name="Saldo acumulado" />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="jd-card overflow-hidden">
        {list.length === 0 ? <EmptyState emoji="🐷" text="Nenhuma movimentação registrada ainda." /> : list.map((s) => (
          <div key={s.id} className="jd-table-row flex items-center gap-3 px-4 sm:px-5 py-3" style={{ borderBottom: "1px solid var(--line)" }}>
            <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: s.type === "deposit" ? "var(--success-bg)" : "var(--danger-bg)" }}>
              {s.type === "deposit" ? <ArrowUpRight size={15} color="var(--success)" /> : <ArrowDownRight size={15} color="var(--danger)" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate" style={{ color: "var(--ink)" }}>{s.description}</p>
              <p className="text-xs" style={{ color: "var(--ink-soft)" }}>{new Date(s.date + "T00:00:00").toLocaleDateString("pt-BR")}</p>
            </div>
            <p className="text-sm font-semibold flex-shrink-0" style={{ color: s.type === "deposit" ? "var(--success)" : "var(--danger)" }}>
              {s.type === "deposit" ? "+" : "-"}{formatBRL(s.value)}
            </p>
            <button onClick={() => onDelete(s.id)} className="jd-btn-ghost p-2" style={{ color: "var(--danger)" }}><Trash2 size={14} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Relatórios                                                               */
/* ---------------------------------------------------------------------- */

function ReportsView({ data, computed, categories, selectedMonth }) {
  const [filterCategory, setFilterCategory] = useState("");
  const [filterPayment, setFilterPayment] = useState("");

  let filtered = data.expenses.filter((e) => {
    if (filterCategory && e.category !== filterCategory) return false;
    if (filterPayment && e.paymentMethod !== filterPayment) return false;
    return true;
  });

  const last6WithCategory = computed.last6;

  const cardExpensesByMonth = computed.last6.map((m) => ({
    month: m.month,
    cartao: data.expenses.filter((e) => e.paymentMethod === "Cartão de Crédito" && monthKey(e.date) === m.mk).reduce((s, e) => s + Number(e.value), 0),
  }));

  const consumingCategories = computed.categoryTotals.slice(0, 5);

  return (
    <div className="jd-fade-in flex flex-col gap-5">
      <div className="jd-card p-4 flex flex-wrap gap-3">
        <select className="jd-input" style={{ width: "auto" }} value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
          <option value="">Todas categorias</option>
          {categories.map((c) => <option key={c.id} value={c.name}>{c.emoji} {c.name}</option>)}
        </select>
        <select className="jd-input" style={{ width: "auto" }} value={filterPayment} onChange={(e) => setFilterPayment(e.target.value)}>
          <option value="">Toda forma de pagamento</option>
          {PAYMENT_METHODS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jd-card p-4 sm:p-5">
          <h3 className="font-display font-semibold mb-3" style={{ fontSize: 17, color: "var(--wine-dark)" }}>Despesas x Receitas (6 meses)</h3>
          <ResponsiveContainer width="100%" height={230}>
            <BarChart data={last6WithCategory}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F0DCE4" />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#8C6B78" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#8C6B78" }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v) => formatBRL(v)} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="receitas" fill="#7FAE85" radius={[6, 6, 0, 0]} name="Receitas" />
              <Bar dataKey="despesas" fill="#D88AA8" radius={[6, 6, 0, 0]} name="Despesas" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="jd-card p-4 sm:p-5">
          <h3 className="font-display font-semibold mb-3" style={{ fontSize: 17, color: "var(--wine-dark)" }}>Evolução do saldo</h3>
          <ResponsiveContainer width="100%" height={230}>
            <LineChart data={computed.balanceEvolution}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F0DCE4" />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#8C6B78" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#8C6B78" }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v) => formatBRL(v)} />
              <Line type="monotone" dataKey="saldo" stroke="#7A2E42" strokeWidth={2.5} dot={{ r: 3 }} name="Saldo" />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="jd-card p-4 sm:p-5">
          <h3 className="font-display font-semibold mb-3" style={{ fontSize: 17, color: "var(--wine-dark)" }}>Gastos no cartão por mês</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={cardExpensesByMonth}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F0DCE4" />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#8C6B78" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#8C6B78" }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v) => formatBRL(v)} />
              <Bar dataKey="cartao" fill="#7A2E42" radius={[6, 6, 0, 0]} name="Cartão" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="jd-card p-4 sm:p-5">
          <h3 className="font-display font-semibold mb-3" style={{ fontSize: 17, color: "var(--wine-dark)" }}>Categorias que mais consomem sua renda</h3>
          <div className="flex flex-col gap-3 mt-1">
            {consumingCategories.length === 0 ? <p className="text-sm" style={{ color: "var(--ink-soft)" }}>Sem dados neste mês.</p> :
              consumingCategories.map((c) => {
                const pctRenda = computed.totalIncomes > 0 ? (c.value / computed.totalIncomes) * 100 : 0;
                return (
                  <div key={c.name}>
                    <div className="flex justify-between text-sm mb-1">
                      <span>{c.emoji} {c.name}</span>
                      <span style={{ color: "var(--wine)" }}>{formatBRL(c.value)} ({pctRenda.toFixed(0)}% da renda)</span>
                    </div>
                    <div className="jd-progress-track">
                      <div className="jd-progress-fill" style={{ width: `${Math.min(100, pctRenda)}%`, background: c.color }} />
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>

      <div className="jd-card p-4 sm:p-5">
        <h3 className="font-display font-semibold mb-3" style={{ fontSize: 17, color: "var(--wine-dark)" }}>Lançamentos filtrados ({filtered.length})</h3>
        <div className="jd-scrollbar" style={{ maxHeight: 320, overflowY: "auto" }}>
          {filtered.slice(0, 100).map((e) => (
            <div key={e.id} className="flex justify-between text-sm py-2" style={{ borderBottom: "1px solid var(--line)" }}>
              <span style={{ color: "var(--ink)" }}>{new Date(e.date + "T00:00:00").toLocaleDateString("pt-BR")} · {e.description}</span>
              <span style={{ color: "var(--wine)" }}>{formatBRL(e.value)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Formulários (modais)                                                     */
/* ---------------------------------------------------------------------- */

function Field({ label, children }) {
  return <div className="mb-3"><span className="jd-label">{label}</span>{children}</div>;
}

function ExpenseFormModal({ initial, categories, cards, onSave, onClose }) {
  const [form, setForm] = useState(initial || {
    date: todayISO(), description: "", value: "", category: categories[0]?.name || "",
    subcategory: "", paymentMethod: "Pix", cardId: "", installments: 1, notes: "",
  });
  const [error, setError] = useState("");
  const isCard = form.paymentMethod === CREDIT;

  // Ao editar, o valor atual desta despesa já está "dentro" do saldo utilizado do cartão dela.
  const ownShare = (c) => (initial && initial.paymentMethod === CREDIT && initial.cardId === c.id ? Number(initial.value) || 0 : 0);
  const selectedCard = isCard ? cards.find((c) => c.id === form.cardId) : null;
  const selectedAvailable = selectedCard ? Math.round((selectedCard.available + ownShare(selectedCard)) * 100) / 100 : 0;
  const typedValue = Number(form.value) || 0;
  const overLimit = !!selectedCard && typedValue > selectedAvailable;

  const changePayment = (method) => {
    const keep = cards.some((c) => c.id === form.cardId) ? form.cardId : (cards[0]?.id || "");
    setForm({ ...form, paymentMethod: method, cardId: method === CREDIT ? keep : "", installments: method === CREDIT ? form.installments : 1 });
  };

  const submit = () => {
    if (!form.description.trim()) return setError("Informe uma descrição.");
    if (!form.value || Number(form.value) <= 0) return setError("Informe um valor válido.");
    if (!form.date) return setError("Informe uma data.");
    if (isCard && cards.length === 0) return setError("Cadastre um cartão na aba Cartões antes de usar o crédito.");
    if (isCard && !selectedCard) return setError("Selecione o cartão utilizado.");
    onSave({
      ...form,
      value: Number(form.value),
      cardId: isCard ? form.cardId : "",
      installments: isCard ? (Number(form.installments) || 1) : 1,
    });
  };

  return (
    <Modal title={initial ? "Editar despesa" : "Nova despesa"} onClose={onClose}>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Data"><input type="date" className="jd-input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
        <Field label="Valor (R$)"><input type="number" step="0.01" className="jd-input" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></Field>
      </div>
      <Field label="Descrição"><input className="jd-input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Ex: Jantar, mercado, uber…" /></Field>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Categoria">
          <select className="jd-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {categories.map((c) => <option key={c.id} value={c.name}>{c.emoji} {c.name}</option>)}
          </select>
        </Field>
        <Field label="Subcategoria"><input className="jd-input" value={form.subcategory} onChange={(e) => setForm({ ...form, subcategory: e.target.value })} placeholder="Opcional" /></Field>
      </div>
      <div className={isCard ? "grid grid-cols-2 gap-x-3" : ""}>
        <Field label="Forma de pagamento">
          <select className="jd-input" value={form.paymentMethod} onChange={(e) => changePayment(e.target.value)}>
            {PAYMENT_METHODS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </Field>
        {isCard && (
          <Field label="Cartão utilizado">
            {cards.length ? (
              <select className="jd-input" value={form.cardId} onChange={(e) => setForm({ ...form, cardId: e.target.value })}>
                {!selectedCard && <option value="">Selecione o cartão</option>}
                {cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            ) : <p className="text-xs" style={{ color: "var(--danger)" }}>Cadastre um cartão primeiro.</p>}
          </Field>
        )}
      </div>
      {selectedCard && (
        <div className="mb-3 px-3 py-2 rounded-xl text-xs" style={{ background: overLimit ? "var(--danger-bg)" : "var(--nude-light)", color: overLimit ? "var(--danger)" : "var(--ink-soft)" }}>
          Limite disponível em {selectedCard.name}: <strong>{formatBRL(selectedAvailable)}</strong>
          {typedValue > 0 && !overLimit && <> · após esta despesa: <strong>{formatBRL(selectedAvailable - typedValue)}</strong></>}
          {overLimit && <> · esta despesa ultrapassa o limite disponível.</>}
        </div>
      )}
            {isCard && !initial && (
        <Field label="Quantidade de parcelas">
          <div className="flex flex-wrap gap-1.5 mb-2">
            {[1, 2, 3, 6, 10, 12].map((n) => (
              <button
                key={n}
                type="button"
                className={`jd-chip ${Number(form.installments) === n ? "active" : ""}`}
                style={{ padding: "4px 10px", fontSize: 12 }}
                onClick={() => setForm({ ...form, installments: n })}
              >
                {n === 1 ? "À vista (1x)" : `${n}x`}
              </button>
            ))}
          </div>
          <input
            type="number"
            min="1"
            max="48"
            className="jd-input"
            value={form.installments}
            onChange={(e) => setForm({ ...form, installments: e.target.value })}
          />
          {typedValue > 0 && (Number(form.installments) || 1) > 1 && (
            <p className="text-xs mt-1.5" style={{ color: "var(--ink-soft)" }}>
              {Number(form.installments)}x de{" "}
              <strong style={{ color: "var(--wine)" }}>
                {formatBRL(typedValue / (Number(form.installments) || 1))}
              </strong>{" "}
              (total {formatBRL(typedValue)})
            </p>
          )}
        </Field>
      )}

      <Field label="Observações"><textarea className="jd-input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
      {error && <p className="text-sm mb-3" style={{ color: "var(--danger)" }}>{error}</p>}
      <button onClick={submit} className="jd-btn-primary w-full py-3 text-sm mt-1">Salvar despesa</button>
    </Modal>
  );
}

function IncomeFormModal({ initial, onSave, onClose }) {
  const [form, setForm] = useState(initial || { date: todayISO(), description: "", value: "", category: INCOME_CATEGORIES[0], account: "Conta corrente", recurring: false });
  const [error, setError] = useState("");
  const submit = () => {
    if (!form.description.trim()) return setError("Informe uma descrição.");
    if (!form.value || Number(form.value) <= 0) return setError("Informe um valor válido.");
    onSave({ ...form, value: Number(form.value) });
  };
  return (
    <Modal title={initial ? "Editar receita" : "Nova receita"} onClose={onClose}>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Data"><input type="date" className="jd-input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
        <Field label="Valor (R$)"><input type="number" step="0.01" className="jd-input" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></Field>
      </div>
      <Field label="Descrição"><input className="jd-input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Categoria">
          <select className="jd-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {INCOME_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Conta de destino"><input className="jd-input" value={form.account} onChange={(e) => setForm({ ...form, account: e.target.value })} /></Field>
      </div>
      <Field label="Recorrente?">
        <div className="flex gap-2">
          {[{ v: true, l: "Sim" }, { v: false, l: "Não" }].map((o) => (
            <button key={o.l} type="button" className={`jd-chip ${form.recurring === o.v ? "active" : ""}`} onClick={() => setForm({ ...form, recurring: o.v })}>{o.l}</button>
          ))}
        </div>
      </Field>
      {error && <p className="text-sm mb-3" style={{ color: "var(--danger)" }}>{error}</p>}
      <button onClick={submit} className="jd-btn-primary w-full py-3 text-sm mt-1">Salvar receita</button>
    </Modal>
  );
}

function CardFormModal({ initial, onSave, onClose }) {
  const [form, setForm] = useState(initial || { name: "", bank: "", limitTotal: "", closingDay: 1, dueDay: 10 });
  const [error, setError] = useState("");
  const submit = () => {
    if (!form.name.trim()) return setError("Informe o nome do cartão.");
    if (!form.limitTotal || Number(form.limitTotal) <= 0) return setError("Informe o limite total.");
    onSave({ ...form, limitTotal: Number(form.limitTotal), closingDay: Number(form.closingDay), dueDay: Number(form.dueDay) });
  };
  return (
    <Modal title={initial ? "Editar cartão" : "Novo cartão"} onClose={onClose}>
      <Field label="Nome do cartão"><input className="jd-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex: Cartão Rosa" /></Field>
      <Field label="Banco"><input className="jd-input" value={form.bank} onChange={(e) => setForm({ ...form, bank: e.target.value })} /></Field>
      <Field label="Limite total (R$)"><input type="number" step="0.01" className="jd-input" value={form.limitTotal} onChange={(e) => setForm({ ...form, limitTotal: e.target.value })} /></Field>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Dia do fechamento"><input type="number" min="1" max="31" className="jd-input" value={form.closingDay} onChange={(e) => setForm({ ...form, closingDay: e.target.value })} /></Field>
        <Field label="Dia do vencimento"><input type="number" min="1" max="31" className="jd-input" value={form.dueDay} onChange={(e) => setForm({ ...form, dueDay: e.target.value })} /></Field>
      </div>
      {error && <p className="text-sm mb-3" style={{ color: "var(--danger)" }}>{error}</p>}
      <button onClick={submit} className="jd-btn-primary w-full py-3 text-sm mt-1">Salvar cartão</button>
    </Modal>
  );
}

function BillFormModal({ initial, categories, onSave, onClose }) {
  const [form, setForm] = useState(initial || { name: "", value: "", dueDay: 10, periodicity: "Mensal", category: categories[0]?.name || "", paymentMethod: "Débito" });
  const [error, setError] = useState("");
  const submit = () => {
    if (!form.name.trim()) return setError("Informe o nome da conta.");
    if (!form.value || Number(form.value) <= 0) return setError("Informe um valor válido.");
    onSave({ ...form, value: Number(form.value), dueDay: Number(form.dueDay) });
  };
  return (
    <Modal title={initial ? "Editar conta fixa" : "Nova conta fixa"} onClose={onClose}>
      <Field label="Nome"><input className="jd-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex: Internet, Aluguel…" /></Field>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Valor (R$)"><input type="number" step="0.01" className="jd-input" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></Field>
        <Field label="Dia de vencimento"><input type="number" min="1" max="31" className="jd-input" value={form.dueDay} onChange={(e) => setForm({ ...form, dueDay: e.target.value })} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Periodicidade">
          <select className="jd-input" value={form.periodicity} onChange={(e) => setForm({ ...form, periodicity: e.target.value })}>
            {PERIODICITIES.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </Field>
        <Field label="Categoria">
          <select className="jd-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {categories.map((c) => <option key={c.id} value={c.name}>{c.emoji} {c.name}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Forma de pagamento">
        <select className="jd-input" value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}>
          {PAYMENT_METHODS.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </Field>
      {error && <p className="text-sm mb-3" style={{ color: "var(--danger)" }}>{error}</p>}
      <button onClick={submit} className="jd-btn-primary w-full py-3 text-sm mt-1">Salvar conta</button>
    </Modal>
  );
}

function GoalFormModal({ initial, onSave, onClose }) {
  const [form, setForm] = useState(initial || { name: "", icon: "🌷", target: "", saved: "0", deadline: "" });
  const [error, setError] = useState("");
  const submit = () => {
    if (!form.name.trim()) return setError("Informe o nome da meta.");
    if (!form.target || Number(form.target) <= 0) return setError("Informe um valor objetivo válido.");
    onSave({ ...form, target: Number(form.target), saved: Number(form.saved) || 0 });
  };
  return (
    <Modal title={initial ? "Editar meta" : "Nova meta"} onClose={onClose}>
      <Field label="Ícone">
        <div className="flex flex-wrap gap-2">
          {GOAL_ICONS.map((i) => (
            <button key={i} type="button" className={`jd-chip ${form.icon === i ? "active" : ""}`} style={{ fontSize: 16, padding: "6px 12px" }} onClick={() => setForm({ ...form, icon: i })}>{i}</button>
          ))}
        </div>
      </Field>
      <Field label="Nome da meta"><input className="jd-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex: Viagem dos sonhos" /></Field>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Valor objetivo (R$)"><input type="number" step="0.01" className="jd-input" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} /></Field>
        <Field label="Já guardado (R$)"><input type="number" step="0.01" className="jd-input" value={form.saved} onChange={(e) => setForm({ ...form, saved: e.target.value })} /></Field>
      </div>
      <Field label="Prazo"><input type="date" className="jd-input" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></Field>
      {error && <p className="text-sm mb-3" style={{ color: "var(--danger)" }}>{error}</p>}
      <button onClick={submit} className="jd-btn-primary w-full py-3 text-sm mt-1">Salvar meta</button>
    </Modal>
  );
}

function GoalDepositModal({ goal, onSave, onClose }) {
  const [amount, setAmount] = useState("");
  return (
    <Modal title={`Guardar dinheiro em "${goal.name}"`} onClose={onClose}>
      <Field label="Valor (R$)"><input type="number" step="0.01" autoFocus className="jd-input" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      <button
        className="jd-btn-primary w-full py-3 text-sm mt-1"
        onClick={() => { if (amount && Number(amount) > 0) onSave(Number(amount)); }}
      >Adicionar à meta</button>
    </Modal>
  );
}

function SavingsFormModal({ onSave, onClose }) {
  const [form, setForm] = useState({ date: todayISO(), description: "", value: "", type: "deposit" });
  const [error, setError] = useState("");
  const submit = () => {
    if (!form.description.trim()) return setError("Informe uma descrição.");
    if (!form.value || Number(form.value) <= 0) return setError("Informe um valor válido.");
    onSave({ ...form, value: Number(form.value) });
  };
  return (
    <Modal title="Nova movimentação" onClose={onClose}>
      <Field label="Tipo">
        <div className="flex gap-2">
          <button type="button" className={`jd-chip ${form.type === "deposit" ? "active" : ""}`} onClick={() => setForm({ ...form, type: "deposit" })}>Depósito</button>
          <button type="button" className={`jd-chip ${form.type === "withdraw" ? "active" : ""}`} onClick={() => setForm({ ...form, type: "withdraw" })}>Retirada</button>
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-x-3">
        <Field label="Data"><input type="date" className="jd-input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
        <Field label="Valor (R$)"><input type="number" step="0.01" className="jd-input" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></Field>
      </div>
      <Field label="Descrição"><input className="jd-input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
      {error && <p className="text-sm mb-3" style={{ color: "var(--danger)" }}>{error}</p>}
      <button onClick={submit} className="jd-btn-primary w-full py-3 text-sm mt-1">Salvar</button>
    </Modal>
  );
}

function CategoryManagerModal({ categories, onAdd, onRemove, onClose }) {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🌷");
  return (
    <Modal title="Gerenciar categorias" onClose={onClose}>
      <div className="flex flex-col gap-2 mb-4 jd-scrollbar" style={{ maxHeight: 260, overflowY: "auto" }}>
        {categories.map((c) => (
          <div key={c.id} className="flex items-center justify-between px-3 py-2 rounded-xl" style={{ background: "var(--nude-light)" }}>
            <span className="text-sm">{c.emoji} {c.name}</span>
            <button onClick={() => onRemove(c.id)} className="jd-btn-ghost p-1.5" style={{ color: "var(--danger)" }}><Trash2 size={13} /></button>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <input className="jd-input" style={{ width: 60 }} value={emoji} onChange={(e) => setEmoji(e.target.value)} />
        <input className="jd-input flex-1" placeholder="Nova categoria" value={name} onChange={(e) => setName(e.target.value)} />
        <button
          className="jd-btn-primary px-4 text-sm"
          onClick={() => { if (name.trim()) { onAdd({ id: uid(), name: name.trim(), emoji, color: "#C6A6DA" }); setName(""); } }}
        >Add</button>
      </div>
    </Modal>
  );
}
