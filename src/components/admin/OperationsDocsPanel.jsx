import { useState, useEffect, useMemo, useCallback } from "react";
import {
  BookOpen, Database, RotateCcw, FlaskConical, ClipboardList, Search, ArrowLeft,
  AlertTriangle, FileText, Lock, RefreshCw, Loader2, GitCommit, Clock,
} from "lucide-react";
import { getAdminToken } from "../../lib/adminAuth";
import { parseMarkdown, headingsOf } from "../../lib/opsMarkdown";

// Operations & Recovery: READ-ONLY documentation for super admins. Content is fetched from /api/admin-ops-docs, which
// checks the admin session and the super-admin role on the server; nothing is bundled into the client. This panel has
// no action controls of any kind: it cannot run a backup, restore, rollback, migration, deployment or OTA update.

const PURPLE = "#7c3aed";
const CATEGORY_ICONS = {
  "backup-recovery": Database,
  "database-rollback": RotateCcw,
  "staging-testing": FlaskConical,
  "production-runbook": ClipboardList,
};
const ERRORS = {
  401: "Your admin session has expired. Sign in again to read the operations documentation.",
  403: "Operations & Recovery documentation is restricted to super admins.",
  503: "The documentation service is unavailable right now. Try again shortly.",
};

const fmtDate = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return isNaN(d) ? "—" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

async function fetchDocs(id) {
  const qs = id ? `?id=${encodeURIComponent(id)}` : "";
  const res = await fetch(`/api/admin-ops-docs${qs}`, {
    headers: { "x-admin-token": getAdminToken() || "" },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(ERRORS[res.status] || data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// ── Markdown rendering (React elements only; see src/lib/opsMarkdown.js) ──────────────────────────────────────────
function Inline({ nodes }) {
  return nodes.map((n, i) => {
    switch (n.t) {
      case "text": return <span key={i}>{n.v}</span>;
      case "code": return <code key={i} className="px-1 py-0.5 rounded text-[0.85em] font-mono break-words" style={{ backgroundColor: "#f3f0ff", color: "#5b21b6" }}>{n.v}</code>;
      case "strong": return <strong key={i} className="font-semibold text-gray-900"><Inline nodes={n.c} /></strong>;
      case "em": return <em key={i}><Inline nodes={n.c} /></em>;
      case "link": return <a key={i} href={n.href} target="_blank" rel="noopener noreferrer nofollow" className="underline" style={{ color: PURPLE }}><Inline nodes={n.c} /></a>;
      case "br": return <br key={i} />;
      default: return null;
    }
  });
}

function Blocks({ blocks }) {
  return blocks.map((b, i) => {
    switch (b.type) {
      case "heading": {
        const Tag = `h${Math.min(b.level + 1, 6)}`;
        const size = b.level <= 1 ? "text-xl" : b.level === 2 ? "text-lg" : b.level === 3 ? "text-base" : "text-sm";
        return <Tag key={i} id={`ops-${b.id}`} className={`${size} font-bold text-gray-900 mt-6 mb-2 scroll-mt-24`}><Inline nodes={b.inlines} /></Tag>;
      }
      case "paragraph":
        return <p key={i} className="text-sm leading-relaxed text-gray-700 my-3"><Inline nodes={b.inlines} /></p>;
      case "code":
        return (
          <pre key={i} className="my-3 p-3 rounded-xl text-xs leading-relaxed overflow-x-auto font-mono" style={{ backgroundColor: "#111827", color: "#e5e7eb" }}>
            <code>{b.text}</code>
          </pre>
        );
      case "list": {
        const Tag = b.ordered ? "ol" : "ul";
        return (
          <Tag key={i} className={`my-3 pl-5 space-y-1.5 text-sm text-gray-700 ${b.ordered ? "list-decimal" : "list-disc"}`}>
            {b.items.map((it, j) => (
              <li key={j} className="leading-relaxed [&>p]:my-1"><Blocks blocks={it.blocks} /></li>
            ))}
          </Tag>
        );
      }
      case "table":
        return (
          <div key={i} className="my-4 overflow-x-auto rounded-xl border" style={{ borderColor: "#e5e7eb" }}>
            <table className="min-w-full text-xs">
              <thead style={{ backgroundColor: "#f9f8ff" }}>
                <tr>{b.header.map((c, j) => <th key={j} className="text-left font-semibold text-gray-800 px-3 py-2 align-top border-b" style={{ borderColor: "#e5e7eb" }}><Inline nodes={c} /></th>)}</tr>
              </thead>
              <tbody>
                {b.rows.map((r, j) => (
                  <tr key={j} className="border-b last:border-b-0" style={{ borderColor: "#f3f4f6" }}>
                    {r.map((c, k) => <td key={k} className="px-3 py-2 align-top text-gray-700 leading-relaxed"><Inline nodes={c} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case "quote":
        return (
          <div key={i} className="my-3 rounded-xl px-4 py-2 text-sm border-l-4" style={{ backgroundColor: "#fffbeb", borderColor: "#f59e0b" }}>
            <Blocks blocks={b.blocks} />
          </div>
        );
      case "hr":
        return <hr key={i} className="my-6" style={{ borderColor: "#e5e7eb" }} />;
      default:
        return null;
    }
  });
}

// ── Panel ───────────────────────────────────────────────────────────────────────────────────────────────────────
export default function OperationsDocsPanel() {
  const [catalogue, setCatalogue] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState(null);
  const [docs, setDocs] = useState({});
  const [docError, setDocError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setCatalogue(await fetchDocs()); }
    catch (e) { setError(e); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const openDoc = useCallback(async (id) => {
    setOpenId(id); setDocError(null);
    if (docs[id]) return;
    try {
      const { doc } = await fetchDocs(id);
      setDocs(prev => ({ ...prev, [id]: { ...doc, blocks: parseMarkdown(doc.markdown) } }));
    } catch (e) { setDocError(e); }
  }, [docs]);

  const visible = useMemo(() => {
    if (!catalogue) return [];
    const q = query.trim().toLowerCase();
    return catalogue.docs.filter(d =>
      (category === "all" || d.category === category) &&
      (!q || d.title.toLowerCase().includes(q) || d.headings.some(h => h.toLowerCase().includes(q))));
  }, [catalogue, category, query]);

  const catTitle = (id) => catalogue?.categories.find(c => c.id === id)?.title || id;
  const src = catalogue?.generatedFrom;
  const fromMain = src && /(^|\/)main$/.test(src.ref || "");

  if (loading) {
    return <div className="flex items-center gap-2 text-sm text-gray-500 py-16 justify-center"><Loader2 className="w-4 h-4 animate-spin" /> Loading operations documentation…</div>;
  }
  if (error) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl border bg-white p-6 text-center" style={{ borderColor: "#e5e7eb" }}>
        <Lock className="w-6 h-6 mx-auto mb-2" style={{ color: PURPLE }} />
        <p className="text-sm font-semibold text-gray-900">{error.message}</p>
        {error.status !== 403 && (
          <button onClick={load} className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg" style={{ color: PURPLE, backgroundColor: "#f3f0ff" }}>
            <RefreshCw className="w-3.5 h-3.5" /> Try again
          </button>
        )}
      </div>
    );
  }

  // ── Detail view ──
  if (openId) {
    const meta = catalogue.docs.find(d => d.id === openId);
    const doc = docs[openId];
    const toc = doc ? headingsOf(doc.blocks, 3).filter((_, i) => i > 0) : [];
    return (
      <div className="max-w-4xl mx-auto">
        <button onClick={() => setOpenId(null)} className="inline-flex items-center gap-1.5 text-xs font-bold mb-4" style={{ color: PURPLE }}>
          <ArrowLeft className="w-3.5 h-3.5" /> All documents
        </button>
        <div className="rounded-2xl border bg-white p-4 sm:p-6" style={{ borderColor: "#e5e7eb" }}>
          <span className="inline-block text-[11px] font-bold px-2 py-0.5 rounded-full mb-2" style={{ color: PURPLE, backgroundColor: "#f3f0ff" }}>{catTitle(meta?.category)}</span>
          <h2 className="text-lg sm:text-xl font-bold text-gray-900">{meta?.title}</h2>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-gray-500">
            <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Last updated {fmtDate(meta?.source.lastChanged)}</span>
            <span className="inline-flex items-center gap-1"><GitCommit className="w-3.5 h-3.5" /> Revision {meta?.source.commit.slice(0, 7)}</span>
            <span className="inline-flex items-center gap-1 min-w-0 [overflow-wrap:anywhere]"><FileText className="w-3.5 h-3.5 flex-shrink-0" /> <span>{meta?.source.path}, lines <span className="whitespace-nowrap">{meta?.source.lines}</span></span></span>
          </div>
          {meta?.source.status && (
            <div className="mt-3 flex gap-2 rounded-xl px-3 py-2 text-xs" style={{ backgroundColor: "#fffbeb", color: "#92400e" }}>
              <AlertTriangle className="w-4 h-4 flex-shrink-0" /> <span>{meta.source.status}</span>
            </div>
          )}
          {toc.length > 1 && (
            <div className="mt-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400 mb-1.5">On this page</p>
              <div className="flex flex-wrap gap-1.5">
                {toc.map(h => (
                  <button key={h.id} onClick={() => document.getElementById(`ops-${h.id}`)?.scrollIntoView({ behavior: "smooth" })}
                    className="text-xs px-2 py-1 rounded-lg border text-gray-600 hover:text-gray-900" style={{ borderColor: "#e5e7eb" }}>
                    {h.text}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="mt-2 min-w-0">
            {docError && <p className="text-sm text-red-600 py-6">{docError.message}</p>}
            {!doc && !docError && <div className="flex items-center gap-2 text-sm text-gray-500 py-10 justify-center"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>}
            {doc && <Blocks blocks={doc.blocks} />}
          </div>
        </div>
      </div>
    );
  }

  // ── Landing ──
  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div>
        <div className="flex items-center gap-2">
          <BookOpen className="w-5 h-5" style={{ color: PURPLE }} />
          <h2 className="text-lg font-bold text-gray-900">Operations &amp; Recovery</h2>
        </div>
        <p className="text-sm text-gray-500 mt-1">Backup, recovery, rollback, staging and production runbook documentation. Super admins only.</p>
      </div>

      <div className="flex gap-2 rounded-xl px-4 py-3 text-xs border" style={{ backgroundColor: "#f9f8ff", borderColor: "#ede9fe", color: "#4c1d95" }}>
        <Lock className="w-4 h-4 flex-shrink-0 mt-0.5" />
        <span><strong>Documentation only.</strong> Nothing on this page runs a backup, restore, rollback, migration, deployment or OTA update. Every production step needs explicit approval as the runbook describes.</span>
      </div>

      {src && (
        <div className="rounded-2xl border bg-white p-4 text-xs text-gray-600 flex flex-wrap gap-x-5 gap-y-1" style={{ borderColor: "#e5e7eb" }}>
          <span><span className="text-gray-400">Source</span> {src.repo}</span>
          <span><span className="text-gray-400">Revision</span> <code className="font-mono">{src.commit.slice(0, 7)}</code> ({src.ref})</span>
          {!fromMain && <span className="inline-flex items-center gap-1" style={{ color: "#b45309" }}><AlertTriangle className="w-3.5 h-3.5" /> From a branch that is not <code className="font-mono">main</code>: re-sync once it is merged.</span>}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {catalogue.categories.map(c => {
          const Icon = CATEGORY_ICONS[c.id] || FileText;
          const n = catalogue.docs.filter(d => d.category === c.id).length;
          const active = category === c.id;
          return (
            <button key={c.id} onClick={() => setCategory(active ? "all" : c.id)}
              className="text-left rounded-2xl border bg-white p-4 transition-colors hover:shadow-sm"
              style={{ borderColor: active ? PURPLE : "#e5e7eb", boxShadow: active ? `0 0 0 1px ${PURPLE}` : undefined }}>
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ backgroundColor: "#f3f0ff" }}><Icon className="w-4 h-4" style={{ color: PURPLE }} /></span>
                <span className="text-sm font-bold text-gray-900">{c.title}</span>
                <span className="ml-auto text-[11px] font-bold text-gray-400">{n} {n === 1 ? "doc" : "docs"}</span>
              </div>
              <p className="text-xs text-gray-500 mt-2 leading-relaxed">{c.summary}</p>
            </button>
          );
        })}
      </div>

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search titles and section headings"
          className="w-full rounded-xl border bg-white pl-9 pr-3 py-2.5 text-sm outline-none focus:ring-2" style={{ borderColor: "#e5e7eb", "--tw-ring-color": "#ddd6fe" }} />
      </div>

      <div className="rounded-2xl border bg-white divide-y" style={{ borderColor: "#e5e7eb" }}>
        {visible.length === 0 && <p className="text-sm text-gray-400 text-center py-10">No documents match.</p>}
        {visible.map(d => (
          <button key={d.id} onClick={() => openDoc(d.id)} className="w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors" style={{ borderColor: "#f3f4f6" }}>
            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
              <span className="text-sm font-semibold text-gray-900 flex-1 min-w-0">{d.title}</span>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full self-start sm:self-auto" style={{ color: PURPLE, backgroundColor: "#f3f0ff" }}>{catTitle(d.category)}</span>
              <span className="text-[11px] text-gray-400 whitespace-nowrap">Updated {fmtDate(d.source.lastChanged)} · {d.source.commit.slice(0, 7)}</span>
            </div>
            {d.headings.length > 1 && <p className="text-xs text-gray-500 mt-1 line-clamp-1">{d.headings.slice(1, 5).join(" · ")}</p>}
          </button>
        ))}
      </div>
    </div>
  );
}
