import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "./adminMobile.css";
import { validateAdminSession, clearAdminSession, getAdminToken, callAdminFn } from "../../lib/adminAuth";
import {
  LayoutDashboard, Eye, Inbox, Users, Briefcase, BarChart2,
  LogOut, Search, Check, X, AlertTriangle, ChevronRight,
  CheckCircle, XCircle, ArrowUpRight, Clock, Shield, FileText,
  MessageSquare, Send
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import { adminDb, attachProfiles } from "../../lib/adminDb";
import { useAdminWriteFailures } from "../../lib/useAdminWriteFailures";
const stripInjection = (s) => String(s ?? '').replace(/[<>{}\\`]/g, '');

// ─── CONSTANTS ───────────────────────────────────────────────────────────────

const ADMIN_ONLY_TYPES = ['Ban user', 'Process refund', 'Verify talent', 'Suspend user'];

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function Avatar({ initials, size = "md", color = "#7c3aed" }) {
  const sizes = { sm: "w-7 h-7 text-xs", md: "w-9 h-9 text-sm", lg: "w-11 h-11 text-base" };
  return (
    <div className={`${sizes[size]} rounded-full flex items-center justify-center font-bold text-white flex-shrink-0`} style={{ backgroundColor: color }}>
      {initials}
    </div>
  );
}

function StatusBadge({ status }) {
  const map = {
    active: { bg: "#dcfce7", color: "#16a34a", label: "Active" },
    suspended: { bg: "#fef3c7", color: "#d97706", label: "Suspended" },
    pending: { bg: "#fef3c7", color: "#d97706", label: "Pending" },
    approved: { bg: "#dcfce7", color: "#16a34a", label: "Approved" },
    rejected: { bg: "#fee2e2", color: "#dc2626", label: "Rejected" },
    flagged: { bg: "#fee2e2", color: "#dc2626", label: "Flagged" },
  };
  const s = map[status] || { bg: "#f1f5f9", color: "#64748b", label: status };
  return (
    <span className="inline-block px-2 py-0.5 rounded-full text-xs font-semibold" style={{ backgroundColor: s.bg, color: s.color }}>
      {s.label}
    </span>
  );
}

function Toast({ message, type = "success" }) {
  return (
    <div
      className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-white text-sm font-medium"
      style={{ backgroundColor: type === "success" ? "#16a34a" : type === "info" ? "#7c3aed" : "#dc2626" }}
    >
      <CheckCircle className="w-4 h-4" />
      {message}
    </div>
  );
}

function NoteModal({ user, onClose, onSave }) {
  const [note, setNote] = useState(user.note || "");
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: "rgba(0,0,0,0.6)" }}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-gray-900">Internal Note — {user.name}</h3>
          <button onClick={onClose}><X className="w-5 h-5 text-gray-400" /></button>
        </div>
        <textarea
          value={note}
          onChange={(e) => setNote(stripInjection(e.target.value))}
          rows={4}
          placeholder="Add internal note visible only to managers and admins..."
          className="w-full px-4 py-3 rounded-lg border border-gray-200 text-sm outline-none focus:border-purple-400 resize-none"
        />
        <p className="text-xs text-gray-400 mt-1.5">This note is only visible to managers and admins.</p>
        <div className="flex gap-3 mt-4">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-lg border text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
          <button onClick={() => onSave(note)} className="flex-1 py-2.5 rounded-lg text-sm font-medium text-white" style={{ backgroundColor: "#7c3aed" }}>Save Note</button>
        </div>
      </div>
    </div>
  );
}

const NAV_ITEMS = [
  { id: "overview", label: "Overview", Icon: LayoutDashboard },
  { id: "content", label: "Content Review", Icon: Eye, badge: true },
  { id: "queue", label: "Staff Queue", Icon: Inbox, badge: true },
  { id: "users", label: "Users", Icon: Users },
  { id: "jobs", label: "Collabs", Icon: Briefcase },
  { id: "reports", label: "Reports", Icon: BarChart2 },
];

// ─── MAIN COMPONENT ───────────────────────────────────────────────────────────

export default function ManagerPanel() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("overview");
  const [managerUser, setManagerUser] = useState(null);
  const [toast, setToast] = useState(null);

  const [flaggedContent, setFlaggedContent] = useState([]);
  const [staffRequests, setStaffRequests] = useState([]);
  const [staffRequestHistory, setStaffRequestHistory] = useState([]);
  const [users, setUsers] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [recentActions, setRecentActions] = useState([]);
  const [usersReviewedToday, setUsersReviewedToday] = useState(0);
  const [openReports, setOpenReports] = useState(0);
  const [weeklyStats, setWeeklyStats] = useState([]);
  const [topTalents, setTopTalents] = useState([]);
  const [topBrands, setTopBrands] = useState([]);
  const [flagSummary, setFlagSummary] = useState({ reviewed: 0, removed: 0, escalated: 0 });

  const [userSearch, setUserSearch] = useState("");
  const [jobSearch, setJobSearch] = useState("");
  const [noteModal, setNoteModal] = useState(null);

  const pendingContent = flaggedContent.filter((f) => f.status === "pending").length;
  const pendingRequests = staffRequests.filter((r) => r.status !== "approved" && r.status !== "rejected" && r.status !== "escalated").length;

  useEffect(() => {
    async function verifySession() {
      const session = await validateAdminSession();
      if (!session) { clearAdminSession(); navigate("/admin/login"); return; }
      const role = session.role.toLowerCase().trim();
      if (!["admin", "super admin", "superadmin", "manager"].includes(role)) {
        clearAdminSession(); navigate("/admin/login"); return;
      }
      setManagerUser({ email: session.email, name: session.name || '' });
      localStorage.setItem('brandiór_admin_user', JSON.stringify({ email: session.email, name: session.name }));
      localStorage.setItem('brandiór_admin_role', session.role);
    }
    verifySession();

    async function loadData() {
      const mkAvatar = name => (name || 'U').split(' ').map(w => w[0]).join('').slice(0,2).toUpperCase()
      const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString();
      const todayStart = new Date(); todayStart.setHours(0,0,0,0);

      const [
        { data: profiles },
        { data: rawCollabs },
        { data: flags },
        { data: reqData },
        { data: teamData },
        { data: actionsData },
        { count: reviewedToday },
        { count: openTickets },
        { data: weeklyCollabs },
        { data: rawCollabsAll },
        { data: flagStats },
      ] = await Promise.all([
        adminDb.from('profiles').select('id, full_name, company_name, handle, role, tier, location, created_at, status, verified').order('created_at', { ascending: false }).limit(100),
        adminDb.from('collabs').select('id, content_type, total_amount, status, created_at, brand_id, creator_id').order('created_at', { ascending: false }).limit(50),
        adminDb.from('admin_approvals').select('*').ilike('type', 'Flag%').order('created_at', { ascending: false }).limit(100),
        adminDb.from('admin_approvals').select('*').eq('requester_role', 'Staff').not('type', 'ilike', 'Flag%').eq('status', 'pending').order('created_at', { ascending: false }).limit(100),
        adminDb.from('admin_users').select('id, name, email, role').ilike('role', 'Staff'),
        adminDb.from('admin_approvals').select('type, target, status, reviewed_at, requester_name').neq('status', 'pending').order('reviewed_at', { ascending: false }).limit(5),
        adminDb.from('admin_approvals').select('*', { count: 'exact', head: true }).neq('status', 'pending').gte('reviewed_at', todayStart.toISOString()),
        adminDb.from('support_tickets').select('*', { count: 'exact', head: true }).eq('status', 'open'),
        adminDb.from('collabs').select('created_at').gte('created_at', sevenDaysAgo),
        adminDb.from('collabs').select('creator_id, brand_id, total_amount').limit(500),
        adminDb.from('admin_approvals').select('status').ilike('type', 'Flag%').gte('created_at', sevenDaysAgo),
      ]);
      const collabs = rawCollabs && await attachProfiles(rawCollabs, 'brand_id', 'brand', 'company_name, full_name');
      const collabsAll = rawCollabsAll && await attachProfiles(await attachProfiles(rawCollabsAll, 'creator_id', 'creator', 'full_name, company_name'), 'brand_id', 'brand', 'full_name, company_name');

      if (profiles) {
        setUsers(profiles.map(p => ({
          id: p.id,
          name: p.full_name || p.company_name || p.handle || 'Unknown',
          email: p.handle || '',
          role: ['brand'].includes((p.role||'').toLowerCase()) ? 'Brand' : 'Talent',
          tier: p.tier || null,
          location: p.location || '—',
          joined: p.created_at ? new Date(p.created_at).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }) : '—',
          status: p.status || 'active',
          verified: p.verified || false,
          avatar: mkAvatar(p.full_name || p.company_name || p.handle),
          note: '',
        })));
      }

      if (collabs) {
        setJobs(collabs.map(c => ({
          id: c.id.slice(0,8).toUpperCase(),
          fullId: c.id,
          brand: c.brand?.company_name || c.brand?.full_name || 'Brand',
          title: c.content_type || 'Collab',
          platform: '',
          budget: c.total_amount ? '₦' + Number(c.total_amount).toLocaleString() : '—',
          posted: new Date(c.created_at).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }),
          status: c.status === 'pending' ? 'pending' : c.status === 'in_progress' ? 'active' : c.status,
        })));
      }

      if (flags) {
        setFlaggedContent(flags.map(f => ({
          id: f.id,
          type: f.type,
          contentId: f.target_id || '',
          title: f.target || f.description?.slice(0, 60) || 'Content',
          flaggedBy: f.requester_name,
          reason: f.description,
          timestamp: new Date(f.created_at).toLocaleDateString('en', { day: 'numeric', month: 'short' }),
          status: f.status,
        })));
      }

      if (reqData) {
        setStaffRequests(reqData.map(r => ({
          id: r.id,
          staff: r.requester_name,
          type: r.type,
          description: r.description,
          target: r.target || '',
          timestamp: new Date(r.created_at).toLocaleDateString('en', { day: 'numeric', month: 'short' }),
          canApprove: !ADMIN_ONLY_TYPES.includes(r.type),
          adminOnly: ADMIN_ONLY_TYPES.includes(r.type),
        })));
      }

      if (teamData) {
        const teamIds = teamData.map(m => m.id);
        const { data: taskCounts } = teamIds.length
          ? await adminDb.from('staff_tasks').select('assigned_to').in('assigned_to', teamIds).neq('status', 'Done')
          : { data: [] };
        setTeamMembers(teamData.map(m => ({
          name: m.name, email: m.email,
          avatar: mkAvatar(m.name),
          tasksOpen: (taskCounts || []).filter(t => t.assigned_to === m.id).length,
        })));
      }

      if (actionsData) {
        setRecentActions(actionsData.map(a => ({
          text: `${a.status.charAt(0).toUpperCase() + a.status.slice(1)}: ${a.type}${a.target ? ' — ' + a.target : ''}`,
          time: a.reviewed_at ? new Date(a.reviewed_at).toLocaleDateString('en', { day: 'numeric', month: 'short' }) : '—',
        })));
      }

      setUsersReviewedToday(reviewedToday || 0);
      setOpenReports(openTickets || 0);

      if (weeklyCollabs) {
        const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const counts = new Array(7).fill(0);
        weeklyCollabs.forEach(c => { counts[new Date(c.created_at).getDay()]++; });
        const today = new Date().getDay();
        setWeeklyStats(Array.from({ length: 7 }, (_, i) => {
          const dayIdx = (today - 6 + i + 7) % 7;
          return { day: days[dayIdx], campaigns: counts[dayIdx] };
        }));
      }

      if (collabsAll) {
        const talentMap = {}, brandMap = {};
        collabsAll.forEach(c => {
          if (c.creator_id) {
            if (!talentMap[c.creator_id]) talentMap[c.creator_id] = { name: c.creator?.full_name || c.creator?.company_name || 'Unknown', campaigns: 0, earnings: 0 };
            talentMap[c.creator_id].campaigns++;
            talentMap[c.creator_id].earnings += Number(c.total_amount || 0);
          }
          if (c.brand_id) {
            if (!brandMap[c.brand_id]) brandMap[c.brand_id] = { name: c.brand?.company_name || c.brand?.full_name || 'Unknown', campaigns: 0, spend: 0 };
            brandMap[c.brand_id].campaigns++;
            brandMap[c.brand_id].spend += Number(c.total_amount || 0);
          }
        });
        setTopTalents(Object.values(talentMap).sort((a, b) => b.campaigns - a.campaigns).slice(0, 3).map(t => ({ ...t, earnings: '₦' + t.earnings.toLocaleString() })));
        setTopBrands(Object.values(brandMap).sort((a, b) => b.campaigns - a.campaigns).slice(0, 3).map(b => ({ ...b, spend: '₦' + b.spend.toLocaleString() })));
      }

      if (flagStats) {
        setFlagSummary({
          reviewed: flagStats.filter(f => f.status !== 'pending').length,
          removed: flagStats.filter(f => f.status === 'removed').length,
          escalated: flagStats.filter(f => f.status === 'escalated').length,
        });
      }
    }
    loadData();
  }, [navigate]);

  // Heartbeat — re-validate every 5 min; redirect if session expired or revoked
  useEffect(() => {
    const iv = setInterval(async () => {
      const session = await validateAdminSession();
      if (!session) { clearAdminSession(); navigate("/admin/login"); }
    }, 5 * 60 * 1000);
    return () => clearInterval(iv);
  }, [navigate]);

  const suppressSuccess = useAdminWriteFailures(setToast);
  const showToast = (message, type = "success") => {
    if (suppressSuccess(type)) return; // a write just failed; don't cover its error with "success"
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleLogout = async () => {
    const token = getAdminToken();
    if (token) callAdminFn('admin-revoke-session', { token, selfRevoke: true }).catch(() => {});
    clearAdminSession();
    navigate("/admin/login");
  };

  const handleContentAction = async (id, action) => {
    const managerName = managerUser?.name || 'Manager';
    setFlaggedContent((prev) => prev.map((f) => f.id === id ? { ...f, status: action } : f));
    await adminDb.from('admin_approvals').update({ status: action, reviewed_by: managerName, reviewed_at: new Date().toISOString() }).eq('id', id);
    if (action === "escalated") showToast("Escalated to admin for review.", "info");
    else showToast(`Content ${action === "approved" ? "approved and kept" : "removed"} successfully.`);
  };

  const handleStaffRequest = async (id, action) => {
    const req = staffRequests.find((r) => r.id === id);
    const managerName = managerUser?.name || 'Manager';
    setStaffRequests((prev) => prev.filter((r) => r.id !== id));
    setStaffRequestHistory((prev) => [{ ...req, decision: action, reviewedAt: "Just now" }, ...prev]);
    if (action === "escalated" && req) {
      await Promise.all([
        adminDb.from('admin_approvals').update({ status: 'escalated', reviewed_by: managerName, reviewed_at: new Date().toISOString() }).eq('id', id),
        adminDb.from('admin_approvals').insert({ requester_name: managerName, requester_role: 'Manager', type: req.type, description: req.description, target: req.target, status: 'pending' }),
      ]);
      showToast("Escalated to admin approval queue.", "info");
    } else {
      await adminDb.from('admin_approvals').update({ status: action, reviewed_by: managerName, reviewed_at: new Date().toISOString() }).eq('id', id);
      showToast(`Request ${action}.`);
    }
  };

  const handleJobAction = async (jobId, action) => {
    const statusMap = { approve: "in_progress", reject: "cancelled" };
    const newStatus = statusMap[action];
    if (!newStatus) return;
    const job = jobs.find(j => j.id === jobId);
    setJobs((prev) => prev.map((j) => j.id === jobId ? { ...j, status: action === 'approve' ? 'active' : 'flagged' } : j));
    if (job?.fullId) {
      await adminDb.from('collabs').update({ status: newStatus }).eq('id', job.fullId);
    }
    showToast(`Collab ${action}d.`);
  };

  const handleSaveNote = (userId, note) => {
    setUsers((prev) => prev.map((u) => u.id === userId ? { ...u, note } : u));
    setNoteModal(null);
    showToast("Note saved.");
  };

  const filteredUsers = users.filter((u) =>
    u.name.toLowerCase().includes(userSearch.toLowerCase()) ||
    u.email.toLowerCase().includes(userSearch.toLowerCase())
  );

  const filteredJobs = jobs.filter((j) =>
    j.title.toLowerCase().includes(jobSearch.toLowerCase()) ||
    j.brand.toLowerCase().includes(jobSearch.toLowerCase())
  );

  // ─── TABS ───────────────────────────────────────────────────────────────────

  const renderOverview = () => (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Pending Staff Requests", value: pendingRequests, color: "#7c3aed" },
          { label: "Flagged Content", value: pendingContent, color: "#ef4444" },
          { label: "Reviewed Today", value: usersReviewedToday, color: "#0ea5e9" },
          { label: "Open Tickets", value: openReports, color: "#d97706" },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">{s.label}</p>
            <p className="text-3xl font-bold" style={{ color: s.color }}>{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
          <h3 className="font-semibold text-gray-900 mb-4">Your Team</h3>
          {teamMembers.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-4">No staff members found.</p>
          ) : (
            <div className="space-y-3">
              {teamMembers.map((member) => (
                <div key={member.name} className="flex items-center gap-3 py-2 border-b border-gray-50 last:border-0">
                  <Avatar initials={member.avatar} size="sm" color="#7c3aed" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-900 text-sm">{member.name}</p>
                    <p className="text-xs text-gray-400">{member.email}</p>
                  </div>
                  <span className="text-xs font-medium px-2 py-0.5 rounded-full" style={{ backgroundColor: "#ede9fe", color: "#7c3aed" }}>
                    {member.tasksOpen} open
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
          <h3 className="font-semibold text-gray-900 mb-4">Recent Actions</h3>
          {recentActions.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-4">No recent actions.</p>
          ) : (
            <div className="space-y-3">
              {recentActions.map((a, i) => (
                <div key={i} className="flex items-start gap-3 py-2 border-b border-gray-50 last:border-0">
                  <div className="w-1.5 h-1.5 rounded-full mt-2 flex-shrink-0" style={{ backgroundColor: "#7c3aed" }} />
                  <div>
                    <p className="text-sm text-gray-700">{a.text}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{a.time}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderContentReview = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-gray-900">
          Flagged Content
          {pendingContent > 0 && (
            <span className="ml-2 px-2 py-0.5 rounded-full text-xs text-white" style={{ backgroundColor: "#ef4444" }}>{pendingContent}</span>
          )}
        </h3>
        <p className="text-sm text-gray-500">Flagged by your staff team</p>
      </div>

      {flaggedContent.filter((f) => f.status === "pending").length === 0 && (
        <div className="bg-white rounded-xl p-8 text-center border border-gray-100">
          <CheckCircle className="w-10 h-10 text-green-400 mx-auto mb-2" />
          <p className="text-gray-500">No flagged content to review.</p>
        </div>
      )}

      {flaggedContent.filter((f) => f.status === "pending").map((item) => (
        <div key={item.id} className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className="px-2 py-0.5 text-xs rounded-full font-medium" style={{ backgroundColor: "#f1f5f9", color: "#475569" }}>{item.type}</span>
                <span className="font-medium text-gray-900 text-sm">{item.title}</span>
              </div>
              <p className="text-sm text-gray-600 mb-1">
                <span className="font-medium">Reason:</span> {item.reason}
              </p>
              <p className="text-xs text-gray-400">Flagged by <span className="font-medium text-gray-600">{item.flaggedBy}</span> · {item.timestamp}</p>
            </div>
            <div className="flex gap-2 flex-shrink-0 flex-wrap justify-end">
              <button
                onClick={() => handleContentAction(item.id, "approved")}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-white"
                style={{ backgroundColor: "#16a34a" }}
              >
                <Check className="w-3 h-3" /> Keep
              </button>
              <button
                onClick={() => handleContentAction(item.id, "removed")}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-white"
                style={{ backgroundColor: "#dc2626" }}
              >
                <X className="w-3 h-3" /> Remove
              </button>
              <button
                onClick={() => handleContentAction(item.id, "escalated")}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-gray-200 text-gray-600 hover:bg-gray-50"
              >
                Escalate
              </button>
            </div>
          </div>
        </div>
      ))}

      {flaggedContent.filter((f) => f.status !== "pending").length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Reviewed</h4>
          {flaggedContent.filter((f) => f.status !== "pending").map((item) => (
            <div key={item.id} className="bg-white rounded-xl p-4 border border-gray-100 flex items-center gap-4">
              <StatusBadge status={item.status === "escalated" ? "pending" : item.status === "approved" ? "active" : "flagged"} />
              <div>
                <p className="text-sm font-medium text-gray-800">{item.title}</p>
                <p className="text-xs text-gray-400">{item.type} · {item.flaggedBy}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderStaffQueue = () => (
    <div className="space-y-4">
      <h3 className="font-semibold text-gray-900">
        Staff Requests
        {pendingRequests > 0 && (
          <span className="ml-2 px-2 py-0.5 rounded-full text-xs text-white" style={{ backgroundColor: "#d97706" }}>{pendingRequests}</span>
        )}
      </h3>

      {staffRequests.length === 0 && (
        <div className="bg-white rounded-xl p-8 text-center border border-gray-100">
          <CheckCircle className="w-10 h-10 text-green-400 mx-auto mb-2" />
          <p className="text-gray-500">No pending staff requests.</p>
        </div>
      )}

      {staffRequests.map((req) => (
        <div key={req.id} className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap mb-1.5">
                <span className="font-semibold text-gray-900 text-sm">{req.staff}</span>
                <span className="px-2 py-0.5 text-xs rounded-full font-medium" style={{ backgroundColor: "#dbeafe", color: "#1d4ed8" }}>Staff</span>
                <span className="px-2 py-0.5 text-xs rounded-full font-semibold" style={{ backgroundColor: req.canApprove ? "#dcfce7" : "#fee2e2", color: req.canApprove ? "#16a34a" : "#dc2626" }}>
                  {req.type}
                </span>
                {!req.canApprove && (
                  <span className="px-2 py-0.5 text-xs rounded-full font-medium flex items-center gap-1" style={{ backgroundColor: "#fef3c7", color: "#d97706" }}>
                    <Shield className="w-3 h-3" /> Requires Admin
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-600 mb-1">{req.description}</p>
              <p className="text-xs text-gray-400">Target: <span className="font-medium text-gray-700">{req.target}</span> · {req.timestamp}</p>
            </div>
            <div className="flex gap-2 flex-shrink-0 flex-wrap justify-end">
              {req.canApprove ? (
                <>
                  <button
                    onClick={() => handleStaffRequest(req.id, "approved")}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-white"
                    style={{ backgroundColor: "#16a34a" }}
                  >
                    <Check className="w-3 h-3" /> Approve
                  </button>
                  <button
                    onClick={() => handleStaffRequest(req.id, "rejected")}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-white"
                    style={{ backgroundColor: "#dc2626" }}
                  >
                    <X className="w-3 h-3" /> Reject
                  </button>
                </>
              ) : (
                <button
                  onClick={() => handleStaffRequest(req.id, "escalated")}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white"
                  style={{ backgroundColor: "#7c3aed" }}
                >
                  <ArrowUpRight className="w-3 h-3" /> Escalate to Admin
                </button>
              )}
            </div>
          </div>
        </div>
      ))}

      {staffRequestHistory.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Decision History</h4>
          {staffRequestHistory.map((r, i) => (
            <div key={i} className="bg-white rounded-xl p-4 border border-gray-100 flex items-center gap-4">
              <span
                className="px-2 py-0.5 rounded-full text-xs font-semibold"
                style={{
                  backgroundColor: r.decision === "approved" ? "#dcfce7" : r.decision === "escalated" ? "#ede9fe" : "#fee2e2",
                  color: r.decision === "approved" ? "#16a34a" : r.decision === "escalated" ? "#7c3aed" : "#dc2626",
                }}
              >
                {r.decision}
              </span>
              <div>
                <p className="text-sm font-medium text-gray-800">{r.type} — {r.target}</p>
                <p className="text-xs text-gray-400">from {r.staff} · {r.reviewedAt}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const renderUsers = () => (
    <div className="space-y-4">
      <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by name or email..."
            value={userSearch}
            onChange={(e) => setUserSearch(stripInjection(e.target.value))}
            className="w-full pl-9 pr-4 py-2.5 rounded-lg text-sm border border-gray-200 outline-none focus:border-purple-400"
          />
        </div>
      </div>

      <div className="space-y-3">
        {filteredUsers.map((user) => (
          <div key={user.id} className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
            <div className="flex items-start gap-4">
              <Avatar initials={user.avatar} size="md" color={user.role === "Brand" ? "#0ea5e9" : "#7c3aed"} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <p className="font-semibold text-gray-900">{user.name}</p>
                  {user.verified && <CheckCircle className="w-4 h-4 text-blue-500" />}
                  <StatusBadge status={user.status} />
                  <span className="text-xs text-gray-500 font-medium">{user.tier}</span>
                </div>
                <p className="text-sm text-gray-500">{user.email} · {user.location} · Joined {user.joined}</p>
                {user.note && (
                  <div className="mt-2 px-3 py-2 rounded-lg text-xs text-yellow-800" style={{ backgroundColor: "#fefce8", border: "1px solid #fde047" }}>
                    <span className="font-semibold">Internal note:</span> {user.note}
                  </div>
                )}
              </div>
              <div className="flex gap-2 flex-shrink-0 flex-wrap">
                <button
                  onClick={() => setNoteModal(user)}
                  className="px-3 py-1.5 text-xs rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
                >
                  Add Note
                </button>
                <button
                  className="flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg border border-orange-200 text-orange-700 hover:bg-orange-50"
                  title="Requires Admin approval"
                >
                  <Shield className="w-3 h-3" /> Suspend (Admin)
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderJobs = () => (
    <div className="space-y-4">
      <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search collabs..."
            value={jobSearch}
            onChange={(e) => setJobSearch(stripInjection(e.target.value))}
            className="w-full pl-9 pr-4 py-2.5 rounded-lg text-sm border border-gray-200 outline-none focus:border-purple-400"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr style={{ backgroundColor: "#f8fafc" }}>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Collab</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Platform</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Budget</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filteredJobs.map((job) => (
                <tr key={job.id} className="hover:bg-gray-50/50">
                  <td className="px-4 py-3">
                    <p className="font-medium text-gray-900">{job.title}</p>
                    <p className="text-xs text-gray-400">{job.brand} · {job.id}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-600 text-xs">{job.platform}</td>
                  <td className="px-4 py-3 font-medium text-gray-900">{job.budget}</td>
                  <td className="px-4 py-3"><StatusBadge status={job.status} /></td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1.5 flex-wrap">
                      <button className="px-2 py-1 text-xs rounded-md border border-gray-200 text-gray-600 hover:bg-gray-50">View</button>
                      <button
                        onClick={() => handleJobAction(job.id, "approve")}
                        className="px-2 py-1 text-xs rounded-md text-white"
                        style={{ backgroundColor: "#16a34a" }}
                      >Approve</button>
                      <button
                        onClick={() => handleJobAction(job.id, "reject")}
                        className="px-2 py-1 text-xs rounded-md text-white"
                        style={{ backgroundColor: "#d97706" }}
                      >Reject</button>
                      <button
                        className="flex items-center gap-1 px-2 py-1 text-xs rounded-md border border-purple-200 text-purple-700 hover:bg-purple-50"
                        title="Only admin can add Urgent/Featured labels"
                      >
                        <Shield className="w-3 h-3" /> Request Label
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  const renderReports = () => {
    const maxCampaigns = Math.max(...weeklyStats.map(d => d.campaigns), 1);
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
          <h3 className="font-semibold text-gray-900 mb-5">Collabs — Last 7 Days</h3>
          <div className="flex items-end gap-3 h-40">
            {weeklyStats.length === 0
              ? <p className="text-sm text-gray-400 m-auto">Loading…</p>
              : weeklyStats.map((d) => (
                <div key={d.day} className="flex-1 flex flex-col items-center gap-1">
                  <span className="text-xs font-medium text-gray-700">{d.campaigns}</span>
                  <div className="w-full rounded-t-md" style={{ height: `${Math.max(4, (d.campaigns / maxCampaigns) * 130)}px`, backgroundColor: "#7c3aed", opacity: 0.8 }} />
                  <span className="text-xs text-gray-400">{d.day}</span>
                </div>
              ))
            }
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
            <h3 className="font-semibold text-gray-900 mb-4">Top Performing Talents</h3>
            {topTalents.length === 0
              ? <p className="text-sm text-gray-400 text-center py-4">No collab data yet.</p>
              : (
                <div className="space-y-3">
                  {topTalents.map((t, i) => (
                    <div key={t.name} className="flex items-center gap-3 py-2 border-b border-gray-50 last:border-0">
                      <span className="w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center text-white flex-shrink-0" style={{ backgroundColor: ["#7c3aed", "#a855f7", "#c084fc"][i] }}>
                        {i + 1}
                      </span>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-900">{t.name}</p>
                        <p className="text-xs text-gray-400">{t.campaigns} collabs</p>
                      </div>
                      <span className="text-sm font-semibold text-gray-800">{t.earnings}</span>
                    </div>
                  ))}
                </div>
              )}
          </div>

          <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
            <h3 className="font-semibold text-gray-900 mb-4">Top Brands by Collabs</h3>
            {topBrands.length === 0
              ? <p className="text-sm text-gray-400 text-center py-4">No collab data yet.</p>
              : (
                <div className="space-y-3">
                  {topBrands.map((b, i) => (
                    <div key={b.name} className="flex items-center gap-3 py-2 border-b border-gray-50 last:border-0">
                      <span className="w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center text-white flex-shrink-0" style={{ backgroundColor: ["#0ea5e9", "#38bdf8", "#7dd3fc"][i] }}>
                        {i + 1}
                      </span>
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-900">{b.name}</p>
                        <p className="text-xs text-gray-400">{b.campaigns} collabs</p>
                      </div>
                      <span className="text-sm font-semibold text-gray-800">{b.spend}</span>
                    </div>
                  ))}
                </div>
              )}
          </div>
        </div>

        <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
          <h3 className="font-semibold text-gray-900 mb-4">Flagged Content — This Week</h3>
          <div className="grid grid-cols-3 gap-4">
            {[
              { label: "Reviewed", value: flagSummary.reviewed, color: "#7c3aed" },
              { label: "Removed", value: flagSummary.removed, color: "#dc2626" },
              { label: "Escalated", value: flagSummary.escalated, color: "#d97706" },
            ].map((s) => (
              <div key={s.label} className="text-center p-4 rounded-xl" style={{ backgroundColor: s.color + "10" }}>
                <p className="text-2xl font-bold" style={{ color: s.color }}>{s.value}</p>
                <p className="text-xs text-gray-500 mt-1">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const TAB_CONTENT = {
    overview: renderOverview,
    content: renderContentReview,
    queue: renderStaffQueue,
    users: renderUsers,
    jobs: renderJobs,
    reports: renderReports,
  };

  if (!managerUser) return null;

  return (
    <div className="adm-root adm-shell flex min-h-screen" style={{ backgroundColor: "#f8fafc" }}>
      {/* Sidebar */}
      <aside className="adm-side w-60 flex-shrink-0 flex flex-col" style={{ backgroundColor: "#0f172a", minHeight: "100vh" }}>
        <div className="adm-side-head px-5 py-5 border-b" style={{ borderColor: "#1e293b" }}>
          <div className="flex items-center gap-2.5">
            <img src="/brandior-mark.png" alt="Brandior" className="w-8 h-8" />
            <div>
              <p className="text-white font-bold text-sm leading-none">Brandior</p>
              <p className="text-xs mt-0.5" style={{ color: "#64748b" }}>Manager Portal</p>
            </div>
          </div>
        </div>

        <nav className="adm-nav flex-1 px-3 py-4 space-y-0.5">
          {NAV_ITEMS.map(({ id, label, Icon, badge }) => {
            const badgeCount = id === "content" ? pendingContent : id === "queue" ? pendingRequests : 0;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left"
                style={{
                  backgroundColor: activeTab === id ? "#7c3aed" : "transparent",
                  color: activeTab === id ? "#fff" : "#94a3b8",
                }}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="flex-1">{label}</span>
                {badge && badgeCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full text-xs font-bold flex items-center justify-center" style={{ backgroundColor: "#ef4444", color: "#fff" }}>
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="adm-side-foot px-3 py-4 border-t" style={{ borderColor: "#1e293b" }}>
          <div className="flex items-center gap-2.5 px-2">
            <Avatar initials="PM" size="sm" color="#7c3aed" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white truncate">{managerUser.name}</p>
              <p className="text-xs truncate" style={{ color: "#64748b" }}>Manager</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="mt-3 w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors"
            style={{ color: "#64748b" }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = "#1e293b"; e.currentTarget.style.color = "#f87171"; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "transparent"; e.currentTarget.style.color = "#64748b"; }}
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="adm-header bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between flex-shrink-0">
          <div>
            <h1 className="font-bold text-gray-900 text-lg">{NAV_ITEMS.find((n) => n.id === activeTab)?.label}</h1>
            <p className="text-xs text-gray-400">Brandior Admin Portal · Manager</p>
          </div>
          <div className="flex items-center gap-3">
            <Avatar initials="PM" size="sm" color="#7c3aed" />
            <div className="hidden sm:block">
              <p className="text-sm font-medium text-gray-900 leading-none">{managerUser.name}</p>
              <p className="text-xs text-gray-400">manager</p>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm text-gray-500 border border-gray-200 hover:bg-gray-50"
            >
              <LogOut className="w-4 h-4" /> Logout
            </button>
          </div>
        </header>

        <div className="adm-pad flex-1 p-6 overflow-auto">
          {TAB_CONTENT[activeTab]?.()}
        </div>
      </main>

      {noteModal && (
        <NoteModal
          user={noteModal}
          onClose={() => setNoteModal(null)}
          onSave={(note) => handleSaveNote(noteModal.id, note)}
        />
      )}

      {toast && <Toast message={toast.message} type={toast.type} />}
    </div>
  );
}
